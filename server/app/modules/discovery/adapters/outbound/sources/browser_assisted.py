"""Honest browser-assisted portal catalog (never bypasses login, paywalls, or anti-bot walls)."""

from __future__ import annotations

from app.modules.discovery.adapters.outbound.sources.base import default_validate_job
from app.modules.discovery.application.ports import (
    AdapterSearchResult,
    RawJobListing,
    SourceCapability,
    SourceQuery,
    SourceStatusInfo,
)

BROWSER_ASSISTED_PORTALS: tuple[tuple[str, str, tuple[str, ...]], ...] = (
    ("linkedin", "LinkedIn Jobs", ("global", "india", "us", "europe")),
    ("naukri", "Naukri.com", ("india",)),
    ("indeed", "Indeed", ("global", "india", "us", "uk")),
    ("glassdoor", "Glassdoor", ("global", "india", "us")),
    ("foundit", "Foundit (Monster India)", ("india", "apac")),
    ("wellfound", "Wellfound (AngelList)", ("global", "us", "india")),
    ("internshala", "Internshala", ("india",)),
    ("cutshort", "Cutshort", ("india",)),
    ("hirist", "Hirist", ("india",)),
    ("iimjobs", "IIMJobs", ("india",)),
    ("workday", "Workday Portals", ("global",)),
)


class BrowserAssistedPortalAdapter:
    """Explicitly reports browser_assisted capability; never scrapes behind auth or CAPTCHAs."""

    capability: SourceCapability = "browser_assisted"

    def __init__(
        self,
        *,
        source_id: str,
        display_name: str,
        region_focus: tuple[str, ...] = ("global",),
    ) -> None:
        self.source_id = source_id
        self.display_name = display_name
        self._region_focus = region_focus

    def get_source_status(self) -> SourceStatusInfo:
        return SourceStatusInfo(
            source_id=self.source_id,
            display_name=self.display_name,
            capability=self.capability,
            status="browser_only",
            configured=True,
            supports_live_search=False,
            requires_company_boards=False,
            notes=(
                f"{self.display_name} requires user login or enforces anti-bot rules. "
                "Direct server scraping is intentionally disabled; browse normally and use "
                "'Send to Discovery' in the extension to ingest jobs with full match/ATS analysis."
            ),
            region_focus=self._region_focus,
        )

    async def search_jobs(self, query: SourceQuery) -> AdapterSearchResult:
        del query
        return AdapterSearchResult(
            source_id=self.source_id,
            status="skipped_browser_only",
            notes=(
                f"{self.display_name} is browser-assisted only — open listings in your browser "
                "and click 'Send to Discovery' to import them."
            ),
        )

    async def fetch_job_details(self, job_url: str) -> RawJobListing | None:
        del job_url
        return None

    def validate_job(self, raw: RawJobListing) -> tuple[bool, str | None]:
        return default_validate_job(raw)


def build_browser_assisted_adapters() -> dict[str, BrowserAssistedPortalAdapter]:
    return {
        source_id: BrowserAssistedPortalAdapter(
            source_id=source_id,
            display_name=display_name,
            region_focus=regions,
        )
        for source_id, display_name, regions in BROWSER_ASSISTED_PORTALS
    }
