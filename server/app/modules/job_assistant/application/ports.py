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


class JobAssistantRepository(Protocol):
    async def ensure_profile(self, user_id: str) -> ProfileRecord: ...

    async def create_job(self, user_id: str, data: dict[str, Any]) -> JobRecord: ...

    async def create_application(self, user_id: str, data: dict[str, Any]) -> ApplicationRecord: ...

    async def get_application(
        self, user_id: str, application_id: str
    ) -> ApplicationRecord | None: ...

    async def transition_application(
        self,
        user_id: str,
        application_id: str,
        *,
        to_status: str,
        actor: str = "user",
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

    async def profile_autofill_memory(self, user_id: str) -> dict[str, Any]: ...

    async def due_reminder_ids(self, *, before: datetime) -> list[str]: ...

    async def ghost_candidate_application_ids(self) -> list[str]: ...

    async def dashboard_overview(self, user_id: str) -> dict[str, Any]: ...
