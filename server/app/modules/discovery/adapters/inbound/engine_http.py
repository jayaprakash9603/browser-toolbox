"""REST API endpoints for the AI Job Discovery Engine (`/api/v1/discovery/*`)."""

from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query, status
from pydantic import BaseModel, Field

from app.core.container import inject
from app.core.http.access import AUTHENTICATED, CurrentPrincipal
from app.core.http.problems import not_found, unprocessable
from app.core.ports import NotFound, UowFactory
from app.core.services import UOW
from app.modules.discovery.api import (
    DISCOVERY_KEYWORDS,
    DISCOVERY_ORCHESTRATOR,
    DISCOVERY_REPO,
    DISCOVERY_SYNC,
)
from app.modules.discovery.application.keywords import KeywordStrategyService
from app.modules.discovery.application.orchestrator import DiscoveryOrchestrator
from app.modules.discovery.application.sync import ApplicationSyncService

Orchestrator = Annotated[DiscoveryOrchestrator, Depends(inject(DISCOVERY_ORCHESTRATOR))]
Keywords = Annotated[KeywordStrategyService, Depends(inject(DISCOVERY_KEYWORDS))]
SyncService = Annotated[ApplicationSyncService, Depends(inject(DISCOVERY_SYNC))]
UowDep = Annotated[UowFactory, Depends(inject(UOW))]


# --- Request Schemas ---


class SearchProfileIn(BaseModel):
    name: str = Field(default="Job Search Profile", min_length=1, max_length=140)
    is_active: bool = True
    resume_id: str | None = None
    current_title: str | None = None
    target_roles: list[str] = Field(default_factory=list)
    skills: list[str] = Field(default_factory=list)
    experience_years: float | None = Field(default=None, ge=0, le=50)
    seniority_level: str | None = None
    preferred_locations: list[str] = Field(default_factory=list)
    work_modes: list[str] = Field(default_factory=list)
    employment_types: list[str] = Field(default_factory=list)
    min_salary: int | None = Field(default=None, ge=0)
    salary_currency: str | None = Field(default=None, max_length=12)
    excluded_keywords: list[str] = Field(default_factory=list)
    excluded_companies: list[str] = Field(default_factory=list)
    posted_within_days: int | None = Field(default=None, ge=1, le=365)
    enabled_sources: list[str] = Field(
        default_factory=lambda: ["remotive", "arbeitnow", "greenhouse", "lever", "ashby"]
    )
    feed_urls: list[str] = Field(default_factory=list)
    user_urls: list[str] = Field(default_factory=list)
    max_results_per_source: int = Field(default=40, ge=5, le=100)
    country_code: str = Field(default="in", max_length=8)
    matching_weights: dict[str, float] = Field(default_factory=dict)
    search_frequency: str = Field(default="manual", max_length=24)
    recurring_paused: bool = False


class SearchProfilePatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=140)
    is_active: bool | None = None
    resume_id: str | None = None
    current_title: str | None = None
    target_roles: list[str] | None = None
    skills: list[str] | None = None
    experience_years: float | None = Field(default=None, ge=0, le=50)
    seniority_level: str | None = None
    preferred_locations: list[str] | None = None
    work_modes: list[str] | None = None
    employment_types: list[str] | None = None
    min_salary: int | None = Field(default=None, ge=0)
    salary_currency: str | None = Field(default=None, max_length=12)
    excluded_keywords: list[str] | None = None
    excluded_companies: list[str] | None = None
    posted_within_days: int | None = Field(default=None, ge=1, le=365)
    enabled_sources: list[str] | None = None
    feed_urls: list[str] | None = None
    user_urls: list[str] | None = None
    max_results_per_source: int | None = Field(default=None, ge=5, le=100)
    country_code: str | None = Field(default=None, max_length=8)
    matching_weights: dict[str, float] | None = None
    search_frequency: str | None = Field(default=None, max_length=24)
    recurring_paused: bool | None = None


class PromptProfileIn(BaseModel):
    prompt: str = Field(min_length=3, max_length=2000)
    save_profile: bool = True
    generate_strategy: bool = True
    use_ai: bool = True


class KeywordGenerateIn(BaseModel):
    profile_id: str | None = None
    resume_id: str | None = None
    prompt: str | None = Field(default=None, max_length=1500)
    target_roles: list[str] | None = None
    skills: list[str] | None = None
    preferred_locations: list[str] | None = None
    work_modes: list[str] | None = None
    excluded_keywords: list[str] | None = None
    use_ai: bool = True
    save: bool = True


class KeywordStrategyPut(BaseModel):
    strategy_id: str | None = None
    primary_titles: list[str] = Field(default_factory=list)
    alternative_titles: list[str] = Field(default_factory=list)
    required_skills: list[str] = Field(default_factory=list)
    preferred_skills: list[str] = Field(default_factory=list)
    keyword_combinations: list[str] = Field(default_factory=list)
    boolean_queries: list[str] = Field(default_factory=list)
    excluded_keywords: list[str] = Field(default_factory=list)
    location_queries: list[str] = Field(default_factory=list)
    reasoning: str | None = None
    approved: bool = True


class StartSearchIn(BaseModel):
    profile_id: str | None = None
    strategy_id: str | None = None
    resume_id: str | None = None
    sources: list[str] | None = None
    keyword_overrides: dict[str, Any] | None = None
    profile_overrides: dict[str, Any] | None = None
    run_inline: bool = False


class CompanyWatchlistIn(BaseModel):
    company_name: str = Field(min_length=1, max_length=160)
    company_domain: str | None = Field(default=None, max_length=255)
    website_url: str | None = Field(default=None, max_length=500)
    careers_url: str | None = Field(default=None, max_length=500)
    ats_type: str | None = Field(default=None, max_length=40)
    board_token: str | None = Field(default=None, max_length=160)


class DiscoverCareersIn(BaseModel):
    company_name: str = Field(min_length=1, max_length=160)
    domain_or_url: str = Field(min_length=3, max_length=500)
    save_to_watchlist: bool = True


class BrowserJobItemIn(BaseModel):
    source: str = Field(default="linkedin", max_length=40)
    source_job_id: str | None = Field(default=None, max_length=160)
    job_title: str = Field(min_length=1, max_length=240)
    company_name: str = Field(min_length=1, max_length=180)
    job_url: str = Field(min_length=8, max_length=1000)
    location: str | None = None
    work_mode: str | None = None
    employment_type: str | None = None
    experience_required: str | None = None
    salary_range: str | None = None
    job_description: str | None = None
    requisition_id: str | None = None
    required_skills: list[str] = Field(default_factory=list)
    posted_at: str | None = None


class BrowserIngestIn(BaseModel):
    jobs: list[BrowserJobItemIn] = Field(min_length=1, max_length=50)
    search_id: str | None = None
    resume_id: str | None = None
    mark_saved: bool = False


class ToggleStateIn(BaseModel):
    value: bool = True


def build_engine_router() -> APIRouter:
    router = APIRouter(tags=["discovery"])

    # --- Source Status & KPIs ---

    @router.get(
        "/sources/status",
        operation_id="discoverySourcesStatus",
        openapi_extra=AUTHENTICATED,
    )
    async def sources_status(orchestrator: Orchestrator) -> dict[str, Any]:
        catalog = orchestrator.list_source_catalog()
        return {
            "sources": catalog,
            "live_count": sum(1 for s in catalog if s["supports_live_search"] and s["configured"]),
            "browser_assisted_count": sum(
                1 for s in catalog if s["capability"] == "browser_assisted"
            ),
            "unconfigured_count": sum(1 for s in catalog if not s["configured"]),
        }

    @router.get("/kpis", operation_id="discoveryKpis", openapi_extra=AUTHENTICATED)
    async def discovery_kpis(principal: CurrentPrincipal, uow: UowDep) -> dict[str, Any]:
        async with uow() as work:
            return await work.repo(DISCOVERY_REPO).discovery_kpis(principal.user_id)

    # --- Search Profiles & AI Prompt Interpreter ---

    @router.get("/profiles", operation_id="discoveryListProfiles", openapi_extra=AUTHENTICATED)
    async def list_profiles(principal: CurrentPrincipal, uow: UowDep) -> list[dict[str, Any]]:
        async with uow() as work:
            return await work.repo(DISCOVERY_REPO).list_profiles(principal.user_id)

    @router.post(
        "/profiles",
        status_code=status.HTTP_201_CREATED,
        operation_id="discoveryCreateProfile",
        openapi_extra=AUTHENTICATED,
    )
    async def create_profile(
        payload: SearchProfileIn, principal: CurrentPrincipal, uow: UowDep
    ) -> dict[str, Any]:
        async with uow() as work:
            row = await work.repo(DISCOVERY_REPO).create_profile(
                principal.user_id, payload.model_dump()
            )
            await work.commit()
        return row

    @router.patch(
        "/profiles/{profile_id}",
        operation_id="discoveryUpdateProfile",
        openapi_extra=AUTHENTICATED,
    )
    async def update_profile(
        profile_id: str,
        payload: SearchProfilePatch,
        principal: CurrentPrincipal,
        uow: UowDep,
    ) -> dict[str, Any]:
        patch = payload.model_dump(exclude_unset=True)
        async with uow() as work:
            row = await work.repo(DISCOVERY_REPO).update_profile(
                principal.user_id, profile_id, patch
            )
            if row is None:
                raise not_found("Search profile")
            await work.commit()
        return row

    @router.delete(
        "/profiles/{profile_id}",
        status_code=status.HTTP_204_NO_CONTENT,
        operation_id="discoveryDeleteProfile",
        openapi_extra=AUTHENTICATED,
    )
    async def delete_profile(profile_id: str, principal: CurrentPrincipal, uow: UowDep) -> None:
        async with uow() as work:
            ok = await work.repo(DISCOVERY_REPO).delete_profile(principal.user_id, profile_id)
            if not ok:
                raise not_found("Search profile")
            await work.commit()

    @router.post(
        "/profiles/from-prompt",
        status_code=status.HTTP_201_CREATED,
        operation_id="discoveryProfileFromPrompt",
        openapi_extra=AUTHENTICATED,
    )
    async def profile_from_prompt(
        payload: PromptProfileIn, principal: CurrentPrincipal, keywords: Keywords
    ) -> dict[str, Any]:
        return await keywords.interpret_prompt_to_profile(
            principal.user_id,
            prompt=payload.prompt,
            save_profile=payload.save_profile,
            generate_strategy=payload.generate_strategy,
            use_ai=payload.use_ai,
        )

    # --- Keyword Expansion & Strategy Management ---

    @router.post(
        "/keywords/generate",
        operation_id="discoveryGenerateKeywords",
        openapi_extra=AUTHENTICATED,
    )
    async def generate_keywords(
        payload: KeywordGenerateIn, principal: CurrentPrincipal, keywords: Keywords
    ) -> dict[str, Any]:
        override: dict[str, Any] = {}
        for key in (
            "target_roles",
            "skills",
            "preferred_locations",
            "work_modes",
            "excluded_keywords",
        ):
            val = getattr(payload, key)
            if val is not None:
                override[key] = val
        return await keywords.generate_strategy(
            principal.user_id,
            profile_id=payload.profile_id,
            profile_override=override or None,
            resume_id=payload.resume_id,
            prompt=payload.prompt,
            use_ai=payload.use_ai,
            save=payload.save,
        )

    @router.get(
        "/profiles/{profile_id}/strategies",
        operation_id="discoveryListProfileStrategies",
        openapi_extra=AUTHENTICATED,
    )
    async def list_profile_strategies(
        profile_id: str, principal: CurrentPrincipal, uow: UowDep
    ) -> list[dict[str, Any]]:
        async with uow() as work:
            return await work.repo(DISCOVERY_REPO).list_strategies(
                principal.user_id, profile_id=profile_id
            )

    @router.put(
        "/profiles/{profile_id}/strategy",
        operation_id="discoverySaveProfileStrategy",
        openapi_extra=AUTHENTICATED,
    )
    async def save_profile_strategy(
        profile_id: str,
        payload: KeywordStrategyPut,
        principal: CurrentPrincipal,
        uow: UowDep,
    ) -> dict[str, Any]:
        async with uow() as work:
            repo = work.repo(DISCOVERY_REPO)
            profile = await repo.get_profile(principal.user_id, profile_id)
            if profile is None:
                raise not_found("Search profile")
            data = payload.model_dump(exclude={"strategy_id"})
            data["profile_id"] = profile_id
            if payload.strategy_id:
                updated = await repo.update_strategy(principal.user_id, payload.strategy_id, data)
                if updated is None:
                    raise not_found("Keyword strategy")
                row = updated
            else:
                row = await repo.create_strategy(principal.user_id, data)
            await work.commit()
        return row

    # --- Async Search Lifecycle & History ---

    @router.post(
        "/search",
        status_code=status.HTTP_202_ACCEPTED,
        operation_id="discoveryStartSearch",
        openapi_extra=AUTHENTICATED,
    )
    async def start_search(
        payload: StartSearchIn,
        principal: CurrentPrincipal,
        orchestrator: Orchestrator,
    ) -> dict[str, Any]:
        try:
            task = await orchestrator.start_search(
                principal.user_id,
                profile_id=payload.profile_id,
                strategy_id=payload.strategy_id,
                resume_id=payload.resume_id,
                sources=payload.sources,
                keyword_overrides=payload.keyword_overrides,
                profile_overrides=payload.profile_overrides,
                run_inline=payload.run_inline,
            )
        except NotFound as err:
            raise not_found("Search profile") from err
        return {"search_id": task["id"], "task": task}

    @router.get(
        "/search/{search_id}",
        operation_id="discoveryGetSearchStatus",
        openapi_extra=AUTHENTICATED,
    )
    async def get_search_status(
        search_id: str, principal: CurrentPrincipal, uow: UowDep
    ) -> dict[str, Any]:
        async with uow() as work:
            repo = work.repo(DISCOVERY_REPO)
            task = await repo.get_search_task(principal.user_id, search_id)
            if task is None:
                raise not_found("Search task")
            events = await repo.list_events(principal.user_id, search_id=search_id, limit=25)
        return {**task, "events": events}

    @router.get(
        "/search/{search_id}/results",
        operation_id="discoveryGetSearchResults",
        openapi_extra=AUTHENTICATED,
    )
    async def get_search_results(
        search_id: str,
        principal: CurrentPrincipal,
        uow: UowDep,
        limit: int = Query(default=100, ge=1, le=250),
        offset: int = Query(default=0, ge=0),
        filter_status: str | None = None,
        application_status: str | None = None,
        source: str | None = None,
        work_mode: str | None = None,
        min_match_score: int | None = Query(default=None, ge=0, le=100),
        saved_only: bool = False,
        include_dismissed: bool = False,
        q: str | None = None,
        sort_by: str = "match_score",
    ) -> dict[str, Any]:
        async with uow() as work:
            repo = work.repo(DISCOVERY_REPO)
            task = await repo.get_search_task(principal.user_id, search_id)
            if task is None:
                raise not_found("Search task")
            items, total = await repo.list_search_results(
                principal.user_id,
                search_id=search_id,
                limit=limit,
                offset=offset,
                filter_status=filter_status,
                application_status=application_status,
                source=source,
                work_mode=work_mode,
                min_match_score=min_match_score,
                saved_only=saved_only,
                include_dismissed=include_dismissed,
                search_text=q,
                sort_by=sort_by,
            )
        return {"search_id": search_id, "task": task, "total": total, "items": items}

    @router.post(
        "/search/{search_id}/cancel",
        operation_id="discoveryCancelSearch",
        openapi_extra=AUTHENTICATED,
    )
    async def cancel_search(
        search_id: str, principal: CurrentPrincipal, orchestrator: Orchestrator
    ) -> dict[str, Any]:
        try:
            return await orchestrator.cancel_search(principal.user_id, search_id)
        except NotFound as err:
            raise not_found("Search task") from err

    @router.post(
        "/search/{search_id}/retry",
        status_code=status.HTTP_202_ACCEPTED,
        operation_id="discoveryRetrySearch",
        openapi_extra=AUTHENTICATED,
    )
    async def retry_search(
        search_id: str,
        principal: CurrentPrincipal,
        orchestrator: Orchestrator,
        run_inline: bool = False,
    ) -> dict[str, Any]:
        try:
            task = await orchestrator.retry_search(
                principal.user_id, search_id, run_inline=run_inline
            )
        except NotFound as err:
            raise not_found("Search task") from err
        return {"search_id": task["id"], "task": task}

    @router.get("/history", operation_id="discoveryListHistory", openapi_extra=AUTHENTICATED)
    async def list_history(
        principal: CurrentPrincipal,
        uow: UowDep,
        limit: int = Query(default=30, ge=1, le=100),
    ) -> list[dict[str, Any]]:
        async with uow() as work:
            return await work.repo(DISCOVERY_REPO).list_search_tasks(principal.user_id, limit=limit)

    @router.get(
        "/history/compare",
        operation_id="discoveryCompareSearches",
        openapi_extra=AUTHENTICATED,
    )
    async def compare_history(
        principal: CurrentPrincipal,
        orchestrator: Orchestrator,
        search_a: str = Query(min_length=1),
        search_b: str = Query(min_length=1),
    ) -> dict[str, Any]:
        try:
            return await orchestrator.compare_searches(principal.user_id, search_a, search_b)
        except NotFound as err:
            raise not_found("Search task") from err

    @router.delete(
        "/history/{search_id}",
        status_code=status.HTTP_204_NO_CONTENT,
        operation_id="discoveryDeleteHistory",
        openapi_extra=AUTHENTICATED,
    )
    async def delete_history(search_id: str, principal: CurrentPrincipal, uow: UowDep) -> None:
        async with uow() as work:
            ok = await work.repo(DISCOVERY_REPO).delete_search_task(principal.user_id, search_id)
            if not ok:
                raise not_found("Search task")
            await work.commit()

    # --- Company Watchlist & Career Page ATS Auto-Discovery ---

    @router.get(
        "/companies/watchlist",
        operation_id="discoveryListCompanyWatchlist",
        openapi_extra=AUTHENTICATED,
    )
    async def list_company_watchlist(
        principal: CurrentPrincipal, uow: UowDep
    ) -> list[dict[str, Any]]:
        async with uow() as work:
            return await work.repo(DISCOVERY_REPO).list_company_watchlist(principal.user_id)

    @router.post(
        "/companies/watchlist",
        status_code=status.HTTP_201_CREATED,
        operation_id="discoveryUpsertCompanyWatchlist",
        openapi_extra=AUTHENTICATED,
    )
    async def upsert_company_watchlist(
        payload: CompanyWatchlistIn, principal: CurrentPrincipal, uow: UowDep
    ) -> dict[str, Any]:
        async with uow() as work:
            row = await work.repo(DISCOVERY_REPO).upsert_company_watchlist(
                principal.user_id, payload.model_dump()
            )
            await work.commit()
        return row

    @router.delete(
        "/companies/watchlist/{company_id}",
        status_code=status.HTTP_204_NO_CONTENT,
        operation_id="discoveryDeleteCompanyWatchlist",
        openapi_extra=AUTHENTICATED,
    )
    async def delete_company_watchlist(
        company_id: str, principal: CurrentPrincipal, uow: UowDep
    ) -> None:
        async with uow() as work:
            ok = await work.repo(DISCOVERY_REPO).delete_company_watchlist(
                principal.user_id, company_id
            )
            if not ok:
                raise not_found("Company watchlist entry")
            await work.commit()

    @router.post(
        "/companies/discover-careers",
        operation_id="discoveryDiscoverCompanyCareers",
        openapi_extra=AUTHENTICATED,
    )
    async def discover_company_careers(
        payload: DiscoverCareersIn,
        principal: CurrentPrincipal,
        orchestrator: Orchestrator,
    ) -> dict[str, Any]:
        return await orchestrator.discover_company_careers(
            principal.user_id,
            company_name=payload.company_name,
            domain_or_url=payload.domain_or_url,
            save_to_watchlist=payload.save_to_watchlist,
        )

    # --- Browser-Assisted Portal Ingest ---

    @router.post(
        "/ingest/browser",
        status_code=status.HTTP_201_CREATED,
        operation_id="discoveryIngestBrowserJobs",
        openapi_extra=AUTHENTICATED,
    )
    async def ingest_browser_jobs(
        payload: BrowserIngestIn,
        principal: CurrentPrincipal,
        orchestrator: Orchestrator,
    ) -> dict[str, Any]:
        return await orchestrator.ingest_browser_jobs(
            principal.user_id,
            [j.model_dump() for j in payload.jobs],
            search_id=payload.search_id,
            resume_id=payload.resume_id,
            mark_saved=payload.mark_saved,
        )

    # --- Discovered Jobs Feed, Details & Actions ---

    @router.get("/jobs", operation_id="discoveryListJobs", openapi_extra=AUTHENTICATED)
    async def list_jobs(
        principal: CurrentPrincipal,
        uow: UowDep,
        search_id: str | None = None,
        limit: int = Query(default=100, ge=1, le=250),
        offset: int = Query(default=0, ge=0),
        filter_status: str | None = None,
        application_status: str | None = None,
        source: str | None = None,
        work_mode: str | None = None,
        min_match_score: int | None = Query(default=None, ge=0, le=100),
        saved_only: bool = False,
        include_dismissed: bool = False,
        q: str | None = None,
        sort_by: str = "match_score",
    ) -> dict[str, Any]:
        async with uow() as work:
            items, total = await work.repo(DISCOVERY_REPO).list_search_results(
                principal.user_id,
                search_id=search_id,
                limit=limit,
                offset=offset,
                filter_status=filter_status,
                application_status=application_status,
                source=source,
                work_mode=work_mode,
                min_match_score=min_match_score,
                saved_only=saved_only,
                include_dismissed=include_dismissed,
                search_text=q,
                sort_by=sort_by,
            )
        return {"total": total, "items": items}

    @router.get("/jobs/{job_id}", operation_id="discoveryGetJob", openapi_extra=AUTHENTICATED)
    async def get_job(
        job_id: str,
        principal: CurrentPrincipal,
        uow: UowDep,
        search_id: str | None = None,
    ) -> dict[str, Any]:
        async with uow() as work:
            repo = work.repo(DISCOVERY_REPO)
            result = await repo.get_result_for_job(principal.user_id, job_id, search_id=search_id)
            if result is not None:
                return result
            job = await repo.get_discovered_job(principal.user_id, job_id)
            if job is None:
                raise not_found("Discovered job")
            return {"discovered_job_id": job["id"], "job": job}

    @router.post(
        "/jobs/{job_id}/save",
        operation_id="discoverySaveJob",
        openapi_extra=AUTHENTICATED,
    )
    async def save_job(
        job_id: str,
        principal: CurrentPrincipal,
        uow: UowDep,
        payload: ToggleStateIn | None = None,
    ) -> dict[str, Any]:
        val = payload.value if payload is not None else True
        async with uow() as work:
            repo = work.repo(DISCOVERY_REPO)
            count = await repo.update_results_for_job(principal.user_id, job_id, {"is_saved": val})
            if count == 0:
                raise not_found("Discovered job")
            await work.commit()
            result = await repo.get_result_for_job(principal.user_id, job_id)
        return {"saved": val, "result": result}

    @router.post(
        "/jobs/{job_id}/dismiss",
        operation_id="discoveryDismissJob",
        openapi_extra=AUTHENTICATED,
    )
    async def dismiss_job(
        job_id: str,
        principal: CurrentPrincipal,
        uow: UowDep,
        payload: ToggleStateIn | None = None,
    ) -> dict[str, Any]:
        val = payload.value if payload is not None else True
        async with uow() as work:
            repo = work.repo(DISCOVERY_REPO)
            count = await repo.update_results_for_job(
                principal.user_id, job_id, {"is_dismissed": val}
            )
            if count == 0:
                raise not_found("Discovered job")
            await work.commit()
            result = await repo.get_result_for_job(principal.user_id, job_id)
        return {"dismissed": val, "result": result}

    @router.post(
        "/jobs/{job_id}/track",
        operation_id="discoveryTrackJob",
        openapi_extra=AUTHENTICATED,
    )
    async def track_job(
        job_id: str, principal: CurrentPrincipal, orchestrator: Orchestrator
    ) -> dict[str, Any]:
        try:
            return await orchestrator.track_discovered_job(
                principal.user_id, job_id, status="saved"
            )
        except NotFound as err:
            raise not_found("Discovered job") from err
        except RuntimeError as err:
            raise unprocessable("discovery.job_assistant_unavailable", str(err)) from err

    @router.post(
        "/jobs/{job_id}/mark-applied",
        operation_id="discoveryMarkJobApplied",
        openapi_extra=AUTHENTICATED,
    )
    async def mark_job_applied(
        job_id: str, principal: CurrentPrincipal, orchestrator: Orchestrator
    ) -> dict[str, Any]:
        try:
            return await orchestrator.track_discovered_job(
                principal.user_id, job_id, status="applied"
            )
        except NotFound as err:
            raise not_found("Discovered job") from err
        except RuntimeError as err:
            raise unprocessable("discovery.job_assistant_unavailable", str(err)) from err

    @router.post(
        "/jobs/{job_id}/verify",
        operation_id="discoveryVerifyJob",
        openapi_extra=AUTHENTICATED,
    )
    async def verify_job(
        job_id: str, principal: CurrentPrincipal, orchestrator: Orchestrator
    ) -> dict[str, Any]:
        try:
            return await orchestrator.verify_discovered_job(principal.user_id, job_id)
        except NotFound as err:
            raise not_found("Discovered job") from err

    @router.post(
        "/sync-applications",
        operation_id="discoverySyncApplications",
        openapi_extra=AUTHENTICATED,
    )
    async def sync_applications(principal: CurrentPrincipal, sync: SyncService) -> dict[str, Any]:
        return await sync.sync_user_discovered_results(principal.user_id, trigger="manual_refresh")

    return router
