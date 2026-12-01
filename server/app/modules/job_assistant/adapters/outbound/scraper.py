from __future__ import annotations

import json
import re
import time
from typing import Any
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser

import structlog
from bs4 import BeautifulSoup

from app.core.security.safe_http import (
    BlockedDestination,
    ResponseTooLarge,
    SafeHttpClient,
    SafeHttpPolicy,
)
from app.modules.job_assistant.application.ports import ScrapedJobPage
from app.modules.job_assistant.domain.dedupe import canonicalize_url

log = structlog.get_logger("app.ja.scraper")

_CAPTCHA_OR_AUTH_RE = re.compile(
    r"(please\s+verify\s+you\s+are\s+a\s+human|cloudflare|captcha|sign\s+in\s+to\s+view|log\s+in\s+to\s+continue|access\s+denied)",
    re.IGNORECASE,
)
_WORK_MODE_RE = (
    ("remote", re.compile(r"\b(remote|work from home|telecommute|wfh)\b", re.IGNORECASE)),
    ("hybrid", re.compile(r"\bhybrid\b", re.IGNORECASE)),
    ("onsite", re.compile(r"\b(on[- ]?site|in[- ]?office)\b", re.IGNORECASE)),
)
_REQ_RE = re.compile(
    r"\b(?:req(?:uisition)?|job|posting)\s*(?:id|no\.?|number|#|:)\s*[:#-]?\s*([A-Za-z0-9][A-Za-z0-9._-]{2,32})\b",
    re.IGNORECASE,
)


def _find_job_ld(parsed: Any) -> dict[str, Any] | None:
    if isinstance(parsed, list):
        for item in parsed:
            hit = _find_job_ld(item)
            if hit is not None:
                return hit
        return None
    if isinstance(parsed, dict):
        raw_type = parsed.get("@type")
        types = raw_type if isinstance(raw_type, list) else ([raw_type] if raw_type else [])
        if any(isinstance(t, str) and "jobposting" in t.lower() for t in types):
            return parsed
        if "@graph" in parsed:
            return _find_job_ld(parsed["@graph"])
    return None


def _clean_html_text(raw_html: str, *, max_len: int = 12_000) -> str:
    soup = BeautifulSoup(raw_html, "html.parser")
    for tag in soup(["script", "style", "noscript", "nav", "footer", "header", "aside", "svg"]):
        tag.decompose()
    main = soup.find("main") or soup.find("article") or soup.body or soup
    text = main.get_text(separator="\n", strip=True)
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    joined = "\n".join(lines)
    return joined[:max_len]


def _extract_location(raw: Any) -> str | None:
    if isinstance(raw, str):
        return raw.strip()[:160] or None
    if isinstance(raw, list) and raw:
        parts = [loc for item in raw[:3] if (loc := _extract_location(item))]
        return " / ".join(parts)[:160] or None
    if isinstance(raw, dict):
        addr = raw.get("address")
        if isinstance(addr, dict):
            parts = [
                str(addr[k]).strip()
                for k in ("addressLocality", "addressRegion", "addressCountry")
                if addr.get(k)
            ]
            if parts:
                return ", ".join(parts)[:160]
        if isinstance(raw.get("name"), str):
            return str(raw["name"]).strip()[:160]
    return None


def _extract_salary(raw: Any) -> str | None:
    if isinstance(raw, str):
        return raw.strip()[:120] or None
    if isinstance(raw, dict):
        currency = str(raw.get("currency") or "")
        val = raw.get("value") if isinstance(raw.get("value"), dict) else raw
        if isinstance(val, dict):
            low = val.get("minValue", val.get("value"))
            high = val.get("maxValue")
            unit = str(val.get("unitText") or "").lower()
            suffix = f"/{unit}" if unit else ""
            if low is not None and high is not None:
                return f"{currency} {low}-{high}{suffix}".strip()[:120]
            if low is not None:
                return f"{currency} {low}{suffix}".strip()[:120]
    return None


class SafeHttpJobScraper:
    """Public-page job scraper using SafeHttpClient + BeautifulSoup with robots.txt & rate limit."""

    def __init__(
        self,
        *,
        http_client: SafeHttpClient | None = None,
        min_host_interval_s: float = 2.0,
        robots_ttl_s: float = 3600.0,
    ) -> None:
        self._policy = SafeHttpPolicy(
            max_bytes=1_500_000,
            timeout_s=10.0,
            allowed_content_types=("text/html", "application/xhtml+xml"),
            user_agent="BrowserToolboxJobTracker/1.0 (+local-self-hosted)",
        )
        self._client = http_client or SafeHttpClient(self._policy)
        self._min_host_interval_s = min_host_interval_s
        self._robots_ttl_s = robots_ttl_s
        self._robots_cache: dict[str, tuple[float, RobotFileParser, bool]] = {}
        self._host_last_fetch: dict[str, float] = {}
        self._page_cache: dict[str, tuple[float, ScrapedJobPage]] = {}

    async def _robots_allows(self, url: str) -> bool:
        parts = urlsplit(url)
        if not parts.scheme or not parts.netloc:
            return False
        origin = f"{parts.scheme}://{parts.netloc}"
        now = time.monotonic()
        cached = self._robots_cache.get(origin)
        if cached and now - cached[0] < self._robots_ttl_s:
            return (not cached[2]) and cached[1].can_fetch(self._policy.user_agent, url)
        parser = RobotFileParser()
        # RFC 9309: an unreachable robots.txt, or a 5xx answer, means complete disallow.
        # A 2xx answer is parsed; a 4xx answer means no restrictions.
        deny_all = False
        try:
            robots_client = SafeHttpClient(
                SafeHttpPolicy(max_bytes=200_000, timeout_s=5.0, user_agent=self._policy.user_agent)
            )
            try:
                resp = await robots_client.get(f"{origin}/robots.txt")
            finally:
                await robots_client.aclose()
            if resp.status_code == 200:
                parser.parse(resp.text().splitlines())
            elif 500 <= resp.status_code < 600:
                deny_all = True
            else:
                parser.parse([])
        except Exception:
            deny_all = True
        self._robots_cache[origin] = (now, parser, deny_all)
        return (not deny_all) and parser.can_fetch(self._policy.user_agent, url)

    async def scrape(self, url: str) -> ScrapedJobPage:
        canonical = canonicalize_url(url) or url
        now = time.monotonic()
        cached = self._page_cache.get(canonical)
        if cached and now - cached[0] < 1800.0:
            page = cached[1]
            return ScrapedJobPage(
                url=page.url,
                canonical_url=page.canonical_url,
                title=page.title,
                company_name=page.company_name,
                location=page.location,
                employment_type=page.employment_type,
                work_mode=page.work_mode,
                salary_range=page.salary_range,
                description_clean=page.description_clean,
                requisition_id=page.requisition_id,
                blocked_reason=page.blocked_reason,
                from_cache=True,
            )

        host = (urlsplit(canonical).hostname or "").lower()
        last = self._host_last_fetch.get(host, 0.0)
        if host and now - last < self._min_host_interval_s:
            return ScrapedJobPage(
                url=url,
                canonical_url=canonical,
                title=None,
                company_name=None,
                location=None,
                employment_type=None,
                work_mode=None,
                salary_range=None,
                description_clean=None,
                requisition_id=None,
                blocked_reason="rate_limited",
            )

        if not await self._robots_allows(canonical):
            return ScrapedJobPage(
                url=url,
                canonical_url=canonical,
                title=None,
                company_name=None,
                location=None,
                employment_type=None,
                work_mode=None,
                salary_range=None,
                description_clean=None,
                requisition_id=None,
                blocked_reason="robots_disallowed",
            )

        self._host_last_fetch[host] = now
        try:
            response = await self._client.get(canonical)
        except (BlockedDestination, ResponseTooLarge) as error:
            log.info("ja.scraper.blocked", url=canonical, reason=str(error))
            return ScrapedJobPage(
                url=url,
                canonical_url=canonical,
                title=None,
                company_name=None,
                location=None,
                employment_type=None,
                work_mode=None,
                salary_range=None,
                description_clean=None,
                requisition_id=None,
                blocked_reason=str(error),
            )
        except Exception as error:
            log.warning("ja.scraper.failed", url=canonical, error=type(error).__name__)
            return ScrapedJobPage(
                url=url,
                canonical_url=canonical,
                title=None,
                company_name=None,
                location=None,
                employment_type=None,
                work_mode=None,
                salary_range=None,
                description_clean=None,
                requisition_id=None,
                blocked_reason=f"fetch_error:{type(error).__name__}",
            )

        if response.status_code in (401, 403, 429):
            return ScrapedJobPage(
                url=response.url,
                canonical_url=canonicalize_url(response.url) or canonical,
                title=None,
                company_name=None,
                location=None,
                employment_type=None,
                work_mode=None,
                salary_range=None,
                description_clean=None,
                requisition_id=None,
                blocked_reason=f"http_{response.status_code}",
            )

        html = response.text()
        page = parse_job_html(html, response.url)
        self._page_cache[canonical] = (now, page)
        return page


def parse_job_html(html: str, page_url: str) -> ScrapedJobPage:
    soup = BeautifulSoup(html, "html.parser")
    canonical_link = soup.find("link", rel="canonical")
    raw_canonical = canonical_link.get("href") if canonical_link else None
    canonical_href = str(raw_canonical) if raw_canonical else page_url
    canonical = canonicalize_url(canonical_href) or canonicalize_url(page_url)

    ld_job: dict[str, Any] | None = None
    for script in soup.find_all("script", type="application/ld+json"):
        raw = script.string or script.get_text() or ""
        if not raw.strip() or len(raw) > 500_000:
            continue
        try:
            ld_job = _find_job_ld(json.loads(raw))
        except json.JSONDecodeError:
            continue
        if ld_job is not None:
            break

    title: str | None = None
    company_name: str | None = None
    location: str | None = None
    employment_type: str | None = None
    work_mode: str | None = None
    salary_range: str | None = None
    description_clean: str | None = None
    requisition_id: str | None = None

    if ld_job is not None:
        raw_title = ld_job.get("title")
        if isinstance(raw_title, str):
            title = raw_title.strip()[:240]
        org = ld_job.get("hiringOrganization")
        if isinstance(org, dict) and isinstance(org.get("name"), str):
            company_name = org["name"].strip()[:160]
        elif isinstance(org, str):
            company_name = org.strip()[:160]
        location = _extract_location(ld_job.get("jobLocation"))
        emp = ld_job.get("employmentType")
        if isinstance(emp, list):
            employment_type = ", ".join(str(x) for x in emp if x)[:48]
        elif isinstance(emp, str):
            employment_type = emp[:48]
        if str(ld_job.get("jobLocationType") or "").upper() == "TELECOMMUTE":
            work_mode = "remote"
        salary_range = _extract_salary(ld_job.get("baseSalary"))
        raw_desc = ld_job.get("description")
        if isinstance(raw_desc, str) and raw_desc.strip():
            description_clean = _clean_html_text(raw_desc)
        ident = ld_job.get("identifier")
        if isinstance(ident, dict) and ident.get("value"):
            requisition_id = str(ident["value"])[:120]
        elif isinstance(ident, str):
            requisition_id = ident[:120]

    if not title:
        h1 = soup.find("h1")
        if h1 and h1.get_text(strip=True):
            title = h1.get_text(strip=True)[:240]
        elif soup.title and soup.title.get_text(strip=True):
            title = soup.title.get_text(strip=True)[:240]

    if not company_name:
        og_site = soup.find("meta", property="og:site_name")
        if og_site and og_site.get("content"):
            company_name = str(og_site["content"]).strip()[:160]

    if not description_clean:
        body_text = _clean_html_text(html)
        if len(body_text) < 400 and _CAPTCHA_OR_AUTH_RE.search(body_text):
            return ScrapedJobPage(
                url=page_url,
                canonical_url=canonical,
                title=title,
                company_name=company_name,
                location=location,
                employment_type=employment_type,
                work_mode=work_mode,
                salary_range=salary_range,
                description_clean=None,
                requisition_id=requisition_id,
                blocked_reason="auth_or_captcha_gate",
            )
        description_clean = body_text if len(body_text) >= 100 else None

    combined = f"{title or ''} {location or ''} {(description_clean or '')[:2000]}"
    if not work_mode:
        for mode, regex in _WORK_MODE_RE:
            if regex.search(combined):
                work_mode = mode
                break
    if not requisition_id:
        match = _REQ_RE.search(combined)
        if match:
            requisition_id = match.group(1)[:120]

    return ScrapedJobPage(
        url=page_url,
        canonical_url=canonical,
        title=title,
        company_name=company_name,
        location=location,
        employment_type=employment_type,
        work_mode=work_mode,
        salary_range=salary_range,
        description_clean=description_clean,
        requisition_id=requisition_id,
    )
