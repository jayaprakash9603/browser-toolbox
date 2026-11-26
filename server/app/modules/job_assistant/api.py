"""Public contract of the Job Assistant module."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Any, Protocol

from app.core.container import ServiceKey
from app.core.ports import RepoKey
from app.core.query import FieldSpec, Resource
from app.modules.job_assistant.application.ports import JobAssistantRepository
from app.modules.job_assistant.domain.applications import APPLICATION_STATUSES

JA_REPO = RepoKey[JobAssistantRepository]("job_assistant.repository")
JA_INTELLIGENCE = ServiceKey[Any]("job_assistant.intelligence")
JA_RESUME_PORT = ServiceKey["ResumeIntelligencePort"]("job_assistant.resume_intelligence")
JA_APPLICATION_LOOKUP = ServiceKey["ApplicationLookupPort"]("job_assistant.application_lookup")

STATUS_EVENT = "job_assistant.application.status_changed"
APPLICATION_CHANGED_EVENT = "job_assistant.application.changed"


@dataclass(frozen=True, slots=True)
class ApplicationSnapshot:
    id: str
    job_id: str | None
    status: str
    title: str | None
    company_name: str | None
    company_domain: str | None
    location: str | None
    job_url: str | None
    application_url: str | None
    external_application_id: str | None
    requisition_id: str | None
    portal_name: str | None
    applied_at: datetime | None
    created_at: datetime | None


class ApplicationLookupPort(Protocol):
    async def list_live_applications(
        self, user_id: str, *, limit: int = 500
    ) -> list[ApplicationSnapshot]: ...

    async def track_external_job(
        self,
        user_id: str,
        *,
        title: str,
        company_name: str | None,
        location: str | None,
        work_mode: str | None,
        employment_type: str | None,
        source: str | None,
        external_id: str | None,
        url: str | None,
        canonical_url: str | None,
        requisition_id: str | None,
        description: str | None,
        salary_range: str | None,
        status: str = "saved",
    ) -> dict[str, Any]: ...


class ResumeIntelligencePort(Protocol):
    async def get_active_resume_context(
        self, user_id: str, *, resume_id: str | None = None
    ) -> dict[str, Any] | None: ...

    async def evaluate_job_against_resume(
        self,
        user_id: str,
        *,
        job_ref_id: str,
        job_source_kind: str,
        job_payload: dict[str, Any],
        resume_id: str | None = None,
        weights: dict[str, float] | None = None,
        user_preferences: dict[str, Any] | None = None,
        use_ai_explanation: bool = True,
    ) -> dict[str, Any]: ...

    async def evaluate_ats_against_resume(
        self,
        user_id: str,
        *,
        job_ref_id: str,
        job_payload: dict[str, Any],
        resume_id: str | None = None,
        match_result: dict[str, Any] | None = None,
    ) -> dict[str, Any]: ...


FEATURE_KEYS: tuple[str, ...] = (
    "discovery",
    "applications",
    "kanban",
    "email_sync",
    "application_detection",
    "page_enrichment",
    "autofill_context",
    "dashboard",
    "ai_chat",
    "ats_keywords",
    "context_menu",
    "code_execution",
)

CAPABILITIES: tuple[str, ...] = (
    "applications",
    "profiles",
    "jobs",
    "companies",
    "resumes",
    "answers",
    "capture",
    "reminders",
)

JOBS_RESOURCE = Resource(
    name="ja_jobs",
    fields=(
        FieldSpec("id", "id"),
        FieldSpec("title", "string", sortable=True),
        FieldSpec("company_id", "id", nullable=True),
        FieldSpec("company_name", "string", nullable=True),
        FieldSpec("location", "string", nullable=True),
        FieldSpec("source", "string", nullable=True),
        FieldSpec("posted_at", "datetime", nullable=True),
        FieldSpec("created_at", "datetime", sortable=True),
        FieldSpec("is_stale", "bool"),
    ),
    default_sort=("-created_at",),
    searchable=True,
)

APPLICATIONS_RESOURCE = Resource(
    name="ja_applications",
    fields=(
        FieldSpec("id", "id"),
        FieldSpec("status", "enum", values=APPLICATION_STATUSES, sortable=True),
        FieldSpec("job_id", "id", nullable=True),
        FieldSpec("company_id", "id", nullable=True),
        FieldSpec("title", "string", nullable=True),
        FieldSpec("priority", "int", nullable=True),
        FieldSpec("applied_at", "datetime", nullable=True),
        FieldSpec("created_at", "datetime", sortable=True),
        FieldSpec("archived", "bool"),
    ),
    default_sort=("-created_at",),
    searchable=True,
)

COMPANIES_RESOURCE = Resource(
    name="ja_companies",
    fields=(
        FieldSpec("id", "id"),
        FieldSpec("name", "string", sortable=True),
        FieldSpec("domain", "string", nullable=True),
        FieldSpec("watchlisted", "bool"),
        FieldSpec("created_at", "datetime", sortable=True),
    ),
    default_sort=("name",),
    searchable=True,
)

RESUMES_RESOURCE = Resource(
    name="ja_resumes",
    fields=(
        FieldSpec("id", "id"),
        FieldSpec("label", "string", sortable=True),
        FieldSpec("created_at", "datetime", sortable=True),
    ),
    default_sort=("-created_at",),
)

ANSWERS_RESOURCE = Resource(
    name="ja_answer_bank",
    fields=(
        FieldSpec("id", "id"),
        FieldSpec("question", "string", sortable=True),
        FieldSpec("created_at", "datetime", sortable=True),
        FieldSpec("updated_at", "datetime", sortable=True),
    ),
    default_sort=("-updated_at",),
    searchable=True,
)

CONTACTS_RESOURCE = Resource(
    name="ja_contacts",
    fields=(
        FieldSpec("id", "id"),
        FieldSpec("name", "string", sortable=True),
        FieldSpec("company", "string", nullable=True),
        FieldSpec("created_at", "datetime", sortable=True),
    ),
    default_sort=("name",),
    searchable=True,
)

INTERVIEWS_RESOURCE = Resource(
    name="ja_interviews",
    fields=(
        FieldSpec("id", "id"),
        FieldSpec("application_id", "id"),
        FieldSpec("scheduled_at", "datetime", nullable=True),
        FieldSpec("created_at", "datetime", sortable=True),
    ),
    default_sort=("-created_at",),
)

REMINDERS_RESOURCE = Resource(
    name="ja_reminders",
    fields=(
        FieldSpec("id", "id"),
        FieldSpec("application_id", "id", nullable=True),
        FieldSpec("due_at", "datetime", nullable=True),
        FieldSpec("done", "bool"),
        FieldSpec("created_at", "datetime", sortable=True),
    ),
    default_sort=("-created_at",),
)

CAPTURE_RESOURCE = Resource(
    name="ja_capture_candidates",
    fields=(
        FieldSpec("id", "id"),
        FieldSpec("source", "string", sortable=True),
        FieldSpec("review_state", "enum", values=("pending", "accepted", "rejected")),
        FieldSpec("created_at", "datetime", sortable=True),
    ),
    default_sort=("-created_at",),
)

SNAPSHOTS_RESOURCE = Resource(
    name="ja_form_snapshots",
    fields=(
        FieldSpec("id", "id"),
        FieldSpec("application_id", "id", nullable=True),
        FieldSpec("ats_type", "string", nullable=True),
        FieldSpec("created_at", "datetime", sortable=True),
    ),
    default_sort=("-created_at",),
)

DOCUMENTS_RESOURCE = Resource(
    name="ja_documents",
    fields=(
        FieldSpec("id", "id"),
        FieldSpec("kind", "string", sortable=True),
        FieldSpec("title", "string", sortable=True),
        FieldSpec("created_at", "datetime", sortable=True),
    ),
    default_sort=("-created_at",),
)
