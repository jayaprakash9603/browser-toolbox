"""RSS/Atom feeds, User-Provided URLs, and Company Career Page / Sitemap ATS auto-discovery."""

from __future__ import annotations

import hashlib
import re
import xml.etree.ElementTree as ET
from urllib.parse import urljoin, urlsplit

from bs4 import BeautifulSoup

from app.modules.discovery.adapters.outbound.sources.base import (
    BaseJobSourceAdapter,
    SourceHttpGateway,
    extract_domain,
    extract_jsonld_job_postings,
    html_to_clean_text,
    matches_query_terms,
    parse_iso_datetime,
)
from app.modules.discovery.application.ports import (
    AdapterSearchResult,
    CareerDiscoveryResult,
    RawJobListing,
    SourceCapability,
    SourceQuery,
    SourceStatusInfo,
)

_ATS_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    (
        "greenhouse",
        re.compile(
            r"https?://(?:boards|job-boards)(?:\.eu)?\.greenhouse\.io/([a-zA-Z0-9_-]+)",
            re.IGNORECASE,
        ),
    ),
    (
        "lever",
        re.compile(r"https?://jobs(?:\.eu)?\.lever\.co/([a-zA-Z0-9_-]+)", re.IGNORECASE),
    ),
    (
        "ashby",
        re.compile(r"https?://jobs\.ashbyhq\.com/([a-zA-Z0-9_.-]+)", re.IGNORECASE),
    ),
    (
        "smartrecruiters",
        re.compile(
            r"https?://(?:jobs|careers)\.smartrecruiters\.com/([a-zA-Z0-9_.-]+)",
            re.IGNORECASE,
        ),
    ),
)
_IGNORED_TOKENS = frozenset({"embed", "jobs", "api", "v1", "v0", "board", "careers", "apply"})


def detect_ats_from_text(text: str) -> tuple[str | None, str | None]:
    """Detect official public ATS board type + slug from HTML, links, or redirect URL."""
    for ats_type, pattern in _ATS_PATTERNS:
        for match in pattern.finditer(text):
            token = match.group(1).strip().strip("/")
            if token and token.lower() not in _IGNORED_TOKENS and len(token) >= 2:
                return ats_type, token
    return None, None


class RssFeedAdapter(BaseJobSourceAdapter):
    """Public RSS 2.0 / Atom XML job feed adapter."""

    source_id = "rss_feed"
    display_name = "RSS / Atom Feeds"
    capability: SourceCapability = "public_feed"
    region_focus = ("global",)

    def get_source_status(self) -> SourceStatusInfo:
        return SourceStatusInfo(
            source_id=self.source_id,
            display_name=self.display_name,
            capability=self.capability,
            status="available",
            configured=True,
            supports_live_search=True,
            notes="Fetches user-provided public RSS 2.0 or Atom XML job feeds.",
            region_focus=self.region_focus,
        )

    async def search_jobs(self, query: SourceQuery) -> AdapterSearchResult:
        feed_urls = [
            u.strip() for u in query.feed_urls if u.strip().startswith(("http://", "https://"))
        ]
        if not feed_urls:
            return AdapterSearchResult(
                source_id=self.source_id,
                status="skipped_no_targets",
                notes="Add public RSS/Atom job feed URLs to your search profile to query feeds.",
            )

        collected: dict[str, RawJobListing] = {}
        requests_made = 0
        errors: list[str] = []

        for feed_url in feed_urls[:10]:
            requests_made += 1
            try:
                resp = await self._gateway.get(feed_url, check_robots=False)
                if resp.status_code != 200:
                    errors.append(f"{feed_url}: HTTP {resp.status_code}")
                    continue
                raw_xml = resp.text()
                if "<!ENTITY" in raw_xml.upper() or "<!DOCTYPE" in raw_xml.upper():
                    errors.append(f"{feed_url}: rejected XML with DTD/entity declaration")
                    continue
                try:
                    # DTD and entity declarations were rejected explicitly above.
                    root = ET.fromstring(raw_xml)  # noqa: S314
                except ET.ParseError as exc:
                    errors.append(f"{feed_url}: invalid XML ({exc})")
                    continue

                def _local(tag: str) -> str:
                    return tag.rsplit("}", 1)[-1].lower()

                def _child_text(node: ET.Element, *names: str) -> str:
                    wanted = {n.lower() for n in names}
                    for child in node:
                        if _local(child.tag) in wanted and child.text:
                            val = child.text.strip()
                            if val:
                                return val
                    return ""

                feed_name = extract_domain(feed_url) or "RSS Feed"
                for elem in root.iter():
                    if _local(elem.tag) == "title" and elem.text and elem.text.strip():
                        feed_name = elem.text.strip()[:80]
                        break

                entries = [el for el in root.iter() if _local(el.tag) in {"item", "entry"}]
                for entry in entries:
                    title = _child_text(entry, "title")
                    link = ""
                    for child in entry:
                        if _local(child.tag) == "link":
                            href = child.attrib.get("href")
                            if href and href.strip():
                                link = href.strip()
                                break
                            if child.text and child.text.strip():
                                link = child.text.strip()
                                break
                    if not title or not link.startswith(("http://", "https://")):
                        continue

                    desc = html_to_clean_text(
                        _child_text(entry, "description", "summary", "content")
                    )
                    company = _child_text(entry, "author", "creator")[:120] or feed_name
                    posted_raw = _child_text(entry, "pubdate", "published", "updated")
                    posted_at = parse_iso_datetime(posted_raw) if posted_raw else None
                    guid = (
                        _child_text(entry, "guid", "id")
                        or hashlib.sha256(link.encode("utf-8")).hexdigest()[:16]
                    )
                    searchable = f"{title} {company} {desc[:1200]}"
                    if not matches_query_terms(searchable, query.keywords, query.excluded_keywords):
                        continue
                    listing = RawJobListing(
                        source=self.source_id,
                        source_job_id=guid[:120],
                        company_name=company or (extract_domain(link) or "Unknown"),
                        company_domain=extract_domain(link),
                        job_title=title[:200],
                        job_url=link,
                        job_description=desc or None,
                        posted_at=posted_at,
                        provenance={"feed_url": feed_url},
                    )
                    ok, _ = self.validate_job(listing)
                    if ok:
                        collected[guid] = listing
                    if len(collected) >= query.max_results:
                        break
            except Exception as err:
                errors.append(f"{feed_url}: {err}")
            if len(collected) >= query.max_results:
                break

        status = "failed" if errors and not collected else "completed"
        return AdapterSearchResult(
            source_id=self.source_id,
            status=status,
            jobs=tuple(collected.values())[: query.max_results],
            error="; ".join(errors) if errors else None,
            requests_made=requests_made,
        )


class UserUrlAdapter(BaseJobSourceAdapter):
    """Extracts public job listings from explicit user-provided job URLs."""

    source_id = "user_url"
    display_name = "User-Provided URLs"
    capability: SourceCapability = "user_url"
    region_focus = ("global",)

    def get_source_status(self) -> SourceStatusInfo:
        return SourceStatusInfo(
            source_id=self.source_id,
            display_name=self.display_name,
            capability=self.capability,
            status="available",
            configured=True,
            supports_live_search=True,
            notes="Extracts structured job postings from URLs explicitly provided by the user.",
            region_focus=self.region_focus,
        )

    async def search_jobs(self, query: SourceQuery) -> AdapterSearchResult:
        urls = [u.strip() for u in query.user_urls if u.strip().startswith(("http://", "https://"))]
        if not urls:
            return AdapterSearchResult(
                source_id=self.source_id,
                status="skipped_no_targets",
                notes="No explicit job URLs provided for this search.",
            )

        collected: dict[str, RawJobListing] = {}
        requests_made = 0
        errors: list[str] = []

        for url in urls[:20]:
            requests_made += 1
            try:
                listing = await self.fetch_job_details(url)
                if listing is not None:
                    ok, _ = self.validate_job(listing)
                    if ok:
                        collected[listing.source_job_id] = listing
                else:
                    errors.append(f"{url}: could not extract public job posting")
            except Exception as err:
                errors.append(f"{url}: {err}")

        status = "failed" if errors and not collected else "completed"
        return AdapterSearchResult(
            source_id=self.source_id,
            status=status,
            jobs=tuple(collected.values())[: query.max_results],
            error="; ".join(errors) if errors else None,
            requests_made=requests_made,
        )


class CareerPageDiscoveryService:
    """Discovers public ATS board tokens & JSON-LD job listings from company websites/sitemaps."""

    def __init__(self, gateway: SourceHttpGateway) -> None:
        self._gateway = gateway

    async def discover_company_careers(
        self, *, company_name: str, domain_or_url: str
    ) -> CareerDiscoveryResult:
        raw = domain_or_url.strip()
        if not raw.startswith(("http://", "https://")):
            raw = f"https://{raw}"

        # Fast-path: user pasted an ATS URL directly
        direct_ats, direct_token = detect_ats_from_text(raw)
        domain = extract_domain(raw)
        if direct_ats and direct_token:
            return CareerDiscoveryResult(
                company_name=company_name.strip() or direct_token.title(),
                company_domain=domain,
                careers_url=raw,
                ats_type=direct_ats,
                board_token=direct_token,
                notes=f"Detected official {direct_ats} job board ({direct_token}) from URL.",
            )

        parts = urlsplit(raw)
        origin = f"{parts.scheme}://{parts.netloc}"
        candidate_urls = [raw]
        if parts.path in ("", "/"):
            candidate_urls.extend([f"{origin}/careers", f"{origin}/jobs"])

        discovered_jobs: list[RawJobListing] = []
        careers_url: str | None = None
        notes_list: list[str] = []

        for candidate in candidate_urls:
            try:
                resp = await self._gateway.get(candidate, check_robots=True)
            except Exception as err:
                notes_list.append(f"{candidate}: {err}")
                continue
            if resp.status_code != 200:
                continue

            html = resp.text()
            final_url = resp.url
            ats_type, token = detect_ats_from_text(f"{final_url}\n{html}")
            if ats_type and token:
                return CareerDiscoveryResult(
                    company_name=company_name.strip() or (domain or token.title()),
                    company_domain=domain,
                    careers_url=final_url,
                    ats_type=ats_type,
                    board_token=token,
                    notes=(
                        f"Auto-discovered official {ats_type} ATS board ({token}) on {final_url}."
                    ),
                )

            # Check JSON-LD JobPosting blocks on career page
            jsonld = extract_jsonld_job_postings(
                html,
                page_url=final_url,
                source="company_careers",
                fallback_company=company_name.strip() or domain,
            )
            if jsonld:
                careers_url = final_url
                discovered_jobs.extend(jsonld)
                return CareerDiscoveryResult(
                    company_name=company_name.strip() or (domain or "Company"),
                    company_domain=domain,
                    careers_url=careers_url,
                    ats_type="jsonld",
                    board_token=None,
                    discovered_jobs=tuple(discovered_jobs[:50]),
                    notes=(
                        f"Found {len(discovered_jobs)} public schema.org "
                        f"JobPosting(s) at {final_url}."
                    ),
                )

            # Follow an explicit careers/jobs link on the homepage if we haven't checked it
            soup = BeautifulSoup(html, "html.parser")
            for link in soup.find_all("a", href=True):
                href = str(link["href"]).strip()
                label = link.get_text(" ", strip=True).lower()
                if any(
                    word in href.lower() or word in label for word in ("career", "jobs", "hiring")
                ):
                    resolved = urljoin(final_url, href)
                    ats_link, tok_link = detect_ats_from_text(resolved)
                    if ats_link and tok_link:
                        return CareerDiscoveryResult(
                            company_name=company_name.strip() or (domain or tok_link.title()),
                            company_domain=domain,
                            careers_url=resolved,
                            ats_type=ats_link,
                            board_token=tok_link,
                            notes=f"Discovered linked {ats_link} ATS board ({tok_link}).",
                        )
                    if resolved not in candidate_urls and len(candidate_urls) < 6:
                        careers_url = careers_url or resolved
                        candidate_urls.append(resolved)

        # Last check: permitted sitemap.xml for job URLs
        sitemap_url = f"{origin}/sitemap.xml"
        try:
            sm_resp = await self._gateway.get(sitemap_url, check_robots=True)
            if sm_resp.status_code == 200:
                sm_soup = BeautifulSoup(sm_resp.text(), "html.parser")
                job_locs = [
                    loc.get_text(strip=True)
                    for loc in sm_soup.find_all("loc")
                    if any(
                        kw in loc.get_text(strip=True).lower()
                        for kw in ("/job", "/career", "/opening", "/position")
                    )
                ][:5]
                for job_loc in job_locs:
                    try:
                        jr = await self._gateway.get(job_loc, check_robots=True)
                        if jr.status_code == 200:
                            discovered_jobs.extend(
                                extract_jsonld_job_postings(
                                    jr.text(),
                                    page_url=jr.url,
                                    source="company_careers",
                                    fallback_company=company_name.strip() or domain,
                                )
                            )
                    except Exception as err:
                        notes_list.append(f"{job_loc}: {err}")
                if discovered_jobs:
                    return CareerDiscoveryResult(
                        company_name=company_name.strip() or (domain or "Company"),
                        company_domain=domain,
                        careers_url=careers_url or sitemap_url,
                        ats_type="jsonld",
                        board_token=None,
                        discovered_jobs=tuple(discovered_jobs[:50]),
                        notes=(
                            f"Discovered {len(discovered_jobs)} public job posting(s) "
                            f"via {sitemap_url}."
                        ),
                    )
        except Exception as err:
            notes_list.append(f"sitemap: {err}")

        return CareerDiscoveryResult(
            company_name=company_name.strip() or (domain or "Company"),
            company_domain=domain,
            careers_url=careers_url or raw,
            ats_type="unknown",
            board_token=None,
            notes=(
                "No public ATS API (Greenhouse/Lever/Ashby/SmartRecruiters) or schema.org "
                "JobPosting markup detected on public pages."
                + (f" ({'; '.join(notes_list[:2])})" if notes_list else "")
            ),
        )


class CompanyCareersAdapter(BaseJobSourceAdapter):
    """Queries watched companies with public JSON-LD career pages (robots.txt compliant)."""

    source_id = "company_careers"
    display_name = "Company Career Pages (JSON-LD)"
    capability: SourceCapability = "public_page"
    requires_company_boards = True
    region_focus = ("global",)

    def __init__(self, gateway: SourceHttpGateway) -> None:
        super().__init__(gateway)
        self._discoverer = CareerPageDiscoveryService(gateway)

    def get_source_status(self) -> SourceStatusInfo:
        return SourceStatusInfo(
            source_id=self.source_id,
            display_name=self.display_name,
            capability=self.capability,
            status="available",
            configured=True,
            supports_live_search=True,
            requires_company_boards=True,
            notes=(
                "Reads public schema.org JobPosting markup from watched company career pages "
                "while honoring robots.txt."
            ),
            region_focus=self.region_focus,
        )

    async def search_jobs(self, query: SourceQuery) -> AdapterSearchResult:
        targets = [
            b
            for b in query.company_boards
            if isinstance(b, dict)
            and str(b.get("ats_type") or "").lower() in ("jsonld", "public_page", "")
            and str(b.get("careers_url") or "").strip().startswith(("http://", "https://"))
        ]
        if not targets:
            return AdapterSearchResult(
                source_id=self.source_id,
                status="skipped_no_targets",
                notes="Add company career page URLs to your Watchlist to check public pages.",
            )

        collected: dict[str, RawJobListing] = {}
        requests_made = 0
        errors: list[str] = []

        for target in targets[:10]:
            careers_url = str(target["careers_url"]).strip()
            company_name = str(target.get("company_name") or "").strip()
            requests_made += 1
            try:
                resp = await self._gateway.get(careers_url, check_robots=True)
                if resp.status_code != 200:
                    errors.append(f"{careers_url}: HTTP {resp.status_code}")
                    continue
                postings = extract_jsonld_job_postings(
                    resp.text(),
                    page_url=resp.url,
                    source=self.source_id,
                    fallback_company=company_name or None,
                )
                for post in postings:
                    searchable = (
                        f"{post.job_title} {post.company_name} "
                        f"{post.location or ''} {(post.job_description or '')[:1200]}"
                    )
                    if not matches_query_terms(searchable, query.keywords, query.excluded_keywords):
                        continue
                    ok, _ = self.validate_job(post)
                    if ok:
                        collected[post.source_job_id] = post
            except Exception as err:
                errors.append(f"{careers_url}: {err}")

        status = "failed" if errors and not collected else "completed"
        return AdapterSearchResult(
            source_id=self.source_id,
            status=status,
            jobs=tuple(collected.values())[: query.max_results],
            error="; ".join(errors) if errors else None,
            requests_made=requests_made,
        )
