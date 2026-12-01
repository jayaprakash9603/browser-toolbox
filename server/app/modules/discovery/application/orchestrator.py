"""Asynchronous batch job discovery orchestrator with checkpointing, cancel, retry & SSE."""

from __future__ import annotations

import asyncio
import time
from collections.abc import Callable
from dataclasses import asdict
from datetime import datetime, timedelta
from typing import Any

import structlog

from app.core.clock import utcnow
from app.core.events.realtime import RealtimeBroker
from app.core.jobs import JobQueue
from app.core.ports import NotFound, UowFactory
from app.modules.ai.api import AIExecutor
from app.modules.discovery.api import DISCOVERY_REPO
from app.modules.discovery.application.keywords import KeywordStrategyService
from app.modules.discovery.application.ports import (
    AdapterSearchResult,
    CareerDiscoveryPort,
    JobSourceAdapter,
    RawJobListing,
    SourceQuery,
    SourceStatusInfo,
)
from app.modules.discovery.application.sync import ApplicationSyncService
from app.modules.discovery.domain.application_match import classify_application_status
from app.modules.discovery.domain.dedupe import deduplicate_normalized_jobs
from app.modules.discovery.domain.filtering import evaluate_job_against_profile
from app.modules.discovery.domain.normalization import normalize_raw_job
from app.modules.job_assistant.api import ApplicationLookupPort, ResumeIntelligencePort

log = structlog.get_logger("app.discovery.orchestrator")

_EXPIRED_MARKERS = (
    "no longer accepting applications",
    "this job has expired",
    "job is closed",
    "position has been filled",
    "posting has expired",
    "job not found",
)


def _next_run_for_frequency(freq: str, now: datetime) -> datetime | None:
    f = (freq or "manual").lower()
    if f == "daily":
        return now + timedelta(days=1)
    if f == "every_3_days":
        return now + timedelta(days=3)
    if f == "weekly":
        return now + timedelta(days=7)
    return None


def _json_safe(value: Any) -> Any:
    """Recursively convert datetime/tuple/set values into JSON-serializable primitives."""
    if isinstance(value, datetime):
        return value.isoformat()
    if isinstance(value, dict):
        return {str(k): _json_safe(v) for k, v in value.items()}
    if isinstance(value, (list, tuple, set)):
        return [_json_safe(v) for v in value]
    return value


def _infer_country_code(locations: list[str], default_code: str = "in") -> str:
    joined = " ".join(locations).lower()
    india_cities = ("india", "bengaluru", "bangalore", "hyderabad", "pune", "mumbai", "delhi")
    if any(k in joined for k in india_cities):
        return "in"
    us_cities = ("united states", "usa", "san francisco", "new york", "seattle", "austin")
    if any(k in joined for k in us_cities):
        return "us"
    if any(k in joined for k in ("united kingdom", "london", "manchester")):
        return "gb"
    if any(k in joined for k in ("germany", "berlin", "munich")):
        return "de"
    if "canada" in joined or "toronto" in joined:
        return "ca"
    if "singapore" in joined:
        return "sg"
    return default_code


class DiscoveryOrchestrator:
    """Coordinates async multi-source search batches, checkpointing, matching, and live sync."""

    def __init__(
        self,
        uow: UowFactory,
        adapters: dict[str, JobSourceAdapter],
        keywords: KeywordStrategyService,
        sync_service: ApplicationSyncService,
        *,
        career_discovery: CareerDiscoveryPort | None = None,
        queue: JobQueue | None = None,
        realtime: RealtimeBroker | None = None,
        ai: AIExecutor | None = None,
        resume_port: ResumeIntelligencePort | None = None,
        app_lookup: ApplicationLookupPort | None = None,
        max_concurrent_sources: Callable[[], int] | None = None,
        ai_batch_size: Callable[[], int] | None = None,
        url_verifier: Callable[[str], Any] | None = None,
    ) -> None:
        self._uow = uow
        self._adapters = adapters
        self._keywords = keywords
        self._sync = sync_service
        self._career_discovery = career_discovery
        self._queue = queue
        self._realtime = realtime
        self._ai = ai
        self._resume_port = resume_port
        self._app_lookup = app_lookup
        self._max_concurrent_sources = max_concurrent_sources or (lambda: 4)
        self._ai_batch_size = ai_batch_size or (lambda: 8)
        self._url_verifier = url_verifier
        self._boot_time = utcnow()
        self._active_searches: set[str] = set()

    def list_source_catalog(self) -> list[dict[str, Any]]:
        catalog: list[dict[str, Any]] = []
        for adapter in sorted(self._adapters.values(), key=lambda a: a.source_id):
            info: SourceStatusInfo = adapter.get_source_status()
            catalog.append(
                {
                    "source_id": info.source_id,
                    "display_name": info.display_name,
                    "capability": info.capability,
                    "status": info.status,
                    "configured": info.configured,
                    "supports_live_search": info.supports_live_search,
                    "requires_company_boards": info.requires_company_boards,
                    "notes": info.notes,
                    "region_focus": list(info.region_focus),
                }
            )
        return catalog

    async def _publish_progress(
        self,
        user_id: str,
        event_type: str,
        task: dict[str, Any],
        *,
        message: str = "",
    ) -> None:
        if self._realtime is None:
            return
        await self._realtime.publish(
            event_type,
            {
                "searchId": task["id"],
                "status": task["search_status"],
                "stage": task["current_stage"],
                "progressPercentage": task["progress_percentage"],
                "totalSources": task["total_sources"],
                "completedSources": task["completed_sources"],
                "failedSources": task["failed_sources"],
                "totalJobsDiscovered": task["total_jobs_discovered"],
                "jobsDeduplicated": task["jobs_deduplicated"],
                "jobsProcessed": task["jobs_processed"],
                "jobsFailed": task["jobs_failed"],
                "jobsMatched": task["jobs_matched"],
                "jobsAlreadyApplied": task["jobs_already_applied"],
                "message": message,
            },
            user_id=user_id,
        )

    async def start_search(
        self,
        user_id: str,
        *,
        profile_id: str | None = None,
        strategy_id: str | None = None,
        resume_id: str | None = None,
        sources: list[str] | None = None,
        keyword_overrides: dict[str, Any] | None = None,
        profile_overrides: dict[str, Any] | None = None,
        trigger_kind: str = "manual",
        priority: str = "high",
        run_inline: bool = False,
    ) -> dict[str, Any]:
        """Validate inputs, create QUEUED search task, enqueue async worker, return immediately."""
        profile: dict[str, Any] = {}
        strategy: dict[str, Any] | None = None

        async with self._uow() as work:
            repo = work.repo(DISCOVERY_REPO)
            if profile_id:
                stored_profile = await repo.get_profile(user_id, profile_id)
                if stored_profile is None:
                    raise NotFound("search_profile")
                profile = stored_profile
            else:
                profiles = await repo.list_profiles(user_id)
                if profiles:
                    profile = profiles[0]
                    profile_id = str(profile["id"])

            if profile_overrides:
                non_null = {k: v for k, v in profile_overrides.items() if v is not None}
                profile = {**profile, **non_null}

            if strategy_id:
                strategy = await repo.get_strategy(user_id, strategy_id)
            elif profile_id:
                strategies = await repo.list_strategies(user_id, profile_id=profile_id)
                if strategies:
                    strategy = strategies[0]

        if strategy is None:
            strategy = await self._keywords.generate_strategy(
                user_id,
                profile_id=profile_id,
                profile_override=profile,
                resume_id=resume_id or profile.get("resume_id"),
                use_ai=False,
                save=False,
            )

        if keyword_overrides:
            strategy = {**strategy, **{k: v for k, v in keyword_overrides.items() if v is not None}}

        chosen_sources = list(
            sources
            or profile.get("enabled_sources")
            or ["remotive", "arbeitnow", "greenhouse", "lever", "ashby"]
        )
        valid_sources = [s for s in dict.fromkeys(chosen_sources) if s in self._adapters]
        if not valid_sources:
            valid_sources = ["remotive", "arbeitnow"]

        effective_resume_id = resume_id or profile.get("resume_id")
        resume_version_id: str | None = None
        if self._resume_port is not None:
            try:
                rctx = await self._resume_port.get_active_resume_context(
                    user_id, resume_id=effective_resume_id
                )
                if rctx is not None:
                    effective_resume_id = str(rctx.get("resume_id") or effective_resume_id or "")
                    resume_version_id = str(rctx.get("version_id") or "") or None
            except Exception as err:
                log.debug("discovery_start_resume_lookup_skipped", error=str(err))

        async with self._uow() as work:
            repo = work.repo(DISCOVERY_REPO)
            task = await repo.create_search_task(
                user_id,
                {
                    "search_profile_id": profile_id,
                    "resume_id": effective_resume_id or None,
                    "resume_version_id": resume_version_id,
                    "trigger_kind": trigger_kind,
                    "priority": priority,
                    "search_status": "QUEUED",
                    "current_stage": "QUEUED",
                    "progress_percentage": 0,
                    "total_sources": len(valid_sources),
                    "keywords_snapshot": _json_safe(strategy),
                    "sources_snapshot": valid_sources,
                    "profile_snapshot": _json_safe(profile),
                },
            )
            for src_id in valid_sources:
                adapter = self._adapters[src_id]
                await repo.upsert_source_run(
                    user_id,
                    task["id"],
                    src_id,
                    {"capability": adapter.capability, "status": "pending"},
                )
            await repo.append_event(
                user_id,
                search_id=task["id"],
                event_type="search_queued",
                message=f"Queued multi-source discovery across {len(valid_sources)} source(s).",
                payload={"sources": valid_sources, "trigger": trigger_kind},
            )
            await work.commit()

        await self._publish_progress(
            user_id, "discovery.search.progress", task, message="Search queued."
        )

        if run_inline or self._queue is None:
            await self.execute_search(task["id"])
            async with self._uow() as work:
                refreshed = await work.repo(DISCOVERY_REPO).get_search_task(user_id, task["id"])
                return refreshed or task

        await self._queue.enqueue(
            "discovery.search.run",
            {"search_id": task["id"], "retry_only_failed": False},
            dedupe_key=f"discovery.search:{task['id']}",
        )
        return task

    async def _is_cancelled(self, search_id: str) -> bool:
        async with self._uow() as work:
            task = await work.repo(DISCOVERY_REPO).get_search_task_unscoped(search_id)
            return bool(task and task.get("cancel_requested"))

    async def _mark_cancelled(self, user_id: str, search_id: str) -> dict[str, Any]:
        async with self._uow() as work:
            repo = work.repo(DISCOVERY_REPO)
            updated = await repo.update_search_task(
                search_id,
                {
                    "search_status": "CANCELLED",
                    "current_stage": "CANCELLED",
                    "completed_at": utcnow(),
                },
            )
            await repo.append_event(
                user_id,
                search_id=search_id,
                event_type="search_cancelled",
                message="Search was cancelled cooperatively; partial results were preserved.",
            )
            await work.commit()
        if updated is not None:
            await self._publish_progress(
                user_id, "discovery.search.progress", updated, message="Search cancelled."
            )
            return updated
        raise NotFound("search_task")

    async def execute_search(self, search_id: str, *, retry_only_failed: bool = False) -> None:
        """Execute staged async batch discovery pipeline with checkpointing and cancellation."""
        if search_id in self._active_searches:
            log.debug("discovery_search_already_running", search_id=search_id)
            return
        self._active_searches.add(search_id)
        try:
            await self._execute_search_body(search_id, retry_only_failed=retry_only_failed)
        finally:
            self._active_searches.discard(search_id)

    async def _execute_search_body(
        self, search_id: str, *, retry_only_failed: bool = False
    ) -> None:
        async with self._uow() as work:
            repo = work.repo(DISCOVERY_REPO)
            task = await repo.get_search_task_unscoped(search_id)
            if task is None:
                return
            user_id = str(task["user_id"])
            if task.get("cancel_requested"):
                await self._mark_cancelled(user_id, search_id)
                return
            companies = await repo.list_company_watchlist(user_id)
            existing_runs = {r["source_id"]: r for r in task.get("source_runs") or []}
            task = (
                await repo.update_search_task(
                    search_id,
                    {
                        "search_status": "INITIALIZING",
                        "current_stage": "INITIALIZING",
                        "progress_percentage": 5,
                        "started_at": utcnow(),
                        "error_summary": None,
                    },
                )
                or task
            )
            await work.commit()

        await self._publish_progress(
            user_id, "discovery.search.progress", task, message="Initializing search..."
        )

        profile = dict(task.get("profile_snapshot") or {})
        strategy = dict(task.get("keywords_snapshot") or {})
        sources_list = list(task.get("sources_snapshot") or [])

        # Build query for source adapters
        kw_list: list[str] = []
        for field_name in ("primary_titles", "alternative_titles", "required_skills"):
            for item in strategy.get(field_name) or []:
                s = str(item).strip()
                if s and s not in kw_list:
                    kw_list.append(s)
        if not kw_list:
            kw_list = [str(x) for x in (profile.get("target_roles") or ["Software Engineer"])]

        locations = [str(x) for x in (profile.get("preferred_locations") or [])]
        work_modes = [str(x) for x in (profile.get("work_modes") or [])]
        excluded_kw = list(
            dict.fromkeys(
                [str(x) for x in (profile.get("excluded_keywords") or [])]
                + [str(x) for x in (strategy.get("excluded_keywords") or [])]
            )
        )
        source_query = SourceQuery(
            keywords=tuple(kw_list[:10]),
            boolean_queries=tuple(str(x) for x in (strategy.get("boolean_queries") or [])[:4]),
            locations=tuple(locations),
            work_modes=tuple(work_modes),
            excluded_keywords=tuple(excluded_kw),
            company_boards=tuple(companies),
            feed_urls=tuple(str(x) for x in (profile.get("feed_urls") or [])),
            user_urls=tuple(str(x) for x in (profile.get("user_urls") or [])),
            max_results=int(profile.get("max_results_per_source") or 40),
            country_code=_infer_country_code(
                locations, default_code=str(profile.get("country_code") or "in")
            ),
        )

        # Stage 2: DISCOVERING (bounded concurrency + per-source checkpointing)
        async with self._uow() as work:
            task = (
                await work.repo(DISCOVERY_REPO).update_search_task(
                    search_id,
                    {
                        "search_status": "DISCOVERING",
                        "current_stage": "DISCOVERING",
                        "progress_percentage": 12,
                    },
                )
                or task
            )
            await work.commit()
        await self._publish_progress(
            user_id,
            "discovery.search.progress",
            task,
            message=f"Querying {len(sources_list)} source(s)...",
        )

        sources_to_run: list[str] = []
        for src_id in sources_list:
            prev = existing_runs.get(src_id)
            skip_statuses = (
                "completed",
                "skipped_unconfigured",
                "skipped_browser_only",
                "skipped_no_targets",
            )
            if retry_only_failed and prev is not None and prev.get("status") in skip_statuses:
                continue
            if prev is not None and prev.get("status") == "completed" and not retry_only_failed:
                # Resume checkpoint: skip already completed sources after restart
                continue
            if src_id in self._adapters:
                sources_to_run.append(src_id)

        sem = asyncio.Semaphore(max(1, int(self._max_concurrent_sources())))
        db_lock = asyncio.Lock()
        raw_jobs: list[tuple[RawJobListing, str]] = []
        source_errors: list[str] = []

        async def _run_one_source(src_id: str) -> None:
            adapter = self._adapters[src_id]
            async with sem:
                if await self._is_cancelled(search_id):
                    return
                started = utcnow()
                t0 = time.monotonic()
                prev_attempts = int((existing_runs.get(src_id) or {}).get("attempts") or 0)
                async with db_lock, self._uow() as w:
                    await w.repo(DISCOVERY_REPO).upsert_source_run(
                        user_id,
                        search_id,
                        src_id,
                        {
                            "capability": adapter.capability,
                            "status": "running",
                            "attempts": prev_attempts + 1,
                            "started_at": started,
                        },
                    )
                    await w.commit()
                try:
                    res: AdapterSearchResult = await adapter.search_jobs(source_query)
                except Exception as err:
                    res = AdapterSearchResult(source_id=src_id, status="failed", error=str(err))
                elapsed_ms = round((time.monotonic() - t0) * 1000)

                if res.jobs:
                    for item in res.jobs:
                        raw_jobs.append((item, adapter.capability))
                if res.status in ("failed", "rate_limited") and res.error:
                    source_errors.append(f"{src_id}: {res.error}")

                async with db_lock, self._uow() as w:
                    repo = w.repo(DISCOVERY_REPO)
                    await repo.upsert_source_run(
                        user_id,
                        search_id,
                        src_id,
                        {
                            "capability": adapter.capability,
                            "status": res.status,
                            "attempts": prev_attempts + 1,
                            "jobs_found": len(res.jobs),
                            "duration_ms": elapsed_ms,
                            "error_message": res.error or res.notes,
                            "completed_at": utcnow(),
                        },
                    )
                    runs = await repo.list_source_runs(user_id, search_id)
                    done_count = sum(1 for r in runs if r["status"] not in ("pending", "running"))
                    fail_count = sum(1 for r in runs if r["status"] in ("failed", "rate_limited"))
                    pct = 12 + round((done_count / max(1, len(sources_list))) * 28)
                    updated_task = await repo.update_search_task(
                        search_id,
                        {
                            "completed_sources": done_count,
                            "failed_sources": fail_count,
                            "progress_percentage": min(40, pct),
                        },
                    )
                    await w.commit()
                if updated_task is not None:
                    await self._publish_progress(
                        user_id,
                        "discovery.search.progress",
                        updated_task,
                        message=(
                            f"Finished source {adapter.display_name} "
                            f"({res.status}, {len(res.jobs)} jobs)."
                        ),
                    )

        await asyncio.gather(*(_run_one_source(s) for s in sources_to_run))

        if await self._is_cancelled(search_id):
            await self._mark_cancelled(user_id, search_id)
            return

        # Stage 3: NORMALIZING & DEDUPLICATING
        async with self._uow() as work:
            task = (
                await work.repo(DISCOVERY_REPO).update_search_task(
                    search_id,
                    {
                        "search_status": "NORMALIZING",
                        "current_stage": "NORMALIZING",
                        "progress_percentage": 46,
                        "total_jobs_discovered": len(raw_jobs),
                    },
                )
                or task
            )
            await work.commit()
        await self._publish_progress(
            user_id,
            "discovery.search.progress",
            task,
            message=f"Normalizing & deduplicating {len(raw_jobs)} discovered listing(s)...",
        )

        normalized_batch: list[dict[str, Any]] = []
        for raw_listing, cap in raw_jobs:
            norm = normalize_raw_job(asdict(raw_listing))
            norm["source_capability"] = cap
            norm["data_origin"] = "live"
            normalized_batch.append(norm)

        unique_jobs, dedup_removed = deduplicate_normalized_jobs(normalized_batch)

        # Stage 4: FILTERING & LIVE APPLICATION-HISTORY CHECK
        live_apps, lookup_available = await self._sync.load_live_application_dicts(user_id)

        persisted_pairs: list[tuple[dict[str, Any], dict[str, Any]]] = []
        filtered_out = 0
        already_applied_count = 0

        async with self._uow() as work:
            repo = work.repo(DISCOVERY_REPO)
            for norm in unique_jobs:
                job_row, _created = await repo.upsert_discovered_job(user_id, norm)
                decision = evaluate_job_against_profile(norm, profile, strategy)
                if decision.status == "DOES_NOT_MEET":
                    filtered_out += 1
                app_match = classify_application_status(
                    job_row, live_apps, lookup_available=lookup_available
                )
                if app_match["application_status"] in (
                    "ALREADY_APPLIED",
                    "APPLICATION_IN_PROGRESS",
                    "PREVIOUSLY_REJECTED",
                ):
                    already_applied_count += 1

                matched_applied_dt: datetime | None = None
                if app_match.get("matched_applied_at"):
                    try:
                        matched_applied_dt = datetime.fromisoformat(
                            str(app_match["matched_applied_at"]).replace("Z", "+00:00")
                        )
                    except ValueError:
                        matched_applied_dt = None

                res_row = await repo.upsert_search_result(
                    user_id,
                    search_id,
                    job_row["id"],
                    {
                        "filter_status": decision.status,
                        "filter_reasons": list(decision.reasons),
                        "match_status": (
                            "skipped_filtered" if decision.status == "DOES_NOT_MEET" else "pending"
                        ),
                        "application_status": app_match["application_status"],
                        "matched_application_id": app_match["matched_application_id"],
                        "matched_application_stage": app_match["matched_stage"],
                        "matched_applied_at": matched_applied_dt,
                        "application_match_reason": app_match["application_match_reason"],
                    },
                )
                persisted_pairs.append((res_row, job_row))

            # Also include any pending results from earlier attempts on retry/resume
            all_results, _ = await repo.list_search_results(
                user_id, search_id=search_id, limit=500, include_dismissed=True
            )
            total_filtered_out = sum(
                1 for r in all_results if r.get("filter_status") == "DOES_NOT_MEET"
            )
            total_already_applied = sum(
                1
                for r in all_results
                if r.get("application_status")
                in ("ALREADY_APPLIED", "APPLICATION_IN_PROGRESS", "PREVIOUSLY_REJECTED")
            )
            task = (
                await repo.update_search_task(
                    search_id,
                    {
                        "search_status": "FILTERING",
                        "current_stage": "FILTERING",
                        "progress_percentage": 62,
                        "total_jobs_discovered": max(
                            int(task.get("total_jobs_discovered") or 0),
                            len(raw_jobs),
                            len(all_results),
                        ),
                        "jobs_deduplicated": max(
                            int(task.get("jobs_deduplicated") or 0), dedup_removed
                        ),
                        "jobs_filtered": total_filtered_out,
                        "jobs_already_applied": total_already_applied,
                    },
                )
                or task
            )
            await work.commit()

        await self._publish_progress(
            user_id,
            "discovery.search.progress",
            task,
            message=(
                f"Filtered & checked live applications across {len(all_results)} unique job(s)."
            ),
        )

        # Stage 5: BATCH ANALYZING & RESUME MATCHING (skipping filtered-out & already-matched!)
        eligible = [
            r
            for r in all_results
            if r["filter_status"] != "DOES_NOT_MEET" and r["match_status"] in ("pending", "failed")
        ]
        batch_size = max(1, int(self._ai_batch_size()))
        processed_count = sum(
            1 for r in all_results if r["match_status"] in ("completed", "skipped_filtered")
        )
        matched_count = sum(1 for r in all_results if r["match_status"] == "completed")
        failed_jobs_count = 0

        async with self._uow() as work:
            task = (
                await work.repo(DISCOVERY_REPO).update_search_task(
                    search_id,
                    {
                        "search_status": "MATCHING",
                        "current_stage": "MATCHING",
                        "progress_percentage": 68,
                    },
                )
                or task
            )
            await work.commit()

        weights = profile.get("matching_weights") or None
        user_prefs = {
            "preferred_locations": list(profile.get("preferred_locations") or []),
            "work_modes": list(profile.get("work_modes") or []),
            "preferred_titles": list(profile.get("target_roles") or []),
        }
        resume_id = task.get("resume_id")

        for start_idx in range(0, len(eligible), batch_size):
            if await self._is_cancelled(search_id):
                await self._mark_cancelled(user_id, search_id)
                return

            chunk = eligible[start_idx : start_idx + batch_size]
            for item in chunk:
                job_dict = item["job"]
                job_id = str(job_dict["id"])
                try:
                    match_res: dict[str, Any] | None = None
                    ats_res: dict[str, Any] | None = None
                    if self._resume_port is not None:
                        match_res = await self._resume_port.evaluate_job_against_resume(
                            user_id,
                            job_ref_id=job_id,
                            job_source_kind="discovered_job",
                            job_payload=job_dict,
                            resume_id=resume_id,
                            weights=weights,
                            user_preferences=user_prefs,
                            use_ai_explanation=False,
                        )
                        ats_res = await self._resume_port.evaluate_ats_against_resume(
                            user_id,
                            job_ref_id=job_id,
                            job_payload=job_dict,
                            resume_id=resume_id,
                            match_result=match_res,
                        )

                    patch_res: dict[str, Any] = {"match_status": "completed"}
                    if match_res is not None:
                        patch_res.update(
                            {
                                "job_match_score": match_res.get("job_match_score"),
                                "match_band": match_res.get("match_band"),
                                "matching_skills": list(match_res.get("matching_skills") or []),
                                "missing_skills": list(match_res.get("missing_skills") or []),
                                "match_summary": _json_safe(match_res),
                            }
                        )
                    if ats_res is not None:
                        patch_res.update(
                            {
                                "ats_compatibility_score": ats_res.get(
                                    "estimated_ats_compatibility"
                                ),
                                "required_keyword_coverage": ats_res.get(
                                    "required_keyword_coverage"
                                ),
                                "preferred_keyword_coverage": ats_res.get(
                                    "preferred_keyword_coverage"
                                ),
                                "ats_summary": _json_safe(ats_res),
                                "analysis_origin": "estimated",
                            }
                        )

                    async with self._uow() as w:
                        await w.repo(DISCOVERY_REPO).upsert_search_result(
                            user_id, search_id, job_id, patch_res
                        )
                        await w.commit()
                    matched_count += 1
                    processed_count += 1
                except Exception as err:
                    log.warning("discovery_job_match_failed", job_id=job_id, error=str(err))
                    failed_jobs_count += 1
                    async with self._uow() as w:
                        await w.repo(DISCOVERY_REPO).upsert_search_result(
                            user_id, search_id, job_id, {"match_status": "failed"}
                        )
                        await w.commit()

            pct = 68 + round(((start_idx + len(chunk)) / max(1, len(eligible))) * 28)
            async with self._uow() as w:
                task = (
                    await w.repo(DISCOVERY_REPO).update_search_task(
                        search_id,
                        {
                            "jobs_processed": processed_count,
                            "jobs_matched": matched_count,
                            "jobs_failed": failed_jobs_count,
                            "progress_percentage": min(96, pct),
                        },
                    )
                    or task
                )
                await w.commit()
            await self._publish_progress(
                user_id,
                "discovery.search.progress",
                task,
                message=f"Analyzed & matched {processed_count}/{len(all_results)} job(s)...",
            )

        # Stage 6: Finalize status honestly
        async with self._uow() as work:
            repo = work.repo(DISCOVERY_REPO)
            runs = await repo.list_source_runs(user_id, search_id)
            failed_runs = [r for r in runs if r["status"] in ("failed", "rate_limited")]
            succeeded_runs = [r for r in runs if r["status"] == "completed"]

            if failed_runs and not succeeded_runs and len(all_results) == 0:
                final_status = "FAILED"
            elif failed_runs or failed_jobs_count > 0:
                final_status = "PARTIALLY_COMPLETED"
            else:
                final_status = "COMPLETED"

            error_summary = "; ".join(source_errors[:5]) if source_errors else None
            done_runs = [r for r in runs if r["status"] not in ("pending", "running")]
            task = (
                await repo.update_search_task(
                    search_id,
                    {
                        "search_status": final_status,
                        "current_stage": final_status,
                        "progress_percentage": 100,
                        "completed_sources": len(done_runs),
                        "failed_sources": len(failed_runs),
                        "jobs_processed": processed_count,
                        "jobs_matched": matched_count,
                        "jobs_failed": failed_jobs_count,
                        "completed_at": utcnow(),
                        "error_summary": error_summary,
                    },
                )
                or task
            )
            await repo.append_event(
                user_id,
                search_id=search_id,
                event_type=f"search_{final_status.lower()}",
                message=(
                    f"Search finished ({final_status}): {len(all_results)} unique job(s), "
                    f"{matched_count} matched."
                ),
                payload={
                    "status": final_status,
                    "unique_jobs": len(all_results),
                    "failed_sources": len(failed_runs),
                },
            )
            await work.commit()

        sse_type = (
            "discovery.search.failed" if final_status == "FAILED" else "discovery.search.completed"
        )
        await self._publish_progress(
            user_id,
            sse_type,
            task,
            message=f"Search {final_status.lower().replace('_', ' ')}.",
        )

    async def cancel_search(self, user_id: str, search_id: str) -> dict[str, Any]:
        async with self._uow() as work:
            repo = work.repo(DISCOVERY_REPO)
            task = await repo.get_search_task(user_id, search_id)
            if task is None:
                raise NotFound("search_task")
            patch: dict[str, Any] = {"cancel_requested": True}
            if task["search_status"] == "QUEUED":
                patch.update(
                    {
                        "search_status": "CANCELLED",
                        "current_stage": "CANCELLED",
                        "completed_at": utcnow(),
                    }
                )
            updated = await repo.update_search_task(search_id, patch)
            await work.commit()
        return updated or task

    async def retry_search(
        self, user_id: str, search_id: str, *, run_inline: bool = False
    ) -> dict[str, Any]:
        """Retry ONLY failed/rate-limited sources and failed/pending match items."""
        async with self._uow() as work:
            repo = work.repo(DISCOVERY_REPO)
            task = await repo.get_search_task(user_id, search_id)
            if task is None:
                raise NotFound("search_task")
            for run in task.get("source_runs") or []:
                if run["status"] in ("failed", "rate_limited"):
                    await repo.upsert_source_run(
                        user_id,
                        search_id,
                        run["source_id"],
                        {"status": "pending", "error_message": None},
                    )
            updated = await repo.update_search_task(
                search_id,
                {
                    "search_status": "QUEUED",
                    "current_stage": "QUEUED",
                    "cancel_requested": False,
                    "completed_at": None,
                    "error_summary": None,
                },
            )
            await repo.append_event(
                user_id,
                search_id=search_id,
                event_type="search_retried",
                message="Queued targeted retry for failed sources and incomplete items.",
            )
            await work.commit()

        if run_inline or self._queue is None:
            await self.execute_search(search_id, retry_only_failed=True)
            async with self._uow() as work:
                return (await work.repo(DISCOVERY_REPO).get_search_task(user_id, search_id)) or (
                    updated or task
                )

        await self._queue.enqueue(
            "discovery.search.run",
            {"search_id": search_id, "retry_only_failed": True},
            dedupe_key=f"discovery.retry:{search_id}:{utcnow().timestamp():.0f}",
        )
        return updated or task

    async def recover_interrupted_searches(self, *, only_before_boot: bool = True) -> int:
        async with self._uow() as work:
            interrupted = await work.repo(DISCOVERY_REPO).list_interrupted_search_tasks()
        resumed = 0
        for task in interrupted:
            task_id = str(task["id"])
            if task_id in self._active_searches:
                continue
            if only_before_boot:
                raw_created = task.get("created_at")
                if isinstance(raw_created, str):
                    try:
                        created_dt = datetime.fromisoformat(raw_created.replace("Z", "+00:00"))
                        if created_dt >= self._boot_time:
                            continue
                    except ValueError:
                        pass
            if self._queue is not None:
                await self._queue.enqueue(
                    "discovery.search.run",
                    {"search_id": task_id, "retry_only_failed": False},
                    dedupe_key=f"discovery.recover:{task_id}",
                )
            else:
                await self.execute_search(task_id, retry_only_failed=False)
            resumed += 1
        return resumed

    async def run_due_recurring_searches(self) -> int:
        now = utcnow()
        async with self._uow() as work:
            due_profiles = await work.repo(DISCOVERY_REPO).list_due_recurring_profiles(now)
        triggered = 0
        for prof in due_profiles:
            next_at = _next_run_for_frequency(str(prof.get("search_frequency") or "manual"), now)
            async with self._uow() as work:
                await work.repo(DISCOVERY_REPO).mark_profile_run(
                    str(prof["user_id"]),
                    str(prof["id"]),
                    last_run_at=now,
                    next_run_at=next_at,
                )
                await work.commit()
            await self.start_search(
                str(prof["user_id"]),
                profile_id=str(prof["id"]),
                trigger_kind="recurring",
                priority="normal",
            )
            triggered += 1
        return triggered

    async def discover_company_careers(
        self,
        user_id: str,
        *,
        company_name: str,
        domain_or_url: str,
        save_to_watchlist: bool = True,
    ) -> dict[str, Any]:
        if self._career_discovery is None:
            raise RuntimeError("Career discovery adapter is not registered")
        res = await self._career_discovery.discover_company_careers(
            company_name=company_name, domain_or_url=domain_or_url
        )
        saved: dict[str, Any] | None = None
        if save_to_watchlist:
            async with self._uow() as work:
                saved = await work.repo(DISCOVERY_REPO).upsert_company_watchlist(
                    user_id,
                    {
                        "company_name": res.company_name,
                        "company_domain": res.company_domain,
                        "website_url": domain_or_url,
                        "careers_url": res.careers_url,
                        "ats_type": res.ats_type,
                        "board_token": res.board_token,
                        "last_status": "discovered" if res.ats_type != "unknown" else "unmapped",
                    },
                )
                await work.commit()
        return {
            "company_name": res.company_name,
            "company_domain": res.company_domain,
            "careers_url": res.careers_url,
            "ats_type": res.ats_type,
            "board_token": res.board_token,
            "discovered_job_count": len(res.discovered_jobs),
            "notes": res.notes,
            "watchlist_entry": saved,
        }

    async def ingest_browser_jobs(
        self,
        user_id: str,
        jobs_payload: list[dict[str, Any]],
        *,
        search_id: str | None = None,
        resume_id: str | None = None,
        mark_saved: bool = False,
    ) -> dict[str, Any]:
        """User-authorized browser-assisted ingestion from LinkedIn, Naukri, Indeed, etc."""
        live_apps, lookup_available = await self._sync.load_live_application_dicts(user_id)

        async with self._uow() as work:
            repo = work.repo(DISCOVERY_REPO)
            target_search_id = search_id
            if not target_search_id:
                task = await repo.create_search_task(
                    user_id,
                    {
                        "trigger_kind": "browser_ingest",
                        "priority": "high",
                        "search_status": "COMPLETED",
                        "current_stage": "COMPLETED",
                        "progress_percentage": 100,
                        "total_sources": 1,
                        "completed_sources": 1,
                        "sources_snapshot": ["browser_assisted"],
                        "resume_id": resume_id,
                    },
                )
                target_search_id = str(task["id"])
            await work.commit()

        ingested: list[dict[str, Any]] = []
        for raw_item in jobs_payload[:50]:
            norm = normalize_raw_job(raw_item)
            norm["source_capability"] = "browser_assisted"
            norm["data_origin"] = "browser_ingest"
            async with self._uow() as work:
                repo = work.repo(DISCOVERY_REPO)
                job_row, _ = await repo.upsert_discovered_job(user_id, norm)
                app_match = classify_application_status(
                    job_row, live_apps, lookup_available=lookup_available
                )
                res_row = await repo.upsert_search_result(
                    user_id,
                    target_search_id,
                    job_row["id"],
                    {
                        "filter_status": "MEETS_CRITERIA",
                        "match_status": "pending",
                        "application_status": app_match["application_status"],
                        "matched_application_id": app_match["matched_application_id"],
                        "matched_application_stage": app_match["matched_stage"],
                        "application_match_reason": app_match["application_match_reason"],
                        "is_saved": mark_saved,
                    },
                )
                await work.commit()

            if self._resume_port is not None:
                try:
                    match_res = await self._resume_port.evaluate_job_against_resume(
                        user_id,
                        job_ref_id=job_row["id"],
                        job_source_kind="discovered_job",
                        job_payload=job_row,
                        resume_id=resume_id,
                        use_ai_explanation=False,
                    )
                    ats_res = await self._resume_port.evaluate_ats_against_resume(
                        user_id,
                        job_ref_id=job_row["id"],
                        job_payload=job_row,
                        resume_id=resume_id,
                        match_result=match_res,
                    )
                    async with self._uow() as work:
                        res_row = await work.repo(DISCOVERY_REPO).upsert_search_result(
                            user_id,
                            target_search_id,
                            job_row["id"],
                            {
                                "match_status": "completed",
                                "job_match_score": match_res.get("job_match_score"),
                                "match_band": match_res.get("match_band"),
                                "ats_compatibility_score": ats_res.get(
                                    "estimated_ats_compatibility"
                                ),
                                "required_keyword_coverage": ats_res.get(
                                    "required_keyword_coverage"
                                ),
                                "preferred_keyword_coverage": ats_res.get(
                                    "preferred_keyword_coverage"
                                ),
                                "matching_skills": list(match_res.get("matching_skills") or []),
                                "missing_skills": list(match_res.get("missing_skills") or []),
                                "match_summary": _json_safe(match_res),
                                "ats_summary": _json_safe(ats_res),
                            },
                        )
                        await work.commit()
                except Exception as err:
                    log.debug("browser_ingest_match_skipped", error=str(err))
            ingested.append(res_row)

        matched_ingested = sum(1 for x in ingested if x.get("match_status") == "completed")
        async with self._uow() as work:
            await work.repo(DISCOVERY_REPO).update_search_task(
                target_search_id,
                {
                    "total_jobs_discovered": len(ingested),
                    "jobs_processed": len(ingested),
                    "jobs_matched": matched_ingested,
                    "completed_at": utcnow(),
                },
            )
            await work.commit()

        if self._realtime is not None:
            await self._realtime.publish(
                "discovery.search.completed",
                {
                    "searchId": target_search_id,
                    "status": "COMPLETED",
                    "totalJobsDiscovered": len(ingested),
                    "jobsProcessed": len(ingested),
                    "jobsMatched": matched_ingested,
                    "message": "Browser job saved",
                },
                user_id=user_id,
            )

        return {"search_id": target_search_id, "ingested_count": len(ingested), "items": ingested}

    async def verify_discovered_job(self, user_id: str, job_id: str) -> dict[str, Any]:
        """Safely check whether a discovered job URL is still active, expired, or unverified."""
        async with self._uow() as work:
            job = await work.repo(DISCOVERY_REPO).get_discovered_job(user_id, job_id)
            if job is None:
                raise NotFound("discovered_job")

        url = str(job.get("job_url") or "")
        status = "unverified"
        detail = "No job URL available."
        if url and self._url_verifier is not None:
            try:
                status_code, body_text = await self._url_verifier(url)
                if status_code in (404, 410):
                    status = "expired"
                    detail = f"Remote listing returned HTTP {status_code}."
                elif 200 <= status_code < 300:
                    low = (body_text or "")[:8000].lower()
                    if any(marker in low for marker in _EXPIRED_MARKERS):
                        status = "expired"
                        detail = (
                            "Job posting indicates it is closed or no longer accepting "
                            "applications."
                        )
                    else:
                        status = "active"
                        detail = "Job listing URL responded with HTTP 200."
                elif status_code in (401, 403, 429):
                    status = "unverified"
                    detail = f"Portal restricted direct verification (HTTP {status_code})."
                else:
                    status = "unverified"
                    detail = f"Listing returned HTTP {status_code}."
            except Exception as err:
                status = "unverified"
                detail = f"Could not verify listing: {err}"

        async with self._uow() as work:
            updated = await work.repo(DISCOVERY_REPO).update_discovered_job(
                user_id,
                job_id,
                {"availability_status": status, "last_verified_at": utcnow()},
            )
            await work.commit()
        return {"job": updated or job, "availability_status": status, "detail": detail}

    async def track_discovered_job(
        self, user_id: str, job_id: str, *, status: str = "saved"
    ) -> dict[str, Any]:
        """Track or mark-applied a discovered job in Job Assistant and sync immediately."""
        if self._app_lookup is None:
            raise RuntimeError("Job Assistant module is required to track applications")
        async with self._uow() as work:
            job = await work.repo(DISCOVERY_REPO).get_discovered_job(user_id, job_id)
            if job is None:
                raise NotFound("discovered_job")

        tracked = await self._app_lookup.track_external_job(
            user_id,
            title=str(job.get("job_title") or "Untitled Role"),
            company_name=job.get("company_name"),
            location=job.get("location"),
            work_mode=job.get("work_mode"),
            employment_type=job.get("employment_type"),
            source=job.get("source"),
            external_id=job.get("source_job_id"),
            url=job.get("job_url"),
            canonical_url=job.get("canonical_url"),
            requisition_id=job.get("requisition_id"),
            description=job.get("job_description"),
            salary_range=job.get("salary_range"),
            status=status,
        )
        sync_summary = await self._sync.sync_user_discovered_results(
            user_id, trigger=f"track:{status}"
        )
        async with self._uow() as work:
            result = await work.repo(DISCOVERY_REPO).get_result_for_job(user_id, job_id)
        return {
            "application_id": tracked.get("application_id"),
            "job_id": tracked.get("job_id"),
            "status": tracked.get("status"),
            "result": result,
            "sync": sync_summary,
        }

    async def compare_searches(
        self, user_id: str, search_a_id: str, search_b_id: str
    ) -> dict[str, Any]:
        async with self._uow() as work:
            repo = work.repo(DISCOVERY_REPO)
            task_a = await repo.get_search_task(user_id, search_a_id)
            task_b = await repo.get_search_task(user_id, search_b_id)
            if task_a is None or task_b is None:
                raise NotFound("search_task")
            res_a, _ = await repo.list_search_results(
                user_id, search_id=search_a_id, limit=500, include_dismissed=True
            )
            res_b, _ = await repo.list_search_results(
                user_id, search_id=search_b_id, limit=500, include_dismissed=True
            )

        map_a = {r["discovered_job_id"]: r for r in res_a}
        map_b = {r["discovered_job_id"]: r for r in res_b}
        keys_a, keys_b = set(map_a), set(map_b)
        return {
            "search_a": task_a,
            "search_b": task_b,
            "common_count": len(keys_a & keys_b),
            "new_in_b_count": len(keys_b - keys_a),
            "removed_from_a_count": len(keys_a - keys_b),
            "new_in_b": [map_b[k] for k in (keys_b - keys_a)][:50],
            "removed_from_a": [map_a[k] for k in (keys_a - keys_b)][:50],
        }
