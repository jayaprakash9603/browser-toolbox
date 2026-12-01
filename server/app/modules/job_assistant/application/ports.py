from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Any, Protocol

from app.core.query import CollectionQuery, PageResult


@dataclass(frozen=True, slots=True)
class JobRecord:
    id: str
    title: str
    company_id: str | None
    company_name: str | None
    location: str | None
    source: str | None
    url: str | None
    created_at: datetime
    updated_at: datetime


@dataclass(frozen=True, slots=True)
class ApplicationRecord:
    id: str
    job_id: str | None
    company_id: str | None
    status: str
    title: str | None
    applied_at: datetime | None
    created_at: datetime
    updated_at: datetime
    version: int


@dataclass(frozen=True, slots=True)
class ProfileRecord:
    id: str
    display_name: str | None
    email: str | None
    phone: str | None
    location: str | None
    linkedin_url: str | None
    extra: dict[str, Any]


@dataclass(frozen=True, slots=True)
class ScrapedJobPage:
    url: str
    canonical_url: str | None
    title: str | None
    company_name: str | None
    location: str | None
    employment_type: str | None
    work_mode: str | None
    salary_range: str | None
    description_clean: str | None
    requisition_id: str | None
    blocked_reason: str | None = None
    from_cache: bool = False


class JobScraperPort(Protocol):
    async def scrape(self, url: str) -> ScrapedJobPage: ...


class JobAssistantRepository(Protocol):
    async def ensure_profile(self, user_id: str) -> ProfileRecord: ...

    async def create_job(self, user_id: str, data: dict[str, Any]) -> JobRecord: ...

    async def get_job_dict(self, user_id: str, job_id: str) -> dict[str, Any] | None: ...

    async def find_job_by_canonical_url(
        self, user_id: str, canonical_url: str
    ) -> dict[str, Any] | None: ...

    async def update_job(
        self, user_id: str, job_id: str, data: dict[str, Any]
    ) -> dict[str, Any] | None: ...

    async def list_jobs_pending_ai(self, *, limit: int = 10) -> list[dict[str, Any]]: ...

    async def create_application(self, user_id: str, data: dict[str, Any]) -> ApplicationRecord: ...

    async def get_application(
        self, user_id: str, application_id: str
    ) -> ApplicationRecord | None: ...

    async def get_application_detail(
        self, user_id: str, application_id: str
    ) -> dict[str, Any] | None: ...

    async def update_application(
        self, user_id: str, application_id: str, data: dict[str, Any]
    ) -> dict[str, Any] | None: ...

    async def list_applications_enriched(
        self, user_id: str, *, limit: int = 200
    ) -> list[dict[str, Any]]: ...

    async def record_application_event(
        self,
        user_id: str,
        application_id: str,
        *,
        kind: str,
        payload: dict[str, Any],
        actor: str = "system",
        confidence: float | None = None,
    ) -> dict[str, Any]: ...

    async def transition_application(
        self,
        user_id: str,
        application_id: str,
        *,
        to_status: str,
        actor: str = "user",
        manual_override: bool = False,
    ) -> ApplicationRecord: ...

    async def undo_last_transition(
        self, user_id: str, application_id: str, *, actor: str = "user"
    ) -> ApplicationRecord: ...

    async def list_jobs(
        self, user_id: str, query: CollectionQuery
    ) -> PageResult[dict[str, Any]]: ...

    async def list_applications(
        self, user_id: str, query: CollectionQuery
    ) -> PageResult[dict[str, Any]]: ...

    async def list_resource(
        self, user_id: str, resource: str, query: CollectionQuery
    ) -> PageResult[dict[str, Any]]: ...

    async def get_resource(
        self, user_id: str, resource: str, entity_id: str
    ) -> dict[str, Any] | None: ...

    async def create_resource(
        self, user_id: str, resource: str, data: dict[str, Any]
    ) -> dict[str, Any]: ...

    async def update_resource(
        self, user_id: str, resource: str, entity_id: str, data: dict[str, Any]
    ) -> dict[str, Any]: ...

    async def delete_resource(self, user_id: str, resource: str, entity_id: str) -> None: ...

    async def get_detection_settings(self, user_id: str) -> dict[str, Any]: ...

    async def save_detection_settings(
        self, user_id: str, config: dict[str, Any]
    ) -> dict[str, Any]: ...

    async def get_browser_event_by_key(
        self, user_id: str, idempotency_key: str
    ) -> dict[str, Any] | None: ...

    async def create_browser_event(self, user_id: str, data: dict[str, Any]) -> dict[str, Any]: ...

    async def get_stage_progress(
        self, user_id: str, client_session_id: str
    ) -> dict[str, Any] | None: ...

    async def upsert_stage_progress(
        self, user_id: str, client_session_id: str, *, highest_stage: int, last_seq: int
    ) -> dict[str, Any]: ...

    async def upsert_detection_session(
        self, user_id: str, data: dict[str, Any]
    ) -> dict[str, Any]: ...

    async def get_detection_session(
        self, user_id: str, session_id: str
    ) -> dict[str, Any] | None: ...

    async def list_detection_sessions(
        self, user_id: str, *, application_id: str | None = None, limit: int = 50
    ) -> list[dict[str, Any]]: ...

    async def list_application_timeline(
        self, user_id: str, application_id: str
    ) -> list[dict[str, Any]]: ...

    async def create_email_verification_task(
        self, user_id: str, data: dict[str, Any]
    ) -> dict[str, Any]: ...

    async def get_email_verification_task(
        self, user_id: str, task_id: str
    ) -> dict[str, Any] | None: ...

    async def list_due_email_verification_tasks(
        self, *, before: datetime, limit: int = 20
    ) -> list[dict[str, Any]]: ...

    async def update_email_verification_task(
        self, user_id: str, task_id: str, data: dict[str, Any]
    ) -> dict[str, Any] | None: ...

    async def list_review_candidates(
        self, user_id: str, *, review_state: str | None = "pending", limit: int = 100
    ) -> list[dict[str, Any]]: ...

    async def create_interview_if_new(
        self,
        user_id: str,
        application_id: str,
        *,
        kind: str,
        scheduled_at: datetime | None,
        prep_notes: str | None = None,
    ) -> dict[str, Any]: ...

    async def profile_autofill_memory(self, user_id: str) -> dict[str, Any]: ...

    async def due_reminder_ids(self, *, before: datetime) -> list[str]: ...

    async def ghost_candidate_application_ids(self) -> list[str]: ...

    async def dashboard_overview(self, user_id: str) -> dict[str, Any]: ...

    async def analytics_summary(self, user_id: str) -> dict[str, Any]: ...

    async def rollup_daily_stats_all_users(self) -> int: ...

    async def get_full_profile(self, user_id: str) -> dict[str, Any]: ...

    async def update_full_profile(self, user_id: str, data: dict[str, Any]) -> dict[str, Any]: ...

    async def create_resume_with_version(
        self,
        user_id: str,
        *,
        label: str,
        is_default: bool,
        parse_status: str,
        source_filename: str | None,
        mime_type: str | None,
        version_data: dict[str, Any],
    ) -> dict[str, Any]: ...

    async def add_resume_version(
        self,
        user_id: str,
        resume_id: str,
        *,
        version_data: dict[str, Any],
        set_active: bool = True,
        parse_status: str | None = None,
    ) -> dict[str, Any]: ...

    async def list_resumes_detailed(self, user_id: str) -> list[dict[str, Any]]: ...

    async def get_resume_detail(self, user_id: str, resume_id: str) -> dict[str, Any] | None: ...

    async def get_default_resume_detail(self, user_id: str) -> dict[str, Any] | None: ...

    async def list_resume_versions(self, user_id: str, resume_id: str) -> list[dict[str, Any]]: ...

    async def get_resume_version(
        self, user_id: str, resume_id: str, version_id: str
    ) -> dict[str, Any] | None: ...

    async def set_default_resume(self, user_id: str, resume_id: str) -> dict[str, Any]: ...

    async def get_cached_match(
        self,
        user_id: str,
        *,
        resume_version_id: str,
        job_content_hash: str,
        config_version: str,
        model_version: str,
    ) -> dict[str, Any] | None: ...

    async def save_match_analysis(self, user_id: str, data: dict[str, Any]) -> dict[str, Any]: ...

    async def get_latest_match_for_job(
        self, user_id: str, job_ref_id: str, *, resume_id: str | None = None
    ) -> dict[str, Any] | None: ...

    async def get_cached_ats(
        self,
        user_id: str,
        *,
        resume_version_id: str,
        job_content_hash: str,
        config_version: str,
        model_version: str,
    ) -> dict[str, Any] | None: ...

    async def save_ats_analysis(self, user_id: str, data: dict[str, Any]) -> dict[str, Any]: ...

    async def create_improvement(self, user_id: str, data: dict[str, Any]) -> dict[str, Any]: ...

    async def get_improvement(self, user_id: str, improvement_id: str) -> dict[str, Any] | None: ...

    async def update_improvement(
        self, user_id: str, improvement_id: str, data: dict[str, Any]
    ) -> dict[str, Any] | None: ...

    async def list_improvements(
        self, user_id: str, *, resume_id: str | None = None, job_ref_id: str | None = None
    ) -> list[dict[str, Any]]: ...
