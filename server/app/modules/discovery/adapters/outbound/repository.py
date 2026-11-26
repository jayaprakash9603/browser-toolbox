from __future__ import annotations

import hashlib
from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import asc, desc, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import utcnow
from app.core.db import soft_delete
from app.core.ports import NotFound
from app.modules.discovery.adapters.outbound.models import (
    DiscCompanyWatchlistRow,
    DiscDiscoveredJobRow,
    DiscDiscoveryEventRow,
    DiscKeywordStrategyRow,
    DiscListingRow,
    DiscSavedSearchRow,
    DiscSearchProfileRow,
    DiscSearchResultRow,
    DiscSearchSourceRunRow,
    DiscSearchTaskRow,
    DiscWatchlistRow,
)
from app.modules.discovery.application.ports import (
    ListingRecord,
    SavedSearchRecord,
    SourceListing,
)
from app.modules.discovery.domain.listings import listing_dedupe_hash
from app.modules.discovery.domain.normalization import normalize_company_key

_ACTIVE_TASK_STATUSES = (
    "QUEUED",
    "INITIALIZING",
    "DISCOVERING",
    "NORMALIZING",
    "DEDUPLICATING",
    "FILTERING",
    "ANALYZING",
    "MATCHING",
)


def _compute_next_run(frequency: str, now: datetime) -> datetime | None:
    freq = (frequency or "manual").lower()
    if freq == "daily":
        return now + timedelta(days=1)
    if freq == "every_3_days":
        return now + timedelta(days=3)
    if freq == "weekly":
        return now + timedelta(days=7)
    return None


def _profile_to_dict(row: DiscSearchProfileRow) -> dict[str, Any]:
    prof = dict(row.professional_profile or {})
    job_p = dict(row.job_preferences or {})
    srch_p = dict(row.search_preferences or {})
    return {
        "id": row.id,
        "user_id": row.user_id,
        "name": row.name,
        "is_active": row.is_active,
        "resume_id": row.resume_id,
        "professional_profile": prof,
        "job_preferences": job_p,
        "search_preferences": srch_p,
        "matching_weights": dict(row.matching_weights or {}),
        "search_frequency": row.search_frequency,
        "recurring_paused": row.recurring_paused,
        "last_run_at": row.last_run_at.isoformat() if row.last_run_at else None,
        "next_run_at": row.next_run_at.isoformat() if row.next_run_at else None,
        "created_at": row.created_at.isoformat(),
        "updated_at": row.updated_at.isoformat(),
        # Flattened convenience views for pipeline & UI
        "current_title": prof.get("current_title"),
        "target_roles": list(prof.get("target_roles") or []),
        "skills": list(prof.get("skills") or []),
        "experience_years": prof.get("experience_years"),
        "seniority_level": prof.get("seniority_level"),
        "preferred_locations": list(job_p.get("preferred_locations") or []),
        "work_modes": list(job_p.get("work_modes") or []),
        "employment_types": list(job_p.get("employment_types") or []),
        "min_salary": job_p.get("min_salary"),
        "salary_currency": job_p.get("salary_currency"),
        "excluded_keywords": list(job_p.get("excluded_keywords") or []),
        "excluded_companies": list(job_p.get("excluded_companies") or []),
        "posted_within_days": srch_p.get("posted_within_days"),
        "enabled_sources": list(
            srch_p.get("enabled_sources")
            or ["remotive", "arbeitnow", "greenhouse", "lever", "ashby"]
        ),
        "feed_urls": list(srch_p.get("feed_urls") or []),
        "user_urls": list(srch_p.get("user_urls") or []),
        "max_results_per_source": int(srch_p.get("max_results_per_source") or 40),
        "country_code": str(srch_p.get("country_code") or "in"),
    }


def _pack_profile_fields(
    data: dict[str, Any],
    *,
    existing_prof: dict[str, Any] | None = None,
    existing_job: dict[str, Any] | None = None,
    existing_search: dict[str, Any] | None = None,
) -> tuple[dict[str, Any], dict[str, Any], dict[str, Any]]:
    prof = dict(existing_prof or {})
    if isinstance(data.get("professional_profile"), dict):
        prof.update(data["professional_profile"])
    for key in ("current_title", "target_roles", "skills", "experience_years", "seniority_level"):
        if key in data and data[key] is not None:
            prof[key] = data[key]

    job_p = dict(existing_job or {})
    if isinstance(data.get("job_preferences"), dict):
        job_p.update(data["job_preferences"])
    for key in (
        "preferred_locations",
        "work_modes",
        "employment_types",
        "min_salary",
        "salary_currency",
        "excluded_keywords",
        "excluded_companies",
    ):
        if key in data and data[key] is not None:
            job_p[key] = data[key]

    srch_p = dict(existing_search or {})
    if isinstance(data.get("search_preferences"), dict):
        srch_p.update(data["search_preferences"])
    for key in (
        "posted_within_days",
        "enabled_sources",
        "feed_urls",
        "user_urls",
        "max_results_per_source",
        "country_code",
    ):
        if key in data and data[key] is not None:
            srch_p[key] = data[key]

    return prof, job_p, srch_p


def _strategy_to_dict(row: DiscKeywordStrategyRow) -> dict[str, Any]:
    return {
        "id": row.id,
        "profile_id": row.profile_id,
        "primary_titles": list(row.primary_titles or []),
        "alternative_titles": list(row.alternative_titles or []),
        "required_skills": list(row.required_skills or []),
        "preferred_skills": list(row.preferred_skills or []),
        "keyword_combinations": list(row.keyword_combinations or []),
        "boolean_queries": list(row.boolean_queries or []),
        "excluded_keywords": list(row.excluded_keywords or []),
        "location_queries": list(row.location_queries or []),
        "reasoning": row.reasoning,
        "source_mode": row.source_mode,
        "model_version": row.model_version,
        "approved": row.approved,
        "created_at": row.created_at.isoformat(),
        "updated_at": row.updated_at.isoformat(),
    }


def _company_to_dict(row: DiscCompanyWatchlistRow) -> dict[str, Any]:
    return {
        "id": row.id,
        "company_name": row.company_name,
        "normalized_name": row.normalized_name,
        "company_domain": row.company_domain,
        "website_url": row.website_url,
        "careers_url": row.careers_url,
        "ats_type": row.ats_type,
        "board_token": row.board_token,
        "last_discovered_at": (
            row.last_discovered_at.isoformat() if row.last_discovered_at else None
        ),
        "last_status": row.last_status,
        "created_at": row.created_at.isoformat(),
        "updated_at": row.updated_at.isoformat(),
    }


def _discovered_job_to_dict(row: DiscDiscoveredJobRow) -> dict[str, Any]:
    return {
        "id": row.id,
        "source": row.source,
        "source_job_id": row.source_job_id,
        "source_capability": row.source_capability,
        "job_title": row.job_title,
        "normalized_title": row.normalized_title,
        "company_name": row.company_name,
        "normalized_company": row.normalized_company,
        "company_domain": row.company_domain,
        "company_logo_url": row.company_logo_url,
        "location": row.location,
        "work_mode": row.work_mode,
        "employment_type": row.employment_type,
        "experience_required": row.experience_required,
        "experience_min_years": row.experience_min_years,
        "experience_max_years": row.experience_max_years,
        "salary_range": row.salary_range,
        "salary_min": row.salary_min,
        "salary_max": row.salary_max,
        "salary_currency": row.salary_currency,
        "job_category": row.job_category,
        "job_description": row.job_description,
        "ai_summary": row.ai_summary,
        "required_skills": list(row.required_skills or []),
        "preferred_skills": list(row.preferred_skills or []),
        "job_url": row.job_url,
        "canonical_url": row.canonical_url,
        "requisition_id": row.requisition_id,
        "posted_at": row.posted_at.isoformat() if row.posted_at else None,
        "first_seen_at": row.first_seen_at.isoformat(),
        "last_verified_at": row.last_verified_at.isoformat(),
        "availability_status": row.availability_status,
        "content_hash": row.content_hash,
        "dedupe_key": row.dedupe_key,
        "data_origin": row.data_origin,
        "provenance": dict(row.provenance or {}),
    }


def _task_to_dict(
    row: DiscSearchTaskRow, source_runs: list[DiscSearchSourceRunRow] | None = None
) -> dict[str, Any]:
    return {
        "id": row.id,
        "user_id": row.user_id,
        "search_profile_id": row.search_profile_id,
        "resume_id": row.resume_id,
        "resume_version_id": row.resume_version_id,
        "trigger_kind": row.trigger_kind,
        "priority": row.priority,
        "search_status": row.search_status,
        "current_stage": row.current_stage,
        "progress_percentage": row.progress_percentage,
        "total_sources": row.total_sources,
        "completed_sources": row.completed_sources,
        "failed_sources": row.failed_sources,
        "total_jobs_discovered": row.total_jobs_discovered,
        "jobs_deduplicated": row.jobs_deduplicated,
        "jobs_processed": row.jobs_processed,
        "jobs_failed": row.jobs_failed,
        "jobs_filtered": row.jobs_filtered,
        "jobs_matched": row.jobs_matched,
        "jobs_already_applied": row.jobs_already_applied,
        "cancel_requested": row.cancel_requested,
        "started_at": row.started_at.isoformat() if row.started_at else None,
        "completed_at": row.completed_at.isoformat() if row.completed_at else None,
        "created_at": row.created_at.isoformat(),
        "updated_at": row.updated_at.isoformat(),
        "keywords_snapshot": dict(row.keywords_snapshot or {}),
        "sources_snapshot": list(row.sources_snapshot or []),
        "profile_snapshot": dict(row.profile_snapshot or {}),
        "error_summary": row.error_summary,
        "source_runs": [_source_run_to_dict(sr) for sr in (source_runs or [])],
    }


def _source_run_to_dict(row: DiscSearchSourceRunRow) -> dict[str, Any]:
    return {
        "id": row.id,
        "search_id": row.search_id,
        "source_id": row.source_id,
        "capability": row.capability,
        "status": row.status,
        "attempts": row.attempts,
        "jobs_found": row.jobs_found,
        "from_cache": row.from_cache,
        "duration_ms": row.duration_ms,
        "error_message": row.error_message,
        "started_at": row.started_at.isoformat() if row.started_at else None,
        "completed_at": row.completed_at.isoformat() if row.completed_at else None,
    }


def _result_with_job_to_dict(
    result: DiscSearchResultRow, job: DiscDiscoveredJobRow
) -> dict[str, Any]:
    return {
        "result_id": result.id,
        "search_id": result.search_id,
        "discovered_job_id": result.discovered_job_id,
        "filter_status": result.filter_status,
        "filter_reasons": list(result.filter_reasons or []),
        "match_status": result.match_status,
        "job_match_score": result.job_match_score,
        "match_band": result.match_band,
        "ats_compatibility_score": result.ats_compatibility_score,
        "required_keyword_coverage": result.required_keyword_coverage,
        "preferred_keyword_coverage": result.preferred_keyword_coverage,
        "matching_skills": list(result.matching_skills or []),
        "missing_skills": list(result.missing_skills or []),
        "match_summary": dict(result.match_summary or {}),
        "ats_summary": dict(result.ats_summary or {}),
        "application_status": result.application_status,
        "matched_application_id": result.matched_application_id,
        "matched_application_stage": result.matched_application_stage,
        "matched_applied_at": (
            result.matched_applied_at.isoformat() if result.matched_applied_at else None
        ),
        "application_match_reason": result.application_match_reason,
        "is_saved": result.is_saved,
        "is_dismissed": result.is_dismissed,
        "analysis_origin": result.analysis_origin,
        "created_at": result.created_at.isoformat(),
        "updated_at": result.updated_at.isoformat(),
        "job": _discovered_job_to_dict(job),
    }


class SqlDiscoveryRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    # --- Legacy Saved Searches / Listings / Watchlist ---

    async def list_saved_searches(self, user_id: str) -> list[SavedSearchRecord]:
        rows = await self._session.scalars(
            select(DiscSavedSearchRow)
            .where(
                DiscSavedSearchRow.user_id == user_id,
                DiscSavedSearchRow.deleted_at.is_(None),
            )
            .order_by(DiscSavedSearchRow.created_at.desc())
        )
        return [_saved_record(row) for row in rows]

    async def create_saved_search(
        self, user_id: str, *, name: str, source: str, query: str
    ) -> SavedSearchRecord:
        row = DiscSavedSearchRow(user_id=user_id, name=name, source=source, query=query)
        self._session.add(row)
        await self._session.flush()
        return _saved_record(row)

    async def get_saved_search(
        self, user_id: str, saved_search_id: str
    ) -> SavedSearchRecord | None:
        row = await self._session.scalar(
            select(DiscSavedSearchRow).where(
                DiscSavedSearchRow.user_id == user_id,
                DiscSavedSearchRow.id == saved_search_id,
                DiscSavedSearchRow.deleted_at.is_(None),
            )
        )
        return _saved_record(row) if row is not None else None

    async def upsert_listings(
        self, user_id: str, listings: tuple[SourceListing, ...]
    ) -> list[ListingRecord]:
        out: list[ListingRecord] = []
        for item in listings:
            dedupe = listing_dedupe_hash(
                source=item.source,
                external_id=item.external_id,
                title=item.title,
                company=item.company,
            )
            existing = await self._session.scalar(
                select(DiscListingRow).where(
                    DiscListingRow.user_id == user_id,
                    DiscListingRow.dedupe_hash == dedupe,
                    DiscListingRow.deleted_at.is_(None),
                )
            )
            if existing is None:
                existing = DiscListingRow(
                    user_id=user_id,
                    source=item.source,
                    external_id=item.external_id,
                    title=item.title,
                    company=item.company,
                    location=item.location,
                    url=item.url,
                    dedupe_hash=dedupe,
                    posted_at=item.posted_at,
                )
                self._session.add(existing)
                await self._session.flush()
            out.append(await _listing_record(self._session, existing))
        return out

    async def list_listings(self, user_id: str, *, limit: int = 50) -> list[ListingRecord]:
        rows = await self._session.scalars(
            select(DiscListingRow)
            .where(DiscListingRow.user_id == user_id, DiscListingRow.deleted_at.is_(None))
            .order_by(DiscListingRow.created_at.desc())
            .limit(limit)
        )
        return [await _listing_record(self._session, row) for row in rows]

    async def list_watchlist(self, user_id: str) -> list[ListingRecord]:
        rows = await self._session.scalars(
            select(DiscListingRow)
            .join(DiscWatchlistRow, DiscWatchlistRow.listing_id == DiscListingRow.id)
            .where(
                DiscWatchlistRow.user_id == user_id,
                DiscListingRow.deleted_at.is_(None),
            )
            .order_by(DiscWatchlistRow.created_at.desc())
        )
        return [await _listing_record(self._session, row, watchlisted=True) for row in rows]

    async def add_watchlist(self, user_id: str, listing_id: str) -> ListingRecord:
        listing = await self._session.scalar(
            select(DiscListingRow).where(
                DiscListingRow.user_id == user_id,
                DiscListingRow.id == listing_id,
                DiscListingRow.deleted_at.is_(None),
            )
        )
        if listing is None:
            raise NotFound("listing")
        exists = await self._session.scalar(
            select(DiscWatchlistRow.id).where(
                DiscWatchlistRow.user_id == user_id,
                DiscWatchlistRow.listing_id == listing_id,
            )
        )
        if exists is None:
            self._session.add(
                DiscWatchlistRow(user_id=user_id, listing_id=listing_id, created_at=utcnow())
            )
            await self._session.flush()
        return await _listing_record(self._session, listing, watchlisted=True)

    async def listing_counts(self, user_id: str) -> dict[str, Any]:
        listings = await self._session.scalar(
            select(func.count())
            .select_from(DiscListingRow)
            .where(DiscListingRow.user_id == user_id, DiscListingRow.deleted_at.is_(None))
        )
        watchlist = await self._session.scalar(
            select(func.count())
            .select_from(DiscWatchlistRow)
            .where(DiscWatchlistRow.user_id == user_id)
        )
        saved = await self._session.scalar(
            select(func.count())
            .select_from(DiscSavedSearchRow)
            .where(DiscSavedSearchRow.user_id == user_id, DiscSavedSearchRow.deleted_at.is_(None))
        )
        return {
            "listings": int(listings or 0),
            "watchlist": int(watchlist or 0),
            "saved_searches": int(saved or 0),
        }

    # --- Search Profiles ---

    async def list_profiles(self, user_id: str) -> list[dict[str, Any]]:
        rows = await self._session.scalars(
            select(DiscSearchProfileRow)
            .where(
                DiscSearchProfileRow.user_id == user_id,
                DiscSearchProfileRow.deleted_at.is_(None),
            )
            .order_by(DiscSearchProfileRow.updated_at.desc())
        )
        return [_profile_to_dict(r) for r in rows]

    async def get_profile(self, user_id: str, profile_id: str) -> dict[str, Any] | None:
        row = await self._session.scalar(
            select(DiscSearchProfileRow).where(
                DiscSearchProfileRow.user_id == user_id,
                DiscSearchProfileRow.id == profile_id,
                DiscSearchProfileRow.deleted_at.is_(None),
            )
        )
        return _profile_to_dict(row) if row is not None else None

    async def create_profile(self, user_id: str, data: dict[str, Any]) -> dict[str, Any]:
        prof, job_p, srch_p = _pack_profile_fields(data)
        freq = str(data.get("search_frequency") or "manual").lower()
        paused = bool(data.get("recurring_paused", False))
        next_run = None if paused else _compute_next_run(freq, utcnow())
        row = DiscSearchProfileRow(
            user_id=user_id,
            name=str(data.get("name") or "Job Search Profile")[:140],
            is_active=bool(data.get("is_active", True)),
            resume_id=data.get("resume_id"),
            professional_profile=prof,
            job_preferences=job_p,
            search_preferences=srch_p,
            matching_weights=dict(data.get("matching_weights") or {}),
            search_frequency=freq,
            recurring_paused=paused,
            next_run_at=next_run,
        )
        self._session.add(row)
        await self._session.flush()
        return _profile_to_dict(row)

    async def update_profile(
        self, user_id: str, profile_id: str, patch: dict[str, Any]
    ) -> dict[str, Any] | None:
        row = await self._session.scalar(
            select(DiscSearchProfileRow).where(
                DiscSearchProfileRow.user_id == user_id,
                DiscSearchProfileRow.id == profile_id,
                DiscSearchProfileRow.deleted_at.is_(None),
            )
        )
        if row is None:
            return None
        if "name" in patch and patch["name"] is not None:
            row.name = str(patch["name"])[:140]
        if "is_active" in patch and patch["is_active"] is not None:
            row.is_active = bool(patch["is_active"])
        if "resume_id" in patch:
            row.resume_id = patch["resume_id"]
        if "matching_weights" in patch and isinstance(patch["matching_weights"], dict):
            row.matching_weights = dict(patch["matching_weights"])

        prof, job_p, srch_p = _pack_profile_fields(
            patch,
            existing_prof=row.professional_profile,
            existing_job=row.job_preferences,
            existing_search=row.search_preferences,
        )
        row.professional_profile = prof
        row.job_preferences = job_p
        row.search_preferences = srch_p

        if "search_frequency" in patch and patch["search_frequency"] is not None:
            row.search_frequency = str(patch["search_frequency"]).lower()
            row.next_run_at = (
                None if row.recurring_paused else _compute_next_run(row.search_frequency, utcnow())
            )
        if "recurring_paused" in patch and patch["recurring_paused"] is not None:
            row.recurring_paused = bool(patch["recurring_paused"])
            row.next_run_at = (
                None if row.recurring_paused else _compute_next_run(row.search_frequency, utcnow())
            )
        await self._session.flush()
        return _profile_to_dict(row)

    async def delete_profile(self, user_id: str, profile_id: str) -> bool:
        row = await self._session.scalar(
            select(DiscSearchProfileRow).where(
                DiscSearchProfileRow.user_id == user_id,
                DiscSearchProfileRow.id == profile_id,
                DiscSearchProfileRow.deleted_at.is_(None),
            )
        )
        if row is None:
            return False
        soft_delete(row)
        await self._session.flush()
        return True

    async def list_due_recurring_profiles(self, now: datetime) -> list[dict[str, Any]]:
        rows = await self._session.scalars(
            select(DiscSearchProfileRow).where(
                DiscSearchProfileRow.deleted_at.is_(None),
                DiscSearchProfileRow.is_active.is_(True),
                DiscSearchProfileRow.recurring_paused.is_(False),
                DiscSearchProfileRow.search_frequency != "manual",
                DiscSearchProfileRow.next_run_at.is_not(None),
                DiscSearchProfileRow.next_run_at <= now,
            )
        )
        return [_profile_to_dict(r) for r in rows]

    async def mark_profile_run(
        self,
        user_id: str,
        profile_id: str,
        *,
        last_run_at: datetime,
        next_run_at: datetime | None,
    ) -> None:
        row = await self._session.scalar(
            select(DiscSearchProfileRow).where(
                DiscSearchProfileRow.user_id == user_id,
                DiscSearchProfileRow.id == profile_id,
            )
        )
        if row is not None:
            row.last_run_at = last_run_at
            row.next_run_at = next_run_at
            await self._session.flush()

    # --- Keyword Strategies ---

    async def list_strategies(
        self, user_id: str, *, profile_id: str | None = None
    ) -> list[dict[str, Any]]:
        stmt = select(DiscKeywordStrategyRow).where(DiscKeywordStrategyRow.user_id == user_id)
        if profile_id is not None:
            stmt = stmt.where(DiscKeywordStrategyRow.profile_id == profile_id)
        stmt = stmt.order_by(DiscKeywordStrategyRow.created_at.desc())
        rows = await self._session.scalars(stmt)
        return [_strategy_to_dict(r) for r in rows]

    async def get_strategy(self, user_id: str, strategy_id: str) -> dict[str, Any] | None:
        row = await self._session.scalar(
            select(DiscKeywordStrategyRow).where(
                DiscKeywordStrategyRow.user_id == user_id,
                DiscKeywordStrategyRow.id == strategy_id,
            )
        )
        return _strategy_to_dict(row) if row is not None else None

    async def create_strategy(self, user_id: str, data: dict[str, Any]) -> dict[str, Any]:
        profile_id = data.get("profile_id")
        if not profile_id:
            existing_prof = await self._session.scalar(
                select(DiscSearchProfileRow)
                .where(
                    DiscSearchProfileRow.user_id == user_id,
                    DiscSearchProfileRow.deleted_at.is_(None),
                )
                .order_by(DiscSearchProfileRow.updated_at.desc())
                .limit(1)
            )
            if existing_prof is None:
                created_prof = await self.create_profile(
                    user_id,
                    {
                        "name": "Default Search Profile",
                        "target_roles": list(data.get("primary_titles") or []),
                        "skills": list(data.get("required_skills") or []),
                    },
                )
                profile_id = created_prof["id"]
            else:
                profile_id = existing_prof.id

        row = DiscKeywordStrategyRow(
            user_id=user_id,
            profile_id=str(profile_id),
            primary_titles=list(data.get("primary_titles") or []),
            alternative_titles=list(data.get("alternative_titles") or []),
            required_skills=list(data.get("required_skills") or []),
            preferred_skills=list(data.get("preferred_skills") or []),
            keyword_combinations=list(data.get("keyword_combinations") or []),
            boolean_queries=list(data.get("boolean_queries") or []),
            excluded_keywords=list(data.get("excluded_keywords") or []),
            location_queries=list(data.get("location_queries") or []),
            reasoning=data.get("reasoning"),
            source_mode=str(data.get("source_mode") or "deterministic"),
            model_version=data.get("model_version"),
            approved=bool(data.get("approved", False)),
        )
        self._session.add(row)
        await self._session.flush()
        return _strategy_to_dict(row)

    async def update_strategy(
        self, user_id: str, strategy_id: str, patch: dict[str, Any]
    ) -> dict[str, Any] | None:
        row = await self._session.scalar(
            select(DiscKeywordStrategyRow).where(
                DiscKeywordStrategyRow.user_id == user_id,
                DiscKeywordStrategyRow.id == strategy_id,
            )
        )
        if row is None:
            return None
        for key in (
            "primary_titles",
            "alternative_titles",
            "required_skills",
            "preferred_skills",
            "keyword_combinations",
            "boolean_queries",
            "excluded_keywords",
            "location_queries",
        ):
            if key in patch and patch[key] is not None:
                setattr(row, key, list(patch[key]))
        if "reasoning" in patch and patch["reasoning"] is not None:
            row.reasoning = str(patch["reasoning"])
        if "approved" in patch and patch["approved"] is not None:
            row.approved = bool(patch["approved"])
        await self._session.flush()
        return _strategy_to_dict(row)

    # --- Company Watchlist ---

    async def list_company_watchlist(self, user_id: str) -> list[dict[str, Any]]:
        rows = await self._session.scalars(
            select(DiscCompanyWatchlistRow)
            .where(
                DiscCompanyWatchlistRow.user_id == user_id,
                DiscCompanyWatchlistRow.deleted_at.is_(None),
            )
            .order_by(DiscCompanyWatchlistRow.company_name.asc())
        )
        return [_company_to_dict(r) for r in rows]

    async def upsert_company_watchlist(self, user_id: str, data: dict[str, Any]) -> dict[str, Any]:
        name = str(data.get("company_name") or "").strip()[:160]
        norm = normalize_company_key(name) or name.lower()
        existing = await self._session.scalar(
            select(DiscCompanyWatchlistRow).where(
                DiscCompanyWatchlistRow.user_id == user_id,
                DiscCompanyWatchlistRow.normalized_name == norm,
            )
        )
        now = utcnow()
        if existing is None:
            existing = DiscCompanyWatchlistRow(
                user_id=user_id,
                company_name=name or "Company",
                normalized_name=norm,
                company_domain=data.get("company_domain"),
                website_url=data.get("website_url"),
                careers_url=data.get("careers_url"),
                ats_type=data.get("ats_type"),
                board_token=data.get("board_token"),
                last_discovered_at=now if data.get("ats_type") or data.get("careers_url") else None,
                last_status=str(data.get("last_status") or "active"),
            )
            self._session.add(existing)
        else:
            existing.deleted_at = None
            if name:
                existing.company_name = name
            for fld in ("company_domain", "website_url", "careers_url", "ats_type", "board_token"):
                if data.get(fld) is not None:
                    setattr(existing, fld, data[fld])
            if data.get("last_status") is not None:
                existing.last_status = str(data["last_status"])
            existing.last_discovered_at = now
        await self._session.flush()
        return _company_to_dict(existing)

    async def delete_company_watchlist(self, user_id: str, company_id: str) -> bool:
        row = await self._session.scalar(
            select(DiscCompanyWatchlistRow).where(
                DiscCompanyWatchlistRow.user_id == user_id,
                DiscCompanyWatchlistRow.id == company_id,
                DiscCompanyWatchlistRow.deleted_at.is_(None),
            )
        )
        if row is None:
            return False
        soft_delete(row)
        await self._session.flush()
        return True

    # --- Discovered Jobs ---

    async def list_discovered_jobs(self, user_id: str, *, limit: int = 200) -> list[dict[str, Any]]:
        rows = await self._session.scalars(
            select(DiscDiscoveredJobRow)
            .where(
                DiscDiscoveredJobRow.user_id == user_id,
                DiscDiscoveredJobRow.deleted_at.is_(None),
            )
            .order_by(DiscDiscoveredJobRow.first_seen_at.desc())
            .limit(limit)
        )
        return [_discovered_job_to_dict(r) for r in rows]

    async def get_discovered_job(self, user_id: str, job_id: str) -> dict[str, Any] | None:
        row = await self._session.scalar(
            select(DiscDiscoveredJobRow).where(
                DiscDiscoveredJobRow.user_id == user_id,
                DiscDiscoveredJobRow.id == job_id,
                DiscDiscoveredJobRow.deleted_at.is_(None),
            )
        )
        return _discovered_job_to_dict(row) if row is not None else None

    async def find_existing_discovered_job(
        self,
        user_id: str,
        *,
        source: str,
        source_job_id: str,
        canonical_url: str,
        content_hash: str,
    ) -> dict[str, Any] | None:
        conditions = [
            (DiscDiscoveredJobRow.source == source)
            & (DiscDiscoveredJobRow.source_job_id == source_job_id),
            DiscDiscoveredJobRow.content_hash == content_hash,
        ]
        if canonical_url:
            conditions.append(DiscDiscoveredJobRow.canonical_url == canonical_url)
        row = await self._session.scalar(
            select(DiscDiscoveredJobRow).where(
                DiscDiscoveredJobRow.user_id == user_id,
                DiscDiscoveredJobRow.deleted_at.is_(None),
                or_(*conditions),
            )
        )
        return _discovered_job_to_dict(row) if row is not None else None

    async def upsert_discovered_job(
        self, user_id: str, data: dict[str, Any]
    ) -> tuple[dict[str, Any], bool]:
        now = utcnow()
        source = str(data.get("source") or "unknown")[:40]
        source_job_id = str(data.get("source_job_id") or "")[:160]
        canonical_url = str(data.get("canonical_url") or "")[:1000]
        content_hash = str(data.get("content_hash") or "")[:64]
        dedupe_basis = canonical_url or f"{source}:{source_job_id}"
        dedupe_key = hashlib.sha256(dedupe_basis.encode("utf-8")).hexdigest()

        existing = await self._session.scalar(
            select(DiscDiscoveredJobRow).where(
                DiscDiscoveredJobRow.user_id == user_id,
                DiscDiscoveredJobRow.deleted_at.is_(None),
                or_(
                    DiscDiscoveredJobRow.dedupe_key == dedupe_key,
                    (DiscDiscoveredJobRow.source == source)
                    & (DiscDiscoveredJobRow.source_job_id == source_job_id),
                ),
            )
        )
        if existing is not None:
            existing.last_verified_at = now
            new_desc = data.get("job_description")
            if new_desc and len(str(new_desc)) > len(existing.job_description or ""):
                existing.job_description = str(new_desc)
            for fld in (
                "location",
                "work_mode",
                "employment_type",
                "experience_required",
                "experience_min_years",
                "experience_max_years",
                "salary_range",
                "salary_min",
                "salary_max",
                "salary_currency",
                "company_logo_url",
                "ai_summary",
            ):
                if getattr(existing, fld) is None and data.get(fld) is not None:
                    setattr(existing, fld, data[fld])
            if data.get("required_skills"):
                merged_skills = list(
                    dict.fromkeys(
                        list(existing.required_skills or []) + list(data["required_skills"])
                    )
                )
                existing.required_skills = merged_skills[:30]
            await self._session.flush()
            return _discovered_job_to_dict(existing), False

        company_name = str(data.get("company_name") or "Unknown Company")[:160]
        row = DiscDiscoveredJobRow(
            user_id=user_id,
            source=source,
            source_job_id=source_job_id or dedupe_key[:24],
            source_capability=str(data.get("source_capability") or "official_api")[:32],
            job_title=str(data.get("job_title") or "Untitled Role")[:240],
            normalized_title=str(data.get("normalized_title") or "")[:240],
            company_name=company_name,
            normalized_company=normalize_company_key(company_name)[:160],
            company_domain=(
                str(data["company_domain"])[:255] if data.get("company_domain") else None
            ),
            company_logo_url=(
                str(data["company_logo_url"])[:500] if data.get("company_logo_url") else None
            ),
            location=str(data["location"])[:200] if data.get("location") else None,
            work_mode=str(data["work_mode"])[:32] if data.get("work_mode") else None,
            employment_type=(
                str(data["employment_type"])[:48] if data.get("employment_type") else None
            ),
            experience_required=(
                str(data["experience_required"])[:120] if data.get("experience_required") else None
            ),
            experience_min_years=data.get("experience_min_years"),
            experience_max_years=data.get("experience_max_years"),
            salary_range=str(data["salary_range"])[:160] if data.get("salary_range") else None,
            salary_min=data.get("salary_min"),
            salary_max=data.get("salary_max"),
            salary_currency=(
                str(data["salary_currency"])[:12] if data.get("salary_currency") else None
            ),
            job_category=str(data["job_category"])[:80] if data.get("job_category") else None,
            job_description=data.get("job_description"),
            ai_summary=data.get("ai_summary"),
            required_skills=list(data.get("required_skills") or []),
            preferred_skills=list(data.get("preferred_skills") or []),
            job_url=str(data["job_url"])[:1000] if data.get("job_url") else None,
            canonical_url=canonical_url or None,
            requisition_id=(
                str(data["requisition_id"])[:120] if data.get("requisition_id") else None
            ),
            posted_at=data.get("posted_at"),
            first_seen_at=now,
            last_verified_at=now,
            availability_status=str(data.get("availability_status") or "active")[:24],
            content_hash=content_hash or dedupe_key,
            dedupe_key=dedupe_key,
            data_origin=str(data.get("data_origin") or "live")[:24],
            provenance=dict(data.get("provenance") or {}),
        )
        self._session.add(row)
        await self._session.flush()
        return _discovered_job_to_dict(row), True

    async def update_discovered_job(
        self, user_id: str, job_id: str, patch: dict[str, Any]
    ) -> dict[str, Any] | None:
        row = await self._session.scalar(
            select(DiscDiscoveredJobRow).where(
                DiscDiscoveredJobRow.user_id == user_id,
                DiscDiscoveredJobRow.id == job_id,
                DiscDiscoveredJobRow.deleted_at.is_(None),
            )
        )
        if row is None:
            return None
        for fld in (
            "ai_summary",
            "availability_status",
            "last_verified_at",
            "job_description",
            "required_skills",
            "preferred_skills",
        ):
            if fld in patch and patch[fld] is not None:
                setattr(row, fld, patch[fld])
        await self._session.flush()
        return _discovered_job_to_dict(row)

    # --- Search Tasks & Source Runs ---

    async def create_search_task(self, user_id: str, data: dict[str, Any]) -> dict[str, Any]:
        row = DiscSearchTaskRow(
            user_id=user_id,
            search_profile_id=data.get("search_profile_id"),
            resume_id=data.get("resume_id"),
            resume_version_id=data.get("resume_version_id"),
            trigger_kind=str(data.get("trigger_kind") or "manual")[:24],
            priority=str(data.get("priority") or "high")[:16],
            search_status=str(data.get("search_status") or "QUEUED")[:32],
            current_stage=str(data.get("current_stage") or "QUEUED")[:40],
            progress_percentage=int(data.get("progress_percentage") or 0),
            total_sources=int(data.get("total_sources") or 0),
            keywords_snapshot=dict(data.get("keywords_snapshot") or {}),
            sources_snapshot=list(data.get("sources_snapshot") or []),
            profile_snapshot=dict(data.get("profile_snapshot") or {}),
        )
        self._session.add(row)
        await self._session.flush()
        return _task_to_dict(row, [])

    async def get_search_task(self, user_id: str, search_id: str) -> dict[str, Any] | None:
        row = await self._session.scalar(
            select(DiscSearchTaskRow).where(
                DiscSearchTaskRow.user_id == user_id,
                DiscSearchTaskRow.id == search_id,
            )
        )
        if row is None:
            return None
        runs = list(
            await self._session.scalars(
                select(DiscSearchSourceRunRow)
                .where(DiscSearchSourceRunRow.search_id == search_id)
                .order_by(DiscSearchSourceRunRow.source_id.asc())
            )
        )
        return _task_to_dict(row, runs)

    async def get_search_task_unscoped(self, search_id: str) -> dict[str, Any] | None:
        row = await self._session.scalar(
            select(DiscSearchTaskRow).where(DiscSearchTaskRow.id == search_id)
        )
        if row is None:
            return None
        runs = list(
            await self._session.scalars(
                select(DiscSearchSourceRunRow)
                .where(DiscSearchSourceRunRow.search_id == search_id)
                .order_by(DiscSearchSourceRunRow.source_id.asc())
            )
        )
        return _task_to_dict(row, runs)

    async def list_search_tasks(self, user_id: str, *, limit: int = 50) -> list[dict[str, Any]]:
        rows = list(
            await self._session.scalars(
                select(DiscSearchTaskRow)
                .where(DiscSearchTaskRow.user_id == user_id)
                .order_by(DiscSearchTaskRow.created_at.desc())
                .limit(limit)
            )
        )
        out: list[dict[str, Any]] = []
        for row in rows:
            runs = list(
                await self._session.scalars(
                    select(DiscSearchSourceRunRow)
                    .where(DiscSearchSourceRunRow.search_id == row.id)
                    .order_by(DiscSearchSourceRunRow.source_id.asc())
                )
            )
            out.append(_task_to_dict(row, runs))
        return out

    async def update_search_task(
        self, search_id: str, patch: dict[str, Any]
    ) -> dict[str, Any] | None:
        row = await self._session.scalar(
            select(DiscSearchTaskRow).where(DiscSearchTaskRow.id == search_id)
        )
        if row is None:
            return None
        for fld in (
            "search_status",
            "current_stage",
            "progress_percentage",
            "total_sources",
            "completed_sources",
            "failed_sources",
            "total_jobs_discovered",
            "jobs_deduplicated",
            "jobs_processed",
            "jobs_failed",
            "jobs_filtered",
            "jobs_matched",
            "jobs_already_applied",
            "cancel_requested",
            "started_at",
            "completed_at",
            "error_summary",
            "resume_id",
            "resume_version_id",
        ):
            if fld in patch:
                setattr(row, fld, patch[fld])
        await self._session.flush()
        runs = list(
            await self._session.scalars(
                select(DiscSearchSourceRunRow).where(DiscSearchSourceRunRow.search_id == search_id)
            )
        )
        return _task_to_dict(row, runs)

    async def delete_search_task(self, user_id: str, search_id: str) -> bool:
        row = await self._session.scalar(
            select(DiscSearchTaskRow).where(
                DiscSearchTaskRow.user_id == user_id,
                DiscSearchTaskRow.id == search_id,
            )
        )
        if row is None:
            return False
        await self._session.delete(row)
        await self._session.flush()
        return True

    async def list_interrupted_search_tasks(self) -> list[dict[str, Any]]:
        rows = await self._session.scalars(
            select(DiscSearchTaskRow).where(
                DiscSearchTaskRow.search_status.in_(_ACTIVE_TASK_STATUSES),
                DiscSearchTaskRow.cancel_requested.is_(False),
            )
        )
        return [_task_to_dict(r, []) for r in rows]

    async def upsert_source_run(
        self, user_id: str, search_id: str, source: str, data: dict[str, Any]
    ) -> dict[str, Any]:
        row = await self._session.scalar(
            select(DiscSearchSourceRunRow).where(
                DiscSearchSourceRunRow.search_id == search_id,
                DiscSearchSourceRunRow.source_id == source,
            )
        )
        if row is None:
            row = DiscSearchSourceRunRow(
                user_id=user_id,
                search_id=search_id,
                source_id=source[:40],
                capability=str(data.get("capability") or "official_api")[:32],
                status=str(data.get("status") or "pending")[:24],
                attempts=int(data.get("attempts") or 0),
                jobs_found=int(data.get("jobs_found") or 0),
                from_cache=bool(data.get("from_cache", False)),
                duration_ms=data.get("duration_ms"),
                error_message=data.get("error_message"),
                started_at=data.get("started_at"),
                completed_at=data.get("completed_at"),
            )
            self._session.add(row)
        else:
            for fld in (
                "capability",
                "status",
                "attempts",
                "jobs_found",
                "from_cache",
                "duration_ms",
                "error_message",
                "started_at",
                "completed_at",
            ):
                if fld in data:
                    setattr(row, fld, data[fld])
        await self._session.flush()
        return _source_run_to_dict(row)

    async def list_source_runs(self, user_id: str, search_id: str) -> list[dict[str, Any]]:
        rows = await self._session.scalars(
            select(DiscSearchSourceRunRow)
            .where(
                DiscSearchSourceRunRow.user_id == user_id,
                DiscSearchSourceRunRow.search_id == search_id,
            )
            .order_by(DiscSearchSourceRunRow.source_id.asc())
        )
        return [_source_run_to_dict(r) for r in rows]

    # --- Search Results ---

    async def upsert_search_result(
        self,
        user_id: str,
        search_id: str,
        discovered_job_id: str,
        data: dict[str, Any],
    ) -> dict[str, Any]:
        row = await self._session.scalar(
            select(DiscSearchResultRow).where(
                DiscSearchResultRow.search_id == search_id,
                DiscSearchResultRow.discovered_job_id == discovered_job_id,
            )
        )
        if row is None:
            row = DiscSearchResultRow(
                user_id=user_id,
                search_id=search_id,
                discovered_job_id=discovered_job_id,
                filter_status=str(data.get("filter_status") or "MEETS_CRITERIA")[:24],
                filter_reasons=list(data.get("filter_reasons") or []),
                match_status=str(data.get("match_status") or "pending")[:24],
                job_match_score=data.get("job_match_score"),
                match_band=data.get("match_band"),
                ats_compatibility_score=data.get("ats_compatibility_score"),
                required_keyword_coverage=data.get("required_keyword_coverage"),
                preferred_keyword_coverage=data.get("preferred_keyword_coverage"),
                matching_skills=list(data.get("matching_skills") or []),
                missing_skills=list(data.get("missing_skills") or []),
                match_summary=dict(data.get("match_summary") or {}),
                ats_summary=dict(data.get("ats_summary") or {}),
                application_status=str(data.get("application_status") or "NOT_APPLIED")[:32],
                matched_application_id=data.get("matched_application_id"),
                matched_application_stage=data.get("matched_application_stage"),
                matched_applied_at=data.get("matched_applied_at"),
                application_match_reason=(
                    str(data["application_match_reason"])[:120]
                    if data.get("application_match_reason")
                    else None
                ),
                is_saved=bool(data.get("is_saved", False)),
                is_dismissed=bool(data.get("is_dismissed", False)),
                analysis_origin=str(data.get("analysis_origin") or "estimated")[:24],
            )
            self._session.add(row)
        else:
            for fld in (
                "filter_status",
                "filter_reasons",
                "match_status",
                "job_match_score",
                "match_band",
                "ats_compatibility_score",
                "required_keyword_coverage",
                "preferred_keyword_coverage",
                "matching_skills",
                "missing_skills",
                "match_summary",
                "ats_summary",
                "application_status",
                "matched_application_id",
                "matched_application_stage",
                "matched_applied_at",
                "is_saved",
                "is_dismissed",
                "analysis_origin",
            ):
                if fld in data:
                    setattr(row, fld, data[fld])
            if "application_match_reason" in data:
                val = data["application_match_reason"]
                row.application_match_reason = str(val)[:120] if val else None

        await self._session.flush()
        job = await self._session.get(DiscDiscoveredJobRow, discovered_job_id)
        if job is None:
            raise NotFound("discovered_job")
        return _result_with_job_to_dict(row, job)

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
    ) -> tuple[list[dict[str, Any]], int]:
        stmt = (
            select(DiscSearchResultRow, DiscDiscoveredJobRow)
            .join(
                DiscDiscoveredJobRow,
                DiscDiscoveredJobRow.id == DiscSearchResultRow.discovered_job_id,
            )
            .where(
                DiscSearchResultRow.user_id == user_id,
                DiscDiscoveredJobRow.deleted_at.is_(None),
            )
        )
        if search_id is not None:
            stmt = stmt.where(DiscSearchResultRow.search_id == search_id)
        if filter_status:
            stmt = stmt.where(DiscSearchResultRow.filter_status == filter_status)
        if application_status:
            stmt = stmt.where(DiscSearchResultRow.application_status == application_status)
        if source:
            stmt = stmt.where(DiscDiscoveredJobRow.source == source)
        if work_mode:
            stmt = stmt.where(DiscDiscoveredJobRow.work_mode == work_mode)
        if min_match_score is not None:
            stmt = stmt.where(DiscSearchResultRow.job_match_score >= min_match_score)
        if saved_only:
            stmt = stmt.where(DiscSearchResultRow.is_saved.is_(True))
        if not include_dismissed:
            stmt = stmt.where(DiscSearchResultRow.is_dismissed.is_(False))
        if search_text and search_text.strip():
            like = f"%{search_text.strip()}%"
            stmt = stmt.where(
                or_(
                    DiscDiscoveredJobRow.job_title.ilike(like),
                    DiscDiscoveredJobRow.company_name.ilike(like),
                    DiscDiscoveredJobRow.location.ilike(like),
                )
            )

        count_stmt = select(func.count()).select_from(stmt.subquery())
        total = int(await self._session.scalar(count_stmt) or 0)

        order_clauses: list[Any]
        if sort_by == "ats_score":
            order_clauses = [
                desc(DiscSearchResultRow.ats_compatibility_score),
                desc(DiscSearchResultRow.job_match_score),
            ]
        elif sort_by == "posted_at":
            order_clauses = [
                desc(DiscDiscoveredJobRow.posted_at),
                desc(DiscSearchResultRow.created_at),
            ]
        elif sort_by == "company":
            order_clauses = [asc(DiscDiscoveredJobRow.company_name)]
        elif sort_by == "recent":
            order_clauses = [desc(DiscSearchResultRow.created_at)]
        else:
            order_clauses = [
                desc(DiscSearchResultRow.job_match_score),
                desc(DiscSearchResultRow.ats_compatibility_score),
                desc(DiscSearchResultRow.created_at),
            ]

        query_stmt = stmt.order_by(*order_clauses).offset(offset).limit(limit)
        rows = (await self._session.execute(query_stmt)).all()
        items = [_result_with_job_to_dict(res, job) for res, job in rows]
        return items, total

    async def get_result_for_job(
        self, user_id: str, discovered_job_id: str, *, search_id: str | None = None
    ) -> dict[str, Any] | None:
        stmt = (
            select(DiscSearchResultRow, DiscDiscoveredJobRow)
            .join(
                DiscDiscoveredJobRow,
                DiscDiscoveredJobRow.id == DiscSearchResultRow.discovered_job_id,
            )
            .where(
                DiscSearchResultRow.user_id == user_id,
                DiscSearchResultRow.discovered_job_id == discovered_job_id,
            )
        )
        if search_id is not None:
            stmt = stmt.where(DiscSearchResultRow.search_id == search_id)
        stmt = stmt.order_by(DiscSearchResultRow.updated_at.desc()).limit(1)
        pair = (await self._session.execute(stmt)).first()
        if pair is None:
            return None
        return _result_with_job_to_dict(pair[0], pair[1])

    async def update_results_for_job(
        self, user_id: str, discovered_job_id: str, patch: dict[str, Any]
    ) -> int:
        rows = list(
            await self._session.scalars(
                select(DiscSearchResultRow).where(
                    DiscSearchResultRow.user_id == user_id,
                    DiscSearchResultRow.discovered_job_id == discovered_job_id,
                )
            )
        )
        for row in rows:
            for fld in (
                "is_saved",
                "is_dismissed",
                "application_status",
                "matched_application_id",
                "matched_application_stage",
                "matched_applied_at",
                "job_match_score",
                "match_band",
                "ats_compatibility_score",
                "match_summary",
                "ats_summary",
                "match_status",
            ):
                if fld in patch:
                    setattr(row, fld, patch[fld])
            if "application_match_reason" in patch:
                val = patch["application_match_reason"]
                row.application_match_reason = str(val)[:120] if val else None
        await self._session.flush()
        return len(rows)

    async def list_recent_results_for_sync(
        self, user_id: str, *, limit: int = 500
    ) -> list[dict[str, Any]]:
        stmt = (
            select(DiscSearchResultRow, DiscDiscoveredJobRow)
            .join(
                DiscDiscoveredJobRow,
                DiscDiscoveredJobRow.id == DiscSearchResultRow.discovered_job_id,
            )
            .where(
                DiscSearchResultRow.user_id == user_id,
                DiscDiscoveredJobRow.deleted_at.is_(None),
            )
            .order_by(DiscSearchResultRow.updated_at.desc())
            .limit(limit)
        )
        rows = (await self._session.execute(stmt)).all()
        return [_result_with_job_to_dict(res, job) for res, job in rows]

    async def update_search_result_by_id(
        self, user_id: str, result_id: str, patch: dict[str, Any]
    ) -> dict[str, Any] | None:
        row = await self._session.scalar(
            select(DiscSearchResultRow).where(
                DiscSearchResultRow.user_id == user_id,
                DiscSearchResultRow.id == result_id,
            )
        )
        if row is None:
            return None
        for fld in (
            "application_status",
            "matched_application_id",
            "matched_application_stage",
            "matched_applied_at",
            "is_saved",
            "is_dismissed",
        ):
            if fld in patch:
                setattr(row, fld, patch[fld])
        if "application_match_reason" in patch:
            val = patch["application_match_reason"]
            row.application_match_reason = str(val)[:120] if val else None
        await self._session.flush()
        job = await self._session.get(DiscDiscoveredJobRow, row.discovered_job_id)
        return _result_with_job_to_dict(row, job) if job is not None else None

    async def discovery_kpis(self, user_id: str) -> dict[str, Any]:
        today_start = utcnow() - timedelta(hours=24)
        total_jobs = int(
            await self._session.scalar(
                select(func.count(func.distinct(DiscSearchResultRow.discovered_job_id))).where(
                    DiscSearchResultRow.user_id == user_id,
                    DiscSearchResultRow.is_dismissed.is_(False),
                )
            )
            or 0
        )
        relevant = int(
            await self._session.scalar(
                select(func.count(func.distinct(DiscSearchResultRow.discovered_job_id))).where(
                    DiscSearchResultRow.user_id == user_id,
                    DiscSearchResultRow.is_dismissed.is_(False),
                    DiscSearchResultRow.filter_status != "DOES_NOT_MEET",
                )
            )
            or 0
        )
        already_applied = int(
            await self._session.scalar(
                select(func.count(func.distinct(DiscSearchResultRow.discovered_job_id))).where(
                    DiscSearchResultRow.user_id == user_id,
                    DiscSearchResultRow.application_status.in_(
                        ("ALREADY_APPLIED", "APPLICATION_IN_PROGRESS", "PREVIOUSLY_REJECTED")
                    ),
                )
            )
            or 0
        )
        new_today = int(
            await self._session.scalar(
                select(func.count())
                .select_from(DiscDiscoveredJobRow)
                .where(
                    DiscDiscoveredJobRow.user_id == user_id,
                    DiscDiscoveredJobRow.deleted_at.is_(None),
                    DiscDiscoveredJobRow.first_seen_at >= today_start,
                )
            )
            or 0
        )
        strong_matches = int(
            await self._session.scalar(
                select(func.count(func.distinct(DiscSearchResultRow.discovered_job_id))).where(
                    DiscSearchResultRow.user_id == user_id,
                    DiscSearchResultRow.is_dismissed.is_(False),
                    DiscSearchResultRow.job_match_score >= 70,
                )
            )
            or 0
        )
        saved_jobs = int(
            await self._session.scalar(
                select(func.count(func.distinct(DiscSearchResultRow.discovered_job_id))).where(
                    DiscSearchResultRow.user_id == user_id,
                    DiscSearchResultRow.is_saved.is_(True),
                )
            )
            or 0
        )
        return {
            "jobs_discovered": total_jobs,
            "highly_relevant": relevant,
            "already_applied": already_applied,
            "new_today": new_today,
            "strong_resume_matches": strong_matches,
            "saved_jobs": saved_jobs,
        }

    # --- Discovery Events ---

    async def append_event(
        self,
        user_id: str,
        *,
        search_id: str | None,
        event_type: str,
        message: str,
        payload: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        body = dict(payload or {})
        body["message"] = message
        row = DiscDiscoveryEventRow(
            user_id=user_id,
            search_id=search_id,
            event_type=event_type[:48],
            payload=body,
        )
        self._session.add(row)
        await self._session.flush()
        return {
            "id": row.id,
            "search_id": row.search_id,
            "event_type": row.event_type,
            "message": message,
            "payload": body,
            "created_at": row.created_at.isoformat(),
        }

    async def list_events(
        self, user_id: str, *, search_id: str | None = None, limit: int = 50
    ) -> list[dict[str, Any]]:
        stmt = select(DiscDiscoveryEventRow).where(DiscDiscoveryEventRow.user_id == user_id)
        if search_id is not None:
            stmt = stmt.where(DiscDiscoveryEventRow.search_id == search_id)
        stmt = stmt.order_by(DiscDiscoveryEventRow.created_at.desc()).limit(limit)
        rows = await self._session.scalars(stmt)
        return [
            {
                "id": r.id,
                "search_id": r.search_id,
                "event_type": r.event_type,
                "message": str((r.payload or {}).get("message") or ""),
                "payload": dict(r.payload or {}),
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ]


def _saved_record(row: DiscSavedSearchRow) -> SavedSearchRecord:
    return SavedSearchRecord(
        id=row.id,
        name=row.name,
        source=row.source,
        query=row.query,
        enabled=row.enabled,
        created_at=row.created_at,
    )


async def _listing_record(
    session: AsyncSession, row: DiscListingRow, *, watchlisted: bool | None = None
) -> ListingRecord:
    if watchlisted is None:
        watchlisted = (
            await session.scalar(
                select(DiscWatchlistRow.id).where(
                    DiscWatchlistRow.user_id == row.user_id,
                    DiscWatchlistRow.listing_id == row.id,
                )
            )
        ) is not None
    return ListingRecord(
        id=row.id,
        source=row.source,
        external_id=row.external_id,
        title=row.title,
        company=row.company,
        location=row.location,
        url=row.url,
        dedupe_hash=row.dedupe_hash,
        posted_at=row.posted_at,
        created_at=row.created_at,
        watchlisted=watchlisted,
    )
