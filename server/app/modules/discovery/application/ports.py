from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Literal, Protocol

SourceCapability = Literal[
    "official_api",
    "public_feed",
    "public_page",
    "user_url",
    "browser_assisted",
    "unsupported",
]


@dataclass(frozen=True, slots=True)
class SourceListing:
    source: str
    external_id: str
    title: str
    company: str | None
    location: str | None
    url: str | None
    posted_at: datetime | None


@dataclass(frozen=True, slots=True)
class SavedSearchRecord:
    id: str
    name: str
    source: str
    query: str
    enabled: bool
    created_at: datetime


@dataclass(frozen=True, slots=True)
class ListingRecord:
    id: str
    source: str
    external_id: str
    title: str
    company: str | None
    location: str | None
    url: str | None
    dedupe_hash: str
    posted_at: datetime | None
    created_at: datetime
    watchlisted: bool


@dataclass(frozen=True, slots=True)
class SourceStatusInfo:
    source_id: str
    display_name: str
    capability: SourceCapability
    status: str  # available | unconfigured | browser_only | rate_limited | degraded | unsupported
    configured: bool
    supports_live_search: bool
    requires_company_boards: bool = False
    notes: str = ""
    region_focus: tuple[str, ...] = ("global",)


@dataclass(frozen=True, slots=True)
class SourceQuery:
    keywords: tuple[str, ...] = ()
    boolean_queries: tuple[str, ...] = ()
    locations: tuple[str, ...] = ()
    work_modes: tuple[str, ...] = ()
    excluded_keywords: tuple[str, ...] = ()
    company_boards: tuple[dict[str, Any], ...] = ()
    feed_urls: tuple[str, ...] = ()
    user_urls: tuple[str, ...] = ()
    max_results: int = 50
    country_code: str = "in"


@dataclass(frozen=True, slots=True)
class RawJobListing:
    source: str
    source_job_id: str
    company_name: str
    job_title: str
    job_url: str
    company_domain: str | None = None
    company_logo_url: str | None = None
    requisition_id: str | None = None
    location: str | None = None
    work_mode: str | None = None
    employment_type: str | None = None
    experience_required: str | None = None
    salary_range: str | None = None
    job_description: str | None = None
    required_skills: tuple[str, ...] = ()
    preferred_skills: tuple[str, ...] = ()
    posted_at: datetime | None = None
    provenance: dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True, slots=True)
class AdapterSearchResult:
    source_id: str
    # completed | skipped_unconfigured | skipped_browser_only | skipped_no_targets
    # | rate_limited | failed
    status: str
    jobs: tuple[RawJobListing, ...] = ()
    error: str | None = None
    requests_made: int = 0
    notes: str | None = None


@dataclass(frozen=True, slots=True)
class CareerDiscoveryResult:
    company_name: str
    company_domain: str | None
    careers_url: str | None
    ats_type: str | None
    board_token: str | None
    discovered_jobs: tuple[RawJobListing, ...] = ()
    notes: str = ""


class JobSourcePort(Protocol):
    source_id: str

    async def fetch(self, *, query: str, limit: int = 20) -> tuple[SourceListing, ...]: ...


class JobSourceAdapter(Protocol):
    source_id: str
    display_name: str
    capability: SourceCapability

    def get_source_status(self) -> SourceStatusInfo: ...

    async def search_jobs(self, query: SourceQuery) -> AdapterSearchResult: ...

    async def fetch_job_details(self, job_url: str) -> RawJobListing | None: ...

    def validate_job(self, raw: RawJobListing) -> tuple[bool, str | None]: ...


class CareerDiscoveryPort(Protocol):
    async def discover_company_careers(
        self, *, company_name: str, domain_or_url: str
    ) -> CareerDiscoveryResult: ...


class DiscoveryRepository(Protocol):
    # Legacy saved searches / listings / watchlist
    async def list_saved_searches(self, user_id: str) -> list[SavedSearchRecord]: ...

    async def create_saved_search(
        self, user_id: str, *, name: str, source: str, query: str
    ) -> SavedSearchRecord: ...

    async def get_saved_search(
        self, user_id: str, saved_search_id: str
    ) -> SavedSearchRecord | None: ...

    async def upsert_listings(
        self, user_id: str, listings: tuple[SourceListing, ...]
    ) -> list[ListingRecord]: ...

    async def list_listings(self, user_id: str, *, limit: int = 50) -> list[ListingRecord]: ...

    async def list_watchlist(self, user_id: str) -> list[ListingRecord]: ...

    async def add_watchlist(self, user_id: str, listing_id: str) -> ListingRecord: ...

    async def listing_counts(self, user_id: str) -> dict[str, Any]: ...

    # Search profiles
    async def list_profiles(self, user_id: str) -> list[dict[str, Any]]: ...

    async def get_profile(self, user_id: str, profile_id: str) -> dict[str, Any] | None: ...

    async def create_profile(self, user_id: str, data: dict[str, Any]) -> dict[str, Any]: ...

    async def update_profile(
        self, user_id: str, profile_id: str, patch: dict[str, Any]
    ) -> dict[str, Any] | None: ...

    async def delete_profile(self, user_id: str, profile_id: str) -> bool: ...

    async def list_due_recurring_profiles(self, now: datetime) -> list[dict[str, Any]]: ...

    async def mark_profile_run(
        self, user_id: str, profile_id: str, *, last_run_at: datetime, next_run_at: datetime | None
    ) -> None: ...

    # Keyword strategies
    async def list_strategies(
        self, user_id: str, *, profile_id: str | None = None
    ) -> list[dict[str, Any]]: ...

    async def get_strategy(self, user_id: str, strategy_id: str) -> dict[str, Any] | None: ...

    async def create_strategy(self, user_id: str, data: dict[str, Any]) -> dict[str, Any]: ...

    async def update_strategy(
        self, user_id: str, strategy_id: str, patch: dict[str, Any]
    ) -> dict[str, Any] | None: ...

    # Company watchlist
    async def list_company_watchlist(self, user_id: str) -> list[dict[str, Any]]: ...

    async def upsert_company_watchlist(
        self, user_id: str, data: dict[str, Any]
    ) -> dict[str, Any]: ...

    async def delete_company_watchlist(self, user_id: str, company_id: str) -> bool: ...

    # Discovered jobs
    async def list_discovered_jobs(
        self, user_id: str, *, limit: int = 200
    ) -> list[dict[str, Any]]: ...

    async def get_discovered_job(self, user_id: str, job_id: str) -> dict[str, Any] | None: ...

    async def find_existing_discovered_job(
        self,
        user_id: str,
        *,
        source: str,
        source_job_id: str,
        canonical_url: str,
        content_hash: str,
    ) -> dict[str, Any] | None: ...

    async def upsert_discovered_job(
        self, user_id: str, data: dict[str, Any]
    ) -> tuple[dict[str, Any], bool]: ...

    async def update_discovered_job(
        self, user_id: str, job_id: str, patch: dict[str, Any]
    ) -> dict[str, Any] | None: ...

    # Search tasks & source runs
    async def create_search_task(self, user_id: str, data: dict[str, Any]) -> dict[str, Any]: ...

    async def get_search_task(self, user_id: str, search_id: str) -> dict[str, Any] | None: ...

    async def get_search_task_unscoped(self, search_id: str) -> dict[str, Any] | None: ...

    async def list_search_tasks(self, user_id: str, *, limit: int = 50) -> list[dict[str, Any]]: ...

    async def update_search_task(
        self, search_id: str, patch: dict[str, Any]
    ) -> dict[str, Any] | None: ...

    async def delete_search_task(self, user_id: str, search_id: str) -> bool: ...

    async def list_interrupted_search_tasks(self) -> list[dict[str, Any]]: ...

    async def upsert_source_run(
        self, user_id: str, search_id: str, source: str, data: dict[str, Any]
    ) -> dict[str, Any]: ...

    async def list_source_runs(self, user_id: str, search_id: str) -> list[dict[str, Any]]: ...

    # Search results
    async def upsert_search_result(
        self, user_id: str, search_id: str, discovered_job_id: str, data: dict[str, Any]
    ) -> dict[str, Any]: ...

    async def list_search_results(
        self,
        user_id: str,
        *,
        search_id: str | None = None,
        limit: int = 100,
        offset: int = 0,
        filter_status: str | None = None,
        application_status: str | None = None,
        source: str | None = None,
        work_mode: str | None = None,
        min_match_score: int | None = None,
        saved_only: bool = False,
        include_dismissed: bool = False,
        search_text: str | None = None,
        sort_by: str = "match_score",
    ) -> tuple[list[dict[str, Any]], int]: ...

    async def get_result_for_job(
        self, user_id: str, discovered_job_id: str, *, search_id: str | None = None
    ) -> dict[str, Any] | None: ...

    async def update_results_for_job(
        self, user_id: str, discovered_job_id: str, patch: dict[str, Any]
    ) -> int: ...

    async def list_recent_results_for_sync(
        self, user_id: str, *, limit: int = 500
    ) -> list[dict[str, Any]]: ...

    async def update_search_result_by_id(
        self, user_id: str, result_id: str, patch: dict[str, Any]
    ) -> dict[str, Any] | None: ...

    async def discovery_kpis(self, user_id: str) -> dict[str, Any]: ...

    # Events
    async def append_event(
        self,
        user_id: str,
        *,
        search_id: str | None,
        event_type: str,
        message: str,
        payload: dict[str, Any] | None = None,
    ) -> dict[str, Any]: ...

    async def list_events(
        self, user_id: str, *, search_id: str | None = None, limit: int = 50
    ) -> list[dict[str, Any]]: ...
