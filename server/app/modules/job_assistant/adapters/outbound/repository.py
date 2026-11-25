from __future__ import annotations

from datetime import datetime
from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm.attributes import flag_modified

from app.core.clock import utcnow
from app.core.db.repository import get_owned, owned, soft_delete
from app.core.ports import NotFound
from app.core.query import CollectionQuery, CursorCodec, PageResult
from app.core.query.sql import SqlBinding, paginate
from app.modules.job_assistant.adapters.outbound.models import (
    JaAnswerBankRow,
    JaApplicationEventRow,
    JaApplicationRow,
    JaCaptureCandidateRow,
    JaCompanyRow,
    JaContactRow,
    JaDocumentRow,
    JaFormSnapshotRow,
    JaInterviewRow,
    JaJobRow,
    JaProfileRow,
    JaReminderRow,
    JaResumeRow,
    JaStatsDailyRow,
)
from app.modules.job_assistant.api import (
    APPLICATIONS_RESOURCE,
    JOBS_RESOURCE,
)
from app.modules.job_assistant.application.ports import ApplicationRecord, JobRecord, ProfileRecord
from app.modules.job_assistant.domain.applications import InvalidTransition, can_transition

ResourceName = str

_JOBS_BINDING = SqlBinding(
    JOBS_RESOURCE,
    {
        "id": JaJobRow.id,
        "title": JaJobRow.title,
        "company_id": JaJobRow.company_id,
        "company_name": JaJobRow.company_name,
        "location": JaJobRow.location,
        "source": JaJobRow.source,
        "posted_at": JaJobRow.posted_at,
        "created_at": JaJobRow.created_at,
        "is_stale": JaJobRow.is_stale,
    },
    search=lambda q: or_(
        JaJobRow.title.like(f"%{q}%"),
        JaJobRow.company_name.like(f"%{q}%"),
        JaJobRow.location.like(f"%{q}%"),
    ),
)

_APPLICATIONS_BINDING = SqlBinding(
    APPLICATIONS_RESOURCE,
    {
        "id": JaApplicationRow.id,
        "status": JaApplicationRow.status,
        "job_id": JaApplicationRow.job_id,
        "company_id": JaApplicationRow.company_id,
        "title": JaApplicationRow.title,
        "priority": JaApplicationRow.priority,
        "applied_at": JaApplicationRow.applied_at,
        "created_at": JaApplicationRow.created_at,
        "archived": JaApplicationRow.archived,
    },
    search=lambda q: JaApplicationRow.title.like(f"%{q}%"),
)

_RESOURCE_MODEL: dict[ResourceName, type[Any]] = {
    "companies": JaCompanyRow,
    "resumes": JaResumeRow,
    "answers": JaAnswerBankRow,
    "contacts": JaContactRow,
    "interviews": JaInterviewRow,
    "reminders": JaReminderRow,
    "capture_candidates": JaCaptureCandidateRow,
    "form_snapshots": JaFormSnapshotRow,
    "documents": JaDocumentRow,
}


def _row_dict(row: Any) -> dict[str, Any]:
    data: dict[str, Any] = {}
    mapper = row.__mapper__
    for key in mapper.columns:
        value = getattr(row, key)
        if hasattr(value, "isoformat"):
            data[key] = value
        else:
            data[key] = value
    if "metadata" in data:
        data["meta"] = data.pop("metadata")
    return data


def _job(row: JaJobRow) -> JobRecord:
    return JobRecord(
        id=row.id,
        title=row.title,
        company_id=row.company_id,
        company_name=row.company_name,
        location=row.location,
        source=row.source,
        url=row.url,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


def _application(row: JaApplicationRow) -> ApplicationRecord:
    return ApplicationRecord(
        id=row.id,
        job_id=row.job_id,
        company_id=row.company_id,
        status=row.status,
        title=row.title,
        applied_at=row.applied_at,
        created_at=row.created_at,
        updated_at=row.updated_at,
        version=row.version,
    )


class SqlJobAssistantRepository:
    def __init__(self, session: AsyncSession, cursors: CursorCodec) -> None:
        self._session = session
        self._cursors = cursors

    async def ensure_profile(self, user_id: str) -> ProfileRecord:
        row = (
            await self._session.execute(select(JaProfileRow).where(JaProfileRow.user_id == user_id))
        ).scalar_one_or_none()
        if row is None:
            row = JaProfileRow(user_id=user_id)
            self._session.add(row)
            await self._session.flush()
        return ProfileRecord(
            id=row.id,
            display_name=row.display_name,
            email=row.email,
            phone=row.phone,
            location=row.location,
            linkedin_url=row.linkedin_url,
            extra=dict(row.extra),
        )

    async def create_job(self, user_id: str, data: dict[str, Any]) -> JobRecord:
        fields = _fields(data)
        title = str(fields.pop("title", None) or data.get("title") or "Untitled")
        row = JaJobRow(user_id=user_id, title=title, **fields)
        self._session.add(row)
        await self._session.flush()
        return _job(row)

    async def create_application(self, user_id: str, data: dict[str, Any]) -> ApplicationRecord:
        status = str(data.get("status", "saved"))
        row = JaApplicationRow(
            user_id=user_id,
            status=status,
            job_id=data.get("job_id"),
            company_id=data.get("company_id"),
            title=data.get("title"),
            applied_at=data.get("applied_at"),
        )
        self._session.add(row)
        await self._session.flush()
        return _application(row)

    async def get_application(self, user_id: str, application_id: str) -> ApplicationRecord | None:
        row = await get_owned(self._session, JaApplicationRow, user_id, application_id)
        return _application(row) if row else None

    async def _latest_undoable_event(
        self, user_id: str, application_id: str
    ) -> JaApplicationEventRow | None:
        events = list(
            (
                await self._session.execute(
                    select(JaApplicationEventRow)
                    .where(
                        JaApplicationEventRow.user_id == user_id,
                        JaApplicationEventRow.application_id == application_id,
                        JaApplicationEventRow.kind == "status_change",
                    )
                    .order_by(JaApplicationEventRow.created_at.desc())
                )
            ).scalars()
        )
        undone_parents = {event.undo_of for event in events if event.undo_of}
        for event in events:
            if event.id in undone_parents:
                continue
            if (event.payload or {}).get("undone"):
                continue
            return event
        return None

    async def transition_application(
        self,
        user_id: str,
        application_id: str,
        *,
        to_status: str,
        actor: str = "user",
    ) -> ApplicationRecord:
        row = await get_owned(self._session, JaApplicationRow, user_id, application_id)
        if row is None:
            raise NotFound("application")
        current = row.status
        if not can_transition(current, to_status):
            raise InvalidTransition(current, to_status)
        if current == to_status:
            return _application(row)
        row.status = to_status
        if to_status == "applied" and row.applied_at is None:
            row.applied_at = utcnow()
        event = JaApplicationEventRow(
            user_id=user_id,
            application_id=application_id,
            kind="status_change",
            actor=actor,
            payload={"from_status": current, "to_status": to_status},
        )
        self._session.add(event)
        await self._session.flush()
        return _application(row)

    async def undo_last_transition(
        self, user_id: str, application_id: str, *, actor: str = "user"
    ) -> ApplicationRecord:
        row = await get_owned(self._session, JaApplicationRow, user_id, application_id)
        if row is None:
            raise NotFound("application")
        event = await self._latest_undoable_event(user_id, application_id)
        if event is None:
            raise NotFound("undoable transition")
        payload = dict(event.payload or {})
        previous = str(payload.get("from_status"))
        current = row.status
        row.status = previous
        undo_event = JaApplicationEventRow(
            user_id=user_id,
            application_id=application_id,
            kind="status_change",
            actor=actor,
            undo_of=event.id,
            payload={
                "from_status": current,
                "to_status": previous,
                "undone": True,
                "undoes": event.id,
            },
        )
        self._session.add(undo_event)
        marked = dict(payload)
        marked["undone"] = True
        event.payload = marked
        flag_modified(event, "payload")
        await self._session.flush()
        return _application(row)

    async def list_jobs(self, user_id: str, query: CollectionQuery) -> PageResult[dict[str, Any]]:
        statement = owned(JaJobRow, user_id)
        page = await paginate(
            self._session,
            statement,
            _JOBS_BINDING,
            query,
            principal=user_id,
            cursors=self._cursors,
        )
        return PageResult(
            items=[_row_dict(row) for row in page.items],
            limit=page.limit,
            next_cursor=page.next_cursor,
            has_more=page.has_more,
        )

    async def list_applications(
        self, user_id: str, query: CollectionQuery
    ) -> PageResult[dict[str, Any]]:
        statement = owned(JaApplicationRow, user_id)
        page = await paginate(
            self._session,
            statement,
            _APPLICATIONS_BINDING,
            query,
            principal=user_id,
            cursors=self._cursors,
        )
        return PageResult(
            items=[_row_dict(row) for row in page.items],
            limit=page.limit,
            next_cursor=page.next_cursor,
            has_more=page.has_more,
        )

    async def list_resource(
        self, user_id: str, resource: ResourceName, query: CollectionQuery
    ) -> PageResult[dict[str, Any]]:
        if resource == "jobs":
            return await self.list_jobs(user_id, query)
        if resource == "applications":
            return await self.list_applications(user_id, query)
        model = _RESOURCE_MODEL.get(resource)
        if model is None:
            raise NotFound(resource)
        rows = (await self._session.execute(owned(model, user_id))).scalars().all()
        items = [_row_dict(row) for row in rows[: query.limit]]
        return PageResult(items=items, limit=query.limit, next_cursor=None, has_more=False)

    async def get_resource(
        self, user_id: str, resource: ResourceName, entity_id: str
    ) -> dict[str, Any] | None:
        model = _model_for(resource)
        row = await get_owned(self._session, model, user_id, entity_id)
        return _row_dict(row) if row else None

    async def create_resource(
        self, user_id: str, resource: ResourceName, data: dict[str, Any]
    ) -> dict[str, Any]:
        model = _model_for(resource)
        row = model(user_id=user_id, **_assignable(model, data))
        self._session.add(row)
        await self._session.flush()
        return _row_dict(row)

    async def update_resource(
        self, user_id: str, resource: ResourceName, entity_id: str, data: dict[str, Any]
    ) -> dict[str, Any]:
        model = _model_for(resource)
        row = await get_owned(self._session, model, user_id, entity_id)
        if row is None:
            raise NotFound(resource)
        for key, value in data.items():
            if key in ("id", "user_id", "created_at", "version"):
                continue
            if hasattr(row, key):
                setattr(row, key, value)
        await self._session.flush()
        return _row_dict(row)

    async def delete_resource(self, user_id: str, resource: ResourceName, entity_id: str) -> None:
        model = _model_for(resource)
        row = await get_owned(self._session, model, user_id, entity_id)
        if row is None:
            raise NotFound(resource)
        soft_delete(row)
        await self._session.flush()

    async def profile_autofill_memory(self, user_id: str) -> dict[str, Any]:
        profile = await self.ensure_profile(user_id)
        global_fields: dict[str, Any] = {}
        if profile.display_name:
            global_fields["full_name"] = profile.display_name
        if profile.email:
            global_fields["email"] = profile.email
        if profile.phone:
            global_fields["phone"] = profile.phone
        if profile.location:
            global_fields["location"] = profile.location
        if profile.linkedin_url:
            global_fields["linkedin"] = profile.linkedin_url
        global_fields.update(profile.extra.get("autofill", {}))
        return {"global": global_fields, "pages": {}, "source": "job_assistant"}

    async def due_reminder_ids(self, *, before: datetime) -> list[str]:
        rows = await self._session.execute(
            select(JaReminderRow.id).where(
                JaReminderRow.done.is_(False),
                JaReminderRow.due_at.is_not(None),
                JaReminderRow.due_at <= before,
            )
        )
        return [str(item) for item in rows.scalars()]

    async def ghost_candidate_application_ids(self) -> list[str]:
        return []

    async def dashboard_overview(self, user_id: str) -> dict[str, Any]:
        applications_total = await self._session.scalar(
            select(func.count())
            .select_from(JaApplicationRow)
            .where(
                JaApplicationRow.user_id == user_id,
                JaApplicationRow.deleted_at.is_(None),
            )
        )
        active = await self._session.scalar(
            select(func.count())
            .select_from(JaApplicationRow)
            .where(
                JaApplicationRow.user_id == user_id,
                JaApplicationRow.deleted_at.is_(None),
                JaApplicationRow.archived.is_(False),
                JaApplicationRow.status != "rejected",
            )
        )
        interviews = await self._session.scalar(
            select(func.count())
            .select_from(JaInterviewRow)
            .where(
                JaInterviewRow.user_id == user_id,
                JaInterviewRow.deleted_at.is_(None),
            )
        )
        offers = await self._session.scalar(
            select(func.count())
            .select_from(JaApplicationRow)
            .where(
                JaApplicationRow.user_id == user_id,
                JaApplicationRow.deleted_at.is_(None),
                JaApplicationRow.status == "offer",
            )
        )
        stats = await self._session.scalars(
            select(JaStatsDailyRow)
            .where(JaStatsDailyRow.user_id == user_id)
            .order_by(JaStatsDailyRow.day.desc())
            .limit(30)
        )
        series = [{"day": row.day, **row.metrics} for row in stats]
        return {
            "period": "30d",
            "kpis": {
                "applications_total": int(applications_total or 0),
                "applications_active": int(active or 0),
                "interviews_scheduled": int(interviews or 0),
                "response_rate": None,
                "offers": int(offers or 0),
            },
            "series": series,
            "placeholders": not series,
        }


def _model_for(resource: ResourceName) -> type[Any]:
    if resource == "jobs":
        return JaJobRow
    if resource == "applications":
        return JaApplicationRow
    model = _RESOURCE_MODEL.get(resource)
    if model is None:
        raise NotFound(resource)
    return model


def _fields(data: dict[str, Any]) -> dict[str, Any]:
    return _assignable(JaJobRow, data)


def _assignable(model: type[Any], data: dict[str, Any]) -> dict[str, Any]:
    blocked = {"id", "user_id", "created_at", "updated_at", "deleted_at", "version"}
    allowed = {key for key in model.__mapper__.columns if key not in blocked}
    mapped = dict(data)
    if "meta" in mapped and "metadata" in allowed:
        mapped["metadata"] = mapped.pop("meta")
    return {key: value for key, value in mapped.items() if key in allowed}
