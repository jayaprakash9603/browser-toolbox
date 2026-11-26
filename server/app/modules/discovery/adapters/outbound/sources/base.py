"""Shared SSRF-safe HTTP gateway, robots.txt compliance, per-host pacing, caching, and parsers."""

from __future__ import annotations

import asyncio
import hashlib
import json
import re
import time
from collections.abc import Mapping
from datetime import UTC, datetime
from email.utils import parsedate_to_datetime
from typing import Any
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser

import httpx
from bs4 import BeautifulSoup

from app.core.security.safe_http import (
    BlockedDestination,
    ResponseTooLarge,
    SafeHttpClient,
    SafeHttpPolicy,
    SafeResponse,
)
from app.modules.discovery.application.ports import (
    AdapterSearchResult,
    RawJobListing,
    SourceCapability,
    SourceQuery,
    SourceStatusInfo,
)

DEFAULT_USER_AGENT = "BrowserToolbox-JobDiscovery/1.0 (+https://localhost)"
_TRANSIENT_STATUS_CODES = frozenset({429, 502, 503, 504})
_WS_RE = re.compile(r"[ \t\r\f\v]+")
_MULTI_NL_RE = re.compile(r"\n{3,}")


class RateLimitedError(Exception):
    """Raised when an upstream source responds with HTTP 429 after retries."""


class SourceHttpGateway:
    """Bounded, SSRF-safe HTTP gateway with per-host pacing, robots.txt checks, and TTL caching."""

    def __init__(
        self,
        client: SafeHttpClient | None = None,
        *,
        min_host_interval_s: float = 0.25,
        cache_ttl_s: float = 300.0,
        max_cache_entries: int = 256,
        max_retries: int = 2,
        user_agent: str = DEFAULT_USER_AGENT,
    ) -> None:
        self._client = client or SafeHttpClient(
            SafeHttpPolicy(
                max_bytes=3_000_000,
                timeout_s=12.0,
                max_redirects=3,
                user_agent=user_agent,
            )
        )
        self._min_host_interval_s = max(0.0, min_host_interval_s)
        self._cache_ttl_s = max(0.0, cache_ttl_s)
        self._max_cache_entries = max(16, max_cache_entries)
        self._max_retries = max(0, max_retries)
        self._user_agent = user_agent
        self._host_locks: dict[str, asyncio.Lock] = {}
        self._host_last_at: dict[str, float] = {}
        self._response_cache: dict[str, tuple[float, SafeResponse]] = {}
        self._robots_cache: dict[str, tuple[float, RobotFileParser | None]] = {}

    async def aclose(self) -> None:
        await self._client.aclose()

    def _cache_key(self, method: str, url: str, body: Any) -> str:
        raw = json.dumps(body, sort_keys=True, default=str) if body is not None else ""
        digest = hashlib.sha256(raw.encode("utf-8")).hexdigest()[:16]
        return f"{method.upper()}:{url}:{digest}"

    async def _pace_host(self, url: str) -> None:
        if self._min_host_interval_s <= 0:
            return
        host = (urlsplit(url).hostname or "").lower()
        if not host:
            return
        lock = self._host_locks.setdefault(host, asyncio.Lock())
        async with lock:
            now = time.monotonic()
            last = self._host_last_at.get(host, 0.0)
            wait = self._min_host_interval_s - (now - last)
            if wait > 0:
                await asyncio.sleep(wait)
            self._host_last_at[host] = time.monotonic()

    async def is_allowed_by_robots(self, url: str) -> bool:
        """Check robots.txt for public page/sitemap crawling. Fails open on 404/network hiccup."""
        parts = urlsplit(url)
        if not parts.scheme or not parts.netloc:
            return False
        origin = f"{parts.scheme}://{parts.netloc}"
        now = time.monotonic()
        cached = self._robots_cache.get(origin)
        if cached is not None and cached[0] > now:
            parser = cached[1]
            return True if parser is None else parser.can_fetch(self._user_agent, url)

        robots_url = f"{origin}/robots.txt"
        parser_obj: RobotFileParser | None = None
        try:
            await self._pace_host(robots_url)
            resp = await self._client.get(robots_url)
            if resp.status_code == 200:
                rp = RobotFileParser()
                rp.set_url(robots_url)
                rp.parse(resp.text().splitlines())
                parser_obj = rp
        except (BlockedDestination, ResponseTooLarge):
            return False
        except Exception:
            parser_obj = None

        self._robots_cache[origin] = (now + 900.0, parser_obj)
        return True if parser_obj is None else parser_obj.can_fetch(self._user_agent, url)

    async def request(
        self,
        method: str,
        url: str,
        *,
        headers: Mapping[str, str] | None = None,
        json_body: Any = None,
        check_robots: bool = False,
        use_cache: bool = True,
    ) -> SafeResponse:
        if check_robots:
            allowed = await self.is_allowed_by_robots(url)
            if not allowed:
                raise BlockedDestination(f"Disallowed by robots.txt: {url}")

        key = self._cache_key(method, url, json_body)
        now = time.monotonic()
        if use_cache and self._cache_ttl_s > 0:
            cached = self._response_cache.get(key)
            if cached is not None and cached[0] > now:
                return cached[1]

        last_err: Exception | None = None
        for attempt in range(self._max_retries + 1):
            try:
                await self._pace_host(url)
                resp = await self._client.request(method, url, headers=headers, json_body=json_body)
            except (BlockedDestination, ResponseTooLarge):
                raise
            except (httpx.TimeoutException, httpx.TransportError, OSError) as err:
                last_err = err
                if attempt < self._max_retries:
                    await asyncio.sleep(min(2.0, 0.35 * (2**attempt)))
                    continue
                raise

            if resp.status_code in _TRANSIENT_STATUS_CODES:
                if attempt < self._max_retries:
                    retry_after = resp.headers.get("retry-after", "")
                    delay = min(3.0, 0.5 * (2**attempt))
                    if retry_after.isdigit():
                        delay = min(3.0, float(int(retry_after)))
                    await asyncio.sleep(delay)
                    continue
                if resp.status_code == 429:
                    raise RateLimitedError(f"Rate limited (429) by {urlsplit(url).hostname}")
                return resp

            if use_cache and self._cache_ttl_s > 0 and 200 <= resp.status_code < 300:
                if len(self._response_cache) >= self._max_cache_entries:
                    oldest_key = next(iter(self._response_cache))
                    self._response_cache.pop(oldest_key, None)
                self._response_cache[key] = (time.monotonic() + self._cache_ttl_s, resp)
            return resp

        if last_err is not None:
            raise last_err
        raise RuntimeError(f"Request failed unexpectedly for {url}")

    async def get(
        self,
        url: str,
        *,
        headers: Mapping[str, str] | None = None,
        check_robots: bool = False,
        use_cache: bool = True,
    ) -> SafeResponse:
        return await self.request(
            "GET",
            url,
            headers=headers,
            check_robots=check_robots,
            use_cache=use_cache,
        )


def html_to_clean_text(raw_html: str | None) -> str:
    if not raw_html:
        return ""
    if "<" not in raw_html and ">" not in raw_html:
        return _MULTI_NL_RE.sub("\n\n", raw_html.strip())
    soup = BeautifulSoup(raw_html, "html.parser")
    for tag in soup(["script", "style", "noscript", "svg"]):
        tag.decompose()
    text = soup.get_text("\n")
    lines = [_WS_RE.sub(" ", line).strip() for line in text.splitlines()]
    cleaned = "\n".join(line for line in lines if line)
    return _MULTI_NL_RE.sub("\n\n", cleaned).strip()


def parse_iso_datetime(value: Any) -> datetime | None:
    if value is None or value == "":
        return None
    if isinstance(value, datetime):
        return value.astimezone(UTC) if value.tzinfo else value.replace(tzinfo=UTC)
    if isinstance(value, (int, float)):
        ts = float(value)
        if ts > 1_000_000_000_000:  # epoch ms
            ts = ts / 1000.0
        if 946_684_800 <= ts <= 4_102_444_800:
            return datetime.fromtimestamp(ts, tz=UTC)
        return None
    text = str(value).strip()
    if not text:
        return None
    if text.isdigit():
        return parse_iso_datetime(int(text))
    normalized = text.replace("Z", "+00:00")
    try:
        dt = datetime.fromisoformat(normalized)
        return dt.astimezone(UTC) if dt.tzinfo else dt.replace(tzinfo=UTC)
    except ValueError:
        pass
    try:
        dt = parsedate_to_datetime(text)
        return dt.astimezone(UTC) if dt.tzinfo else dt.replace(tzinfo=UTC)
    except Exception:
        return None


def extract_domain(url: str | None) -> str | None:
    if not url:
        return None
    host = (urlsplit(url).hostname or "").lower().strip()
    if not host:
        return None
    if host.startswith("www."):
        host = host[4:]
    return host or None


def matches_query_terms(
    text: str,
    keywords: tuple[str, ...],
    excluded: tuple[str, ...] = (),
) -> bool:
    """Fast local relevance pre-filter for board endpoints that return all open jobs."""
    haystack = text.lower()
    for bad in excluded:
        b = bad.strip().lower()
        if b and b in haystack:
            return False
    clean_kw = [k.strip().lower() for k in keywords if k.strip()]
    if not clean_kw:
        return True
    for kw in clean_kw:
        if kw in haystack:
            return True
        tokens = [t for t in re.split(r"\s+", kw) if len(t) >= 3]
        if len(tokens) >= 2 and all(t in haystack for t in tokens):
            return True
    return False


def _format_jsonld_salary(base_salary: Any) -> str | None:
    if not isinstance(base_salary, dict):
        return str(base_salary).strip() if isinstance(base_salary, str) and base_salary else None
    currency = str(base_salary.get("currency") or "").strip()
    val = base_salary.get("value")
    if isinstance(val, dict):
        lo = val.get("minValue")
        hi = val.get("maxValue")
        exact = val.get("value")
        unit = str(val.get("unitText") or "").strip()
        if lo is not None and hi is not None:
            return f"{currency} {lo}-{hi} {unit}".strip()
        if exact is not None:
            return f"{currency} {exact} {unit}".strip()
    elif val is not None:
        return f"{currency} {val}".strip()
    return None


def _format_jsonld_location(job_loc: Any, loc_type: Any) -> tuple[str | None, str | None]:
    work_mode: str | None = None
    if isinstance(loc_type, str) and "telecommute" in loc_type.lower():
        work_mode = "remote"
    locations: list[str] = []
    entries = job_loc if isinstance(job_loc, list) else ([job_loc] if job_loc else [])
    for entry in entries:
        if isinstance(entry, str) and entry.strip():
            locations.append(entry.strip())
        elif isinstance(entry, dict):
            addr = entry.get("address")
            if isinstance(addr, dict):
                parts = [
                    str(addr.get(k) or "").strip()
                    for k in ("addressLocality", "addressRegion", "addressCountry")
                    if addr.get(k)
                ]
                if parts:
                    locations.append(", ".join(parts))
            elif isinstance(addr, str) and addr.strip():
                locations.append(addr.strip())
    loc_str = " / ".join(dict.fromkeys(locations)) if locations else None
    if not work_mode and loc_str and "remote" in loc_str.lower():
        work_mode = "remote"
    return loc_str, work_mode


def _iter_jsonld_nodes(obj: Any) -> list[dict[str, Any]]:
    nodes: list[dict[str, Any]] = []
    if isinstance(obj, dict):
        nodes.append(obj)
        graph = obj.get("@graph")
        if isinstance(graph, list):
            for child in graph:
                nodes.extend(_iter_jsonld_nodes(child))
    elif isinstance(obj, list):
        for item in obj:
            nodes.extend(_iter_jsonld_nodes(item))
    return nodes


def extract_jsonld_job_postings(
    html: str,
    *,
    page_url: str,
    source: str,
    fallback_company: str | None = None,
) -> list[RawJobListing]:
    """Extract schema.org JobPosting JSON-LD blocks without fabricating missing fields."""
    soup = BeautifulSoup(html, "html.parser")
    results: list[RawJobListing] = []
    for script in soup.find_all("script", attrs={"type": re.compile(r"ld\+json", re.IGNORECASE)}):
        raw_json = script.string or script.get_text() or ""
        if not raw_json.strip():
            continue
        try:
            parsed = json.loads(raw_json)
        except ValueError:
            continue
        for node in _iter_jsonld_nodes(parsed):
            node_type = node.get("@type")
            types = node_type if isinstance(node_type, list) else [node_type]
            if not any(isinstance(t, str) and t.lower() == "jobposting" for t in types):
                continue
            title = str(node.get("title") or "").strip()
            if not title:
                continue
            org = node.get("hiringOrganization")
            company = fallback_company or ""
            company_domain = extract_domain(page_url)
            logo: str | None = None
            if isinstance(org, dict):
                company = str(org.get("name") or company).strip()
                same_as = org.get("sameAs") or org.get("url")
                if isinstance(same_as, str) and same_as.startswith("http"):
                    company_domain = extract_domain(same_as) or company_domain
                raw_logo = org.get("logo")
                if isinstance(raw_logo, str) and raw_logo.startswith("http"):
                    logo = raw_logo
                elif isinstance(raw_logo, dict) and isinstance(raw_logo.get("url"), str):
                    logo = raw_logo["url"]
            elif isinstance(org, str) and org.strip():
                company = org.strip()

            job_url = str(node.get("url") or page_url).strip()
            if not job_url.startswith(("http://", "https://")):
                job_url = page_url

            identifier = node.get("identifier")
            req_id: str | None = None
            if isinstance(identifier, dict) and identifier.get("value"):
                req_id = str(identifier["value"]).strip()
            elif isinstance(identifier, (str, int)):
                req_id = str(identifier).strip()

            loc_str, work_mode = _format_jsonld_location(
                node.get("jobLocation"), node.get("jobLocationType")
            )
            emp_raw = node.get("employmentType")
            emp_type = (
                ", ".join(str(x) for x in emp_raw if x)
                if isinstance(emp_raw, list)
                else (str(emp_raw).strip() if emp_raw else None)
            )
            desc = html_to_clean_text(str(node.get("description") or ""))
            exp_raw = node.get("experienceRequirements")
            exp_req: str | None = None
            if isinstance(exp_raw, dict) and exp_raw.get("monthsOfExperience"):
                months = float(exp_raw["monthsOfExperience"])
                exp_req = f"{months / 12.0:g}+ years"
            elif isinstance(exp_raw, str) and exp_raw.strip():
                exp_req = exp_raw.strip()[:120]

            source_job_id = req_id or hashlib.sha256(f"{job_url}|{title}".encode()).hexdigest()[:16]
            results.append(
                RawJobListing(
                    source=source,
                    source_job_id=source_job_id,
                    company_name=company or (company_domain or "Unknown Company"),
                    company_domain=company_domain,
                    company_logo_url=logo,
                    job_title=title,
                    job_url=job_url,
                    requisition_id=req_id,
                    location=loc_str,
                    work_mode=work_mode,
                    employment_type=emp_type,
                    experience_required=exp_req,
                    salary_range=_format_jsonld_salary(node.get("baseSalary")),
                    job_description=desc or None,
                    posted_at=parse_iso_datetime(node.get("datePosted")),
                    provenance={"extraction": "schema.org/JobPosting", "page_url": page_url},
                )
            )
    return results


def default_validate_job(raw: RawJobListing) -> tuple[bool, str | None]:
    if not raw.job_title or len(raw.job_title.strip()) < 2:
        return False, "missing_job_title"
    if not raw.job_url or not raw.job_url.startswith(("http://", "https://")):
        return False, "invalid_job_url"
    if not raw.company_name and not raw.company_domain:
        return False, "missing_company"
    return True, None


class BaseJobSourceAdapter:
    """Common helper base for real HTTP-backed job source adapters."""

    source_id: str = "base"
    display_name: str = "Base Source"
    capability: SourceCapability = "official_api"
    requires_company_boards: bool = False
    region_focus: tuple[str, ...] = ("global",)

    def __init__(self, gateway: SourceHttpGateway) -> None:
        self._gateway = gateway

    def get_source_status(self) -> SourceStatusInfo:
        return SourceStatusInfo(
            source_id=self.source_id,
            display_name=self.display_name,
            capability=self.capability,
            status="available",
            configured=True,
            supports_live_search=True,
            requires_company_boards=self.requires_company_boards,
            region_focus=self.region_focus,
        )

    def validate_job(self, raw: RawJobListing) -> tuple[bool, str | None]:
        return default_validate_job(raw)

    async def fetch_job_details(self, job_url: str) -> RawJobListing | None:
        try:
            resp = await self._gateway.get(job_url, check_robots=True)
        except Exception:
            return None
        if resp.status_code != 200:
            return None
        html = resp.text()
        postings = extract_jsonld_job_postings(html, page_url=resp.url, source=self.source_id)
        if postings:
            return postings[0]
        soup = BeautifulSoup(html, "html.parser")
        title_node = soup.find("h1") or soup.find("title")
        title = title_node.get_text(" ", strip=True)[:180] if title_node else ""
        if not title:
            return None
        desc = html_to_clean_text(html)[:12_000]
        domain = extract_domain(resp.url)
        return RawJobListing(
            source=self.source_id,
            source_job_id=hashlib.sha256(resp.url.encode("utf-8")).hexdigest()[:16],
            company_name=domain or "Unknown Company",
            company_domain=domain,
            job_title=title,
            job_url=resp.url,
            job_description=desc or None,
            provenance={"extraction": "html_fallback"},
        )

    async def search_jobs(self, query: SourceQuery) -> AdapterSearchResult:
        del query
        return AdapterSearchResult(source_id=self.source_id, status="failed", error="unimplemented")
