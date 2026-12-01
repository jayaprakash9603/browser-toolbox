from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import delete, func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm.attributes import flag_modified

from app.core.clock import utcnow
from app.core.db.repository import get_owned, owned, soft_delete
from app.core.ids import new_id
from app.core.ports import NotFound
from app.core.query import CollectionQuery, CursorCodec, PageResult
from app.core.query.sql import SqlBinding, paginate
from app.modules.job_assistant.adapters.outbound.models import (
    JaAnswerBankRow,
    JaApplicationEventRow,
    JaApplicationRow,
    JaAtsAnalysisRow,
    JaBrowserEventRow,
    JaCaptureCandidateRow,
    JaCompanyRow,
    JaContactRow,
    JaDetectionSessionRow,
    JaDetectionSettingsRow,
    JaStageProgressRow,
    JaDocumentRow,
    JaEmailVerificationTaskRow,
    JaFormSnapshotRow,
    JaInterviewRow,
    JaJobMatchAnalysisRow,
    JaJobRow,
    JaProfileEducationRow,
    JaProfileExperienceRow,
    JaProfileRow,
    JaProfileSkillRow,
    JaReminderRow,
    JaResumeImprovementRow,
    JaResumeRow,
    JaResumeVersionRow,
    JaStatsDailyRow,
)
from app.modules.job_assistant.api import (
    APPLICATIONS_RESOURCE,
    JOBS_RESOURCE,
)
from app.modules.job_assistant.application.ports import ApplicationRecord, JobRecord, ProfileRecord
from app.modules.job_assistant.domain.applications import InvalidTransition, can_transition
from app.modules.job_assistant.domain.confidence import DEFAULT_WEIGHTS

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
    search=lambda q: or_(
        JaApplicationRow.title.like(f"%{q}%"),
        JaApplicationRow.company_name.like(f"%{q}%"),
        JaApplicationRow.portal_name.like(f"%{q}%"),
    ),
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

DEFAULT_DETECTION_CONFIG: dict[str, Any] = {
    "enabled": True,
    "showInPageIndicator": True,
    "promptOnWeakSignal": True,
    "desktopNotifications": True,
    "aiClassificationEnabled": True,
    "customPortals": [],
    "blockedDomains": [],
    "weights": dict(DEFAULT_WEIGHTS),
}


def _row_dict(row: Any) -> dict[str, Any]:
    data: dict[str, Any] = {}
    mapper = row.__mapper__
    for attr in mapper.column_attrs:
        data[attr.key] = getattr(row, attr.key)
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

    async def get_job_dict(self, user_id: str, job_id: str) -> dict[str, Any] | None:
        row = await get_owned(self._session, JaJobRow, user_id, job_id)
        return _row_dict(row) if row else None

    async def find_job_by_canonical_url(
        self, user_id: str, canonical_url: str
    ) -> dict[str, Any] | None:
        row = await self._session.scalar(
            select(JaJobRow).where(
                JaJobRow.user_id == user_id,
                JaJobRow.deleted_at.is_(None),
                or_(JaJobRow.canonical_url == canonical_url, JaJobRow.url == canonical_url),
            )
        )
        return _row_dict(row) if row else None

    async def update_job(
        self, user_id: str, job_id: str, data: dict[str, Any]
    ) -> dict[str, Any] | None:
        row = await get_owned(self._session, JaJobRow, user_id, job_id)
        if row is None:
            return None
        for key, value in _assignable(JaJobRow, data).items():
            setattr(row, key, value)
        await self._session.flush()
        return _row_dict(row)

    async def list_jobs_pending_ai(self, *, limit: int = 10) -> list[dict[str, Any]]:
        rows = (
            await self._session.scalars(
                select(JaJobRow)
                .where(
                    JaJobRow.deleted_at.is_(None),
                    JaJobRow.ai_status == "pending_retry",
                )
                .order_by(JaJobRow.updated_at.asc())
                .limit(limit)
            )
        ).all()
        return [_row_dict(row) for row in rows]

    async def create_application(self, user_id: str, data: dict[str, Any]) -> ApplicationRecord:
        assignable = _assignable(JaApplicationRow, data)
        assignable.setdefault("status", "saved")
        row = JaApplicationRow(user_id=user_id, **assignable)
        self._session.add(row)
        await self._session.flush()
        return _application(row)

    async def get_application(self, user_id: str, application_id: str) -> ApplicationRecord | None:
        row = await get_owned(self._session, JaApplicationRow, user_id, application_id)
        return _application(row) if row else None

    async def get_application_detail(
        self, user_id: str, application_id: str
    ) -> dict[str, Any] | None:
        row = await get_owned(self._session, JaApplicationRow, user_id, application_id)
        if row is None:
            return None
        app_dict = _row_dict(row)
        job_dict: dict[str, Any] | None = None
        if row.job_id:
            job_row = await get_owned(self._session, JaJobRow, user_id, row.job_id)
            if job_row is not None:
                job_dict = _row_dict(job_row)
        events = (
            await self._session.scalars(
                select(JaApplicationEventRow)
                .where(
                    JaApplicationEventRow.user_id == user_id,
                    JaApplicationEventRow.application_id == application_id,
                )
                .order_by(JaApplicationEventRow.created_at.desc())
                .limit(100)
            )
        ).all()
        interviews = (
            await self._session.scalars(
                select(JaInterviewRow)
                .where(
                    JaInterviewRow.user_id == user_id,
                    JaInterviewRow.application_id == application_id,
                    JaInterviewRow.deleted_at.is_(None),
                )
                .order_by(JaInterviewRow.scheduled_at.desc())
            )
        ).all()
        return {
            **app_dict,
            "job": job_dict,
            "events": [_row_dict(ev) for ev in events],
            "interviews": [_row_dict(iv) for iv in interviews],
        }

    async def update_application(
        self, user_id: str, application_id: str, data: dict[str, Any]
    ) -> dict[str, Any] | None:
        row = await get_owned(self._session, JaApplicationRow, user_id, application_id)
        if row is None:
            return None
        for key, value in _assignable(JaApplicationRow, data).items():
            setattr(row, key, value)
        await self._session.flush()
        return _row_dict(row)

    async def list_applications_enriched(
        self, user_id: str, *, limit: int = 200
    ) -> list[dict[str, Any]]:
        apps = (
            await self._session.scalars(
                owned(JaApplicationRow, user_id)
                .order_by(JaApplicationRow.updated_at.desc())
                .limit(limit)
            )
        ).all()
        job_ids = [a.job_id for a in apps if a.job_id]
        jobs_by_id: dict[str, dict[str, Any]] = {}
        if job_ids:
            job_rows = (
                await self._session.scalars(
                    select(JaJobRow).where(
                        JaJobRow.user_id == user_id,
                        JaJobRow.id.in_(job_ids),
                    )
                )
            ).all()
            jobs_by_id = {j.id: _row_dict(j) for j in job_rows}

        enriched: list[dict[str, Any]] = []
        for app in apps:
            item = _row_dict(app)
            job = jobs_by_id.get(app.job_id or "") if app.job_id else None
            if job:
                item["job_location"] = job.get("location")
                item["work_mode"] = job.get("work_mode")
                item["employment_type"] = job.get("employment_type")
                item["experience_required"] = job.get("experience_required")
                item["seniority"] = job.get("seniority")
                item["salary_range"] = job.get("salary_range_text")
                item["required_skills"] = job.get("required_skills") or []
                item["preferred_skills"] = job.get("preferred_skills") or []
                item["job_summary"] = job.get("job_summary")
                item["ai_status"] = job.get("ai_status")
                if not item.get("company_name"):
                    item["company_name"] = job.get("company_name")
                if not item.get("job_url"):
                    item["job_url"] = job.get("url")
                if not item.get("portal_name"):
                    item["portal_name"] = job.get("portal_name") or job.get("source")
            else:
                item.setdefault("required_skills", [])
            enriched.append(item)
        return enriched

    async def record_application_event(
        self,
        user_id: str,
        application_id: str,
        *,
        kind: str,
        payload: dict[str, Any],
        actor: str = "system",
        confidence: float | None = None,
    ) -> dict[str, Any]:
        event = JaApplicationEventRow(
            user_id=user_id,
            application_id=application_id,
            kind=kind,
            payload=payload,
            actor=actor,
            confidence=confidence,
        )
        self._session.add(event)
        await self._session.flush()
        return _row_dict(event)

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
        manual_override: bool = False,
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
        if to_status in ("applied", "confirmed") and row.applied_at is None:
            row.applied_at = utcnow()
        if to_status == "confirmed" and row.confirmation_received_at is None:
            row.confirmation_received_at = utcnow()
        if manual_override or actor == "user":
            row.manual_status_override = True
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
        items = [_row_dict(row) for row in page.items]
        job_ids = [str(item["job_id"]) for item in items if item.get("job_id")]
        if job_ids:
            jobs = (
                await self._session.scalars(
                    select(JaJobRow).where(
                        JaJobRow.user_id == user_id,
                        JaJobRow.id.in_(job_ids),
                    )
                )
            ).all()
            by_id = {j.id: _row_dict(j) for j in jobs}
            for item in items:
                job = by_id.get(str(item.get("job_id") or ""))
                if not job:
                    item.setdefault("required_skills", [])
                    continue
                item["job_location"] = job.get("location")
                item["work_mode"] = job.get("work_mode")
                item["employment_type"] = job.get("employment_type")
                item["experience_required"] = job.get("experience_required")
                item["seniority"] = job.get("seniority")
                item["salary_range"] = job.get("salary_range_text")
                item["required_skills"] = job.get("required_skills") or []
                item["preferred_skills"] = job.get("preferred_skills") or []
                item["job_summary"] = job.get("job_summary")
                item["ai_status"] = job.get("ai_status")
                if not item.get("company_name"):
                    item["company_name"] = job.get("company_name")
                if not item.get("job_url"):
                    item["job_url"] = job.get("url")
                if not item.get("portal_name"):
                    item["portal_name"] = job.get("portal_name") or job.get("source")
        else:
            for item in items:
                item.setdefault("required_skills", [])
        return PageResult(
            items=items,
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

    async def get_detection_settings(self, user_id: str) -> dict[str, Any]:
        row = await self._session.scalar(
            select(JaDetectionSettingsRow).where(JaDetectionSettingsRow.user_id == user_id)
        )
        if row is None:
            return dict(DEFAULT_DETECTION_CONFIG)
        merged = {**DEFAULT_DETECTION_CONFIG, **dict(row.config or {})}
        raw_weights = merged.get("weights")
        merged["weights"] = {
            **DEFAULT_WEIGHTS,
            **(raw_weights if isinstance(raw_weights, dict) else {}),
        }
        return merged

    async def save_detection_settings(self, user_id: str, config: dict[str, Any]) -> dict[str, Any]:
        row = await self._session.scalar(
            select(JaDetectionSettingsRow).where(JaDetectionSettingsRow.user_id == user_id)
        )
        current = await self.get_detection_settings(user_id)
        merged = {**current, **config}
        if isinstance(config.get("weights"), dict):
            merged["weights"] = {**current["weights"], **config["weights"]}
        if row is None:
            row = JaDetectionSettingsRow(user_id=user_id, config=merged)
            self._session.add(row)
        else:
            row.config = merged
            flag_modified(row, "config")
        await self._session.flush()
        return merged

    async def get_browser_event_by_key(
        self, user_id: str, idempotency_key: str
    ) -> dict[str, Any] | None:
        row = await self._session.scalar(
            select(JaBrowserEventRow).where(
                JaBrowserEventRow.user_id == user_id,
                JaBrowserEventRow.idempotency_key == idempotency_key,
            )
        )
        return _row_dict(row) if row else None

    async def create_browser_event(self, user_id: str, data: dict[str, Any]) -> dict[str, Any]:
        row = JaBrowserEventRow(user_id=user_id, **_assignable(JaBrowserEventRow, data))
        self._session.add(row)
        await self._session.flush()
        return _row_dict(row)

    async def get_stage_progress(self, user_id: str, client_session_id: str) -> dict[str, Any] | None:
        row = await self._session.scalar(
            select(JaStageProgressRow).where(
                JaStageProgressRow.user_id == user_id,
                JaStageProgressRow.client_session_id == client_session_id,
            )
        )
        return _row_dict(row) if row else None

    async def upsert_stage_progress(
        self, user_id: str, client_session_id: str, *, highest_stage: int, last_seq: int
    ) -> dict[str, Any]:
        row = await self._session.scalar(
            select(JaStageProgressRow).where(
                JaStageProgressRow.user_id == user_id,
                JaStageProgressRow.client_session_id == client_session_id,
            )
        )
        if row is None:
            row = JaStageProgressRow(
                user_id=user_id,
                client_session_id=client_session_id,
                highest_stage=highest_stage,
                last_seq=last_seq,
            )
            self._session.add(row)
        else:
            row.highest_stage = highest_stage
            row.last_seq = last_seq
        await self._session.flush()
        return _row_dict(row)

    async def list_review_candidates(
        self, user_id: str, *, review_state: str | None = "pending", limit: int = 100
    ) -> list[dict[str, Any]]:
        stmt = owned(JaCaptureCandidateRow, user_id)
        if review_state:
            stmt = stmt.where(JaCaptureCandidateRow.review_state == review_state)
        rows = (
            await self._session.scalars(
                stmt.order_by(JaCaptureCandidateRow.created_at.desc()).limit(limit)
            )
        ).all()
        return [_row_dict(row) for row in rows]

    async def create_interview_if_new(
        self,
        user_id: str,
        application_id: str,
        *,
        kind: str,
        scheduled_at: datetime | None,
        prep_notes: str | None = None,
    ) -> dict[str, Any]:
        existing = (
            await self._session.scalars(
                select(JaInterviewRow).where(
                    JaInterviewRow.user_id == user_id,
                    JaInterviewRow.application_id == application_id,
                    JaInterviewRow.deleted_at.is_(None),
                )
            )
        ).all()
        for item in existing:
            if item.kind == kind and item.scheduled_at == scheduled_at:
                return _row_dict(item)
        row = JaInterviewRow(
            user_id=user_id,
            application_id=application_id,
            round=len(existing) + 1,
            kind=kind,
            scheduled_at=scheduled_at,
            prep_notes=prep_notes,
        )
        self._session.add(row)
        await self._session.flush()
        return _row_dict(row)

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
        cutoff = utcnow() - timedelta(days=30)
        rows = await self._session.execute(
            select(JaApplicationRow.id).where(
                JaApplicationRow.deleted_at.is_(None),
                JaApplicationRow.status.in_(("applied", "confirmed")),
                JaApplicationRow.updated_at <= cutoff,
            )
        )
        return [str(item) for item in rows.scalars()]

    async def dashboard_overview(self, user_id: str) -> dict[str, Any]:
        summary = await self.analytics_summary(user_id)
        stats = (
            await self._session.scalars(
                select(JaStatsDailyRow)
                .where(JaStatsDailyRow.user_id == user_id)
                .order_by(JaStatsDailyRow.day.desc())
                .limit(30)
            )
        ).all()
        series = [{"day": row.day, **row.metrics} for row in stats]
        return {
            "period": "30d",
            "kpis": summary["kpis"],
            "by_status": summary["by_status"],
            "by_portal": summary["by_portal"],
            "recent_applications": summary["recent_applications"],
            "recent_events": summary["recent_events"],
            "upcoming_interviews": summary["upcoming_interviews"],
            "pending_assessments": summary["pending_assessments"],
            "pending_reviews": summary["pending_reviews"],
            "series": series,
            "placeholders": not series,
        }

    async def analytics_summary(self, user_id: str) -> dict[str, Any]:
        apps = (
            await self._session.scalars(
                select(JaApplicationRow)
                .where(
                    JaApplicationRow.user_id == user_id,
                    JaApplicationRow.deleted_at.is_(None),
                )
                .order_by(JaApplicationRow.updated_at.desc())
            )
        ).all()
        now = utcnow()
        month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)

        by_status: dict[str, int] = {}
        by_portal: dict[str, int] = {}
        this_month = 0
        confirmed = 0
        interviews_apps = 0
        offers = 0
        rejections = 0
        pending_responses = 0
        responded = 0
        submitted_total = 0

        for app in apps:
            by_status[app.status] = by_status.get(app.status, 0) + 1
            portal = app.portal_name or app.source or "Manual"
            by_portal[portal] = by_portal.get(portal, 0) + 1

            ref_time = app.applied_at or app.created_at
            if ref_time >= month_start:
                this_month += 1
            if app.status == "confirmed" or app.email_confirmation_status == "confirmed":
                confirmed += 1
            if app.status in ("interview_scheduled", "interviewing"):
                interviews_apps += 1
            if app.status in ("offer", "accepted"):
                offers += 1
            if app.status == "rejected":
                rejections += 1
            if app.status != "saved":
                submitted_total += 1
            if app.status in ("applied", "confirmed"):
                pending_responses += 1
            if app.status in (
                "screening",
                "assessment",
                "interview_scheduled",
                "interviewing",
                "offer",
                "accepted",
                "rejected",
            ):
                responded += 1

        interviews_rows = (
            await self._session.scalars(
                select(JaInterviewRow)
                .where(
                    JaInterviewRow.user_id == user_id,
                    JaInterviewRow.deleted_at.is_(None),
                )
                .order_by(JaInterviewRow.scheduled_at.asc())
            )
        ).all()
        upcoming_interviews = [
            _row_dict(iv)
            for iv in interviews_rows
            if iv.scheduled_at is None or iv.scheduled_at >= now - timedelta(hours=2)
        ][:10]

        recent_events = [
            _row_dict(ev)
            for ev in (
                await self._session.scalars(
                    select(JaApplicationEventRow)
                    .where(JaApplicationEventRow.user_id == user_id)
                    .order_by(JaApplicationEventRow.created_at.desc())
                    .limit(15)
                )
            ).all()
        ]

        pending_reviews = int(
            await self._session.scalar(
                select(func.count())
                .select_from(JaCaptureCandidateRow)
                .where(
                    JaCaptureCandidateRow.user_id == user_id,
                    JaCaptureCandidateRow.deleted_at.is_(None),
                    JaCaptureCandidateRow.review_state == "pending",
                )
            )
            or 0
        )

        active = sum(
            1
            for app in apps
            if not app.archived and app.status not in ("rejected", "withdrawn", "ghosted")
        )
        response_rate = (
            round((responded / submitted_total) * 100.0, 1) if submitted_total > 0 else None
        )

        return {
            "kpis": {
                "applications_total": len(apps),
                "applications_this_month": this_month,
                "applications_active": active,
                "confirmed_applications": confirmed,
                "interviews_scheduled": max(len(interviews_rows), interviews_apps),
                "offers": offers,
                "rejections": rejections,
                "pending_responses": pending_responses,
                "response_rate": response_rate,
            },
            "by_status": by_status,
            "by_portal": by_portal,
            "recent_applications": [_row_dict(a) for a in apps[:8]],
            "recent_events": recent_events,
            "upcoming_interviews": upcoming_interviews,
            "pending_assessments": [_row_dict(a) for a in apps if a.status == "assessment"][:8],
            "pending_reviews": pending_reviews,
        }

    async def rollup_daily_stats_all_users(self) -> int:
        day = utcnow().strftime("%Y-%m-%d")
        user_ids = list(
            (
                await self._session.scalars(
                    select(JaApplicationRow.user_id)
                    .where(JaApplicationRow.deleted_at.is_(None))
                    .distinct()
                )
            ).all()
        )
        rolled = 0
        for uid in user_ids:
            summary = await self.analytics_summary(uid)
            metrics = {
                "applications": summary["kpis"]["applications_total"],
                "confirmed": summary["kpis"]["confirmed_applications"],
                "interviews": summary["kpis"]["interviews_scheduled"],
                "offers": summary["kpis"]["offers"],
                "rejections": summary["kpis"]["rejections"],
            }
            existing = await self._session.scalar(
                select(JaStatsDailyRow).where(
                    JaStatsDailyRow.user_id == uid,
                    JaStatsDailyRow.day == day,
                )
            )
            if existing is None:
                self._session.add(JaStatsDailyRow(user_id=uid, day=day, metrics=metrics))
            else:
                existing.metrics = metrics
                flag_modified(existing, "metrics")
            rolled += 1
        await self._session.flush()
        return rolled

    async def get_full_profile(self, user_id: str) -> dict[str, Any]:
        row = (
            await self._session.execute(select(JaProfileRow).where(JaProfileRow.user_id == user_id))
        ).scalar_one_or_none()
        if row is None:
            row = JaProfileRow(user_id=user_id)
            self._session.add(row)
            await self._session.flush()

        exps = (
            await self._session.scalars(
                select(JaProfileExperienceRow)
                .where(
                    JaProfileExperienceRow.user_id == user_id,
                    JaProfileExperienceRow.profile_id == row.id,
                )
                .order_by(JaProfileExperienceRow.sort_order.asc())
            )
        ).all()
        edus = (
            await self._session.scalars(
                select(JaProfileEducationRow)
                .where(
                    JaProfileEducationRow.user_id == user_id,
                    JaProfileEducationRow.profile_id == row.id,
                )
                .order_by(JaProfileEducationRow.sort_order.asc())
            )
        ).all()
        skills = (
            await self._session.scalars(
                select(JaProfileSkillRow)
                .where(
                    JaProfileSkillRow.user_id == user_id,
                    JaProfileSkillRow.profile_id == row.id,
                )
                .order_by(JaProfileSkillRow.sort_order.asc())
            )
        ).all()
        data = _row_dict(row)
        data["experiences"] = [_row_dict(item) for item in exps]
        data["educations"] = [_row_dict(item) for item in edus]
        data["skills"] = [_row_dict(item) for item in skills]
        return data

    async def update_full_profile(self, user_id: str, data: dict[str, Any]) -> dict[str, Any]:
        row = (
            await self._session.execute(select(JaProfileRow).where(JaProfileRow.user_id == user_id))
        ).scalar_one_or_none()
        if row is None:
            row = JaProfileRow(user_id=user_id)
            self._session.add(row)
            await self._session.flush()

        for key, value in _assignable(JaProfileRow, data).items():
            setattr(row, key, value)
            if key == "extra":
                flag_modified(row, "extra")

        if isinstance(data.get("experiences"), list):
            await self._session.execute(
                delete(JaProfileExperienceRow).where(
                    JaProfileExperienceRow.user_id == user_id,
                    JaProfileExperienceRow.profile_id == row.id,
                )
            )
            for idx, item in enumerate(data["experiences"][:30]):
                if not isinstance(item, dict):
                    continue
                company = str(item.get("company") or "").strip()
                title = str(item.get("title") or "").strip()
                if not company and not title:
                    continue
                self._session.add(
                    JaProfileExperienceRow(
                        id=new_id(),
                        user_id=user_id,
                        profile_id=row.id,
                        company=(company or "Unknown")[:160],
                        title=(title or "Role")[:160],
                        location=str(item["location"])[:160] if item.get("location") else None,
                        started_on=str(item["started_on"])[:16] if item.get("started_on") else None,
                        ended_on=str(item["ended_on"])[:16] if item.get("ended_on") else None,
                        description=str(item["description"]) if item.get("description") else None,
                        sort_order=idx,
                    )
                )

        if isinstance(data.get("educations"), list):
            await self._session.execute(
                delete(JaProfileEducationRow).where(
                    JaProfileEducationRow.user_id == user_id,
                    JaProfileEducationRow.profile_id == row.id,
                )
            )
            for idx, item in enumerate(data["educations"][:15]):
                if not isinstance(item, dict):
                    continue
                school = str(item.get("school") or "").strip()
                if not school:
                    continue
                self._session.add(
                    JaProfileEducationRow(
                        id=new_id(),
                        user_id=user_id,
                        profile_id=row.id,
                        school=school[:160],
                        degree=str(item["degree"])[:120] if item.get("degree") else None,
                        field=str(item["field"])[:120] if item.get("field") else None,
                        started_on=str(item["started_on"])[:16] if item.get("started_on") else None,
                        ended_on=str(item["ended_on"])[:16] if item.get("ended_on") else None,
                        sort_order=idx,
                    )
                )

        if isinstance(data.get("skills"), list):
            await self._session.execute(
                delete(JaProfileSkillRow).where(
                    JaProfileSkillRow.user_id == user_id,
                    JaProfileSkillRow.profile_id == row.id,
                )
            )
            for idx, item in enumerate(data["skills"][:80]):
                if isinstance(item, str):
                    name = item.strip()
                    if not name:
                        continue
                    self._session.add(
                        JaProfileSkillRow(
                            id=new_id(),
                            user_id=user_id,
                            profile_id=row.id,
                            name=name[:120],
                            sort_order=idx,
                        )
                    )
                elif isinstance(item, dict):
                    name = str(item.get("name") or "").strip()
                    if not name:
                        continue
                    self._session.add(
                        JaProfileSkillRow(
                            id=new_id(),
                            user_id=user_id,
                            profile_id=row.id,
                            name=name[:120],
                            level=str(item["level"])[:32] if item.get("level") else None,
                            years=int(item["years"]) if item.get("years") is not None else None,
                            category=str(item["category"])[:80] if item.get("category") else None,
                            sort_order=idx,
                        )
                    )

        await self._session.flush()
        return await self.get_full_profile(user_id)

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
    ) -> dict[str, Any]:
        existing_count = int(
            await self._session.scalar(
                select(func.count())
                .select_from(JaResumeRow)
                .where(JaResumeRow.user_id == user_id, JaResumeRow.deleted_at.is_(None))
            )
            or 0
        )
        make_default = is_default or existing_count == 0
        if make_default:
            await self._session.execute(
                update(JaResumeRow)
                .where(JaResumeRow.user_id == user_id, JaResumeRow.deleted_at.is_(None))
                .values(is_default=False)
            )

        resume = JaResumeRow(
            user_id=user_id,
            label=label[:120],
            parsed=dict(version_data.get("structured_profile") or {}),
            is_default=make_default,
            parse_status=parse_status,
            source_filename=source_filename,
            mime_type=mime_type,
        )
        self._session.add(resume)
        await self._session.flush()

        ver = JaResumeVersionRow(
            user_id=user_id,
            resume_id=resume.id,
            version_number=1,
            parent_version_id=None,
            storage_key=version_data.get("storage_key"),
            original_filename=version_data.get("original_filename"),
            mime_type=version_data.get("mime_type"),
            file_size_bytes=version_data.get("file_size_bytes"),
            sha256_hash=version_data.get("sha256_hash"),
            raw_text=version_data.get("raw_text"),
            structured_profile=dict(version_data.get("structured_profile") or {}),
            readability_report=dict(version_data.get("readability_report") or {}),
            source_kind=str(version_data.get("source_kind") or "uploaded"),
            tailored_for_job_id=version_data.get("tailored_for_job_id"),
            is_active=True,
        )
        self._session.add(ver)
        await self._session.flush()
        resume.active_version_id = ver.id
        if make_default:
            profile_row = (
                await self._session.execute(
                    select(JaProfileRow).where(JaProfileRow.user_id == user_id)
                )
            ).scalar_one_or_none()
            if profile_row is not None:
                profile_row.default_resume_id = resume.id
        await self._session.flush()
        detail = await self.get_resume_detail(user_id, resume.id)
        return detail or _row_dict(resume)

    async def add_resume_version(
        self,
        user_id: str,
        resume_id: str,
        *,
        version_data: dict[str, Any],
        set_active: bool = True,
        parse_status: str | None = None,
    ) -> dict[str, Any]:
        resume = await get_owned(self._session, JaResumeRow, user_id, resume_id)
        if resume is None:
            raise NotFound("resume")
        max_ver = int(
            await self._session.scalar(
                select(func.coalesce(func.max(JaResumeVersionRow.version_number), 0)).where(
                    JaResumeVersionRow.resume_id == resume_id,
                    JaResumeVersionRow.user_id == user_id,
                )
            )
            or 0
        )
        if set_active:
            await self._session.execute(
                update(JaResumeVersionRow)
                .where(
                    JaResumeVersionRow.resume_id == resume_id,
                    JaResumeVersionRow.user_id == user_id,
                )
                .values(is_active=False)
            )
        ver = JaResumeVersionRow(
            user_id=user_id,
            resume_id=resume_id,
            version_number=max_ver + 1,
            parent_version_id=version_data.get("parent_version_id") or resume.active_version_id,
            storage_key=version_data.get("storage_key"),
            original_filename=version_data.get("original_filename") or resume.source_filename,
            mime_type=version_data.get("mime_type") or resume.mime_type,
            file_size_bytes=version_data.get("file_size_bytes"),
            sha256_hash=version_data.get("sha256_hash"),
            raw_text=version_data.get("raw_text"),
            structured_profile=dict(version_data.get("structured_profile") or {}),
            readability_report=dict(version_data.get("readability_report") or {}),
            source_kind=str(version_data.get("source_kind") or "edited"),
            tailored_for_job_id=version_data.get("tailored_for_job_id"),
            is_active=set_active,
        )
        self._session.add(ver)
        await self._session.flush()
        if set_active:
            resume.active_version_id = ver.id
            resume.parsed = dict(ver.structured_profile)
            flag_modified(resume, "parsed")
        if parse_status:
            resume.parse_status = parse_status
        await self._session.flush()
        return _row_dict(ver)

    async def list_resumes_detailed(self, user_id: str) -> list[dict[str, Any]]:
        rows = (
            await self._session.scalars(
                owned(JaResumeRow, user_id).order_by(
                    JaResumeRow.is_default.desc(), JaResumeRow.created_at.desc()
                )
            )
        ).all()
        out: list[dict[str, Any]] = []
        for row in rows:
            detail = await self._hydrate_resume(user_id, row)
            out.append(detail)
        return out

    async def _hydrate_resume(self, user_id: str, row: JaResumeRow) -> dict[str, Any]:
        versions = (
            await self._session.scalars(
                select(JaResumeVersionRow)
                .where(
                    JaResumeVersionRow.user_id == user_id,
                    JaResumeVersionRow.resume_id == row.id,
                )
                .order_by(JaResumeVersionRow.version_number.desc())
            )
        ).all()
        active_ver = next((v for v in versions if v.id == row.active_version_id), None)
        if active_ver is None and versions:
            active_ver = versions[0]
        data = _row_dict(row)
        data["version_count"] = len(versions)
        data["active_version"] = _row_dict(active_ver) if active_ver is not None else None
        data["versions"] = [
            {
                "id": v.id,
                "resume_id": v.resume_id,
                "version_number": v.version_number,
                "parent_version_id": v.parent_version_id,
                "original_filename": v.original_filename,
                "mime_type": v.mime_type,
                "file_size_bytes": v.file_size_bytes,
                "source_kind": v.source_kind,
                "tailored_for_job_id": v.tailored_for_job_id,
                "is_active": v.is_active,
                "readability_score": (v.readability_report or {}).get("readability_score"),
                "created_at": v.created_at,
            }
            for v in versions
        ]
        return data

    async def get_resume_detail(self, user_id: str, resume_id: str) -> dict[str, Any] | None:
        row = await get_owned(self._session, JaResumeRow, user_id, resume_id)
        if row is None:
            return None
        return await self._hydrate_resume(user_id, row)

    async def get_default_resume_detail(self, user_id: str) -> dict[str, Any] | None:
        row = await self._session.scalar(
            owned(JaResumeRow, user_id)
            .order_by(JaResumeRow.is_default.desc(), JaResumeRow.updated_at.desc())
            .limit(1)
        )
        if row is None:
            return None
        return await self._hydrate_resume(user_id, row)

    async def list_resume_versions(self, user_id: str, resume_id: str) -> list[dict[str, Any]]:
        rows = (
            await self._session.scalars(
                select(JaResumeVersionRow)
                .where(
                    JaResumeVersionRow.user_id == user_id,
                    JaResumeVersionRow.resume_id == resume_id,
                )
                .order_by(JaResumeVersionRow.version_number.desc())
            )
        ).all()
        return [_row_dict(r) for r in rows]

    async def get_resume_version(
        self, user_id: str, resume_id: str, version_id: str
    ) -> dict[str, Any] | None:
        row = await self._session.scalar(
            select(JaResumeVersionRow).where(
                JaResumeVersionRow.user_id == user_id,
                JaResumeVersionRow.resume_id == resume_id,
                JaResumeVersionRow.id == version_id,
            )
        )
        return _row_dict(row) if row is not None else None

    async def set_default_resume(self, user_id: str, resume_id: str) -> dict[str, Any]:
        row = await get_owned(self._session, JaResumeRow, user_id, resume_id)
        if row is None:
            raise NotFound("resume")
        await self._session.execute(
            update(JaResumeRow)
            .where(JaResumeRow.user_id == user_id, JaResumeRow.deleted_at.is_(None))
            .values(is_default=False)
        )
        row.is_default = True
        profile_row = (
            await self._session.execute(select(JaProfileRow).where(JaProfileRow.user_id == user_id))
        ).scalar_one_or_none()
        if profile_row is not None:
            profile_row.default_resume_id = row.id
        await self._session.flush()
        return await self._hydrate_resume(user_id, row)

    async def get_cached_match(
        self,
        user_id: str,
        *,
        resume_version_id: str,
        job_content_hash: str,
        config_version: str,
        model_version: str,
    ) -> dict[str, Any] | None:
        row = await self._session.scalar(
            select(JaJobMatchAnalysisRow)
            .where(
                JaJobMatchAnalysisRow.user_id == user_id,
                JaJobMatchAnalysisRow.resume_version_id == resume_version_id,
                JaJobMatchAnalysisRow.job_content_hash == job_content_hash,
                JaJobMatchAnalysisRow.config_version == config_version,
                JaJobMatchAnalysisRow.model_version == model_version,
            )
            .order_by(JaJobMatchAnalysisRow.analyzed_at.desc())
            .limit(1)
        )
        return _row_dict(row) if row is not None else None

    async def save_match_analysis(self, user_id: str, data: dict[str, Any]) -> dict[str, Any]:
        fields = _assignable(JaJobMatchAnalysisRow, data)
        fields.setdefault("analyzed_at", utcnow())
        row = JaJobMatchAnalysisRow(user_id=user_id, **fields)
        self._session.add(row)
        await self._session.flush()
        return _row_dict(row)

    async def get_latest_match_for_job(
        self, user_id: str, job_ref_id: str, *, resume_id: str | None = None
    ) -> dict[str, Any] | None:
        stmt = select(JaJobMatchAnalysisRow).where(
            JaJobMatchAnalysisRow.user_id == user_id,
            JaJobMatchAnalysisRow.job_ref_id == job_ref_id,
        )
        if resume_id:
            stmt = stmt.where(JaJobMatchAnalysisRow.resume_id == resume_id)
        row = await self._session.scalar(
            stmt.order_by(JaJobMatchAnalysisRow.analyzed_at.desc()).limit(1)
        )
        return _row_dict(row) if row is not None else None

    async def get_cached_ats(
        self,
        user_id: str,
        *,
        resume_version_id: str,
        job_content_hash: str,
        config_version: str,
        model_version: str,
    ) -> dict[str, Any] | None:
        row = await self._session.scalar(
            select(JaAtsAnalysisRow)
            .where(
                JaAtsAnalysisRow.user_id == user_id,
                JaAtsAnalysisRow.resume_version_id == resume_version_id,
                JaAtsAnalysisRow.job_content_hash == job_content_hash,
                JaAtsAnalysisRow.config_version == config_version,
                JaAtsAnalysisRow.model_version == model_version,
            )
            .order_by(JaAtsAnalysisRow.analyzed_at.desc())
            .limit(1)
        )
        return _row_dict(row) if row is not None else None

    async def save_ats_analysis(self, user_id: str, data: dict[str, Any]) -> dict[str, Any]:
        fields = _assignable(JaAtsAnalysisRow, data)
        fields.setdefault("analyzed_at", utcnow())
        row = JaAtsAnalysisRow(user_id=user_id, **fields)
        self._session.add(row)
        await self._session.flush()
        return _row_dict(row)

    async def create_improvement(self, user_id: str, data: dict[str, Any]) -> dict[str, Any]:
        fields = _assignable(JaResumeImprovementRow, data)
        row = JaResumeImprovementRow(user_id=user_id, **fields)
        self._session.add(row)
        await self._session.flush()
        return _row_dict(row)

    async def get_improvement(self, user_id: str, improvement_id: str) -> dict[str, Any] | None:
        row = await self._session.scalar(
            select(JaResumeImprovementRow).where(
                JaResumeImprovementRow.user_id == user_id,
                JaResumeImprovementRow.id == improvement_id,
            )
        )
        return _row_dict(row) if row is not None else None

    async def update_improvement(
        self, user_id: str, improvement_id: str, data: dict[str, Any]
    ) -> dict[str, Any] | None:
        row = await self._session.scalar(
            select(JaResumeImprovementRow).where(
                JaResumeImprovementRow.user_id == user_id,
                JaResumeImprovementRow.id == improvement_id,
            )
        )
        if row is None:
            return None
        for key, value in _assignable(JaResumeImprovementRow, data).items():
            setattr(row, key, value)
            if key == "suggestions":
                flag_modified(row, "suggestions")
        await self._session.flush()
        return _row_dict(row)

    async def list_improvements(
        self, user_id: str, *, resume_id: str | None = None, job_ref_id: str | None = None
    ) -> list[dict[str, Any]]:
        stmt = select(JaResumeImprovementRow).where(JaResumeImprovementRow.user_id == user_id)
        if resume_id:
            stmt = stmt.where(JaResumeImprovementRow.resume_id == resume_id)
        if job_ref_id:
            stmt = stmt.where(JaResumeImprovementRow.job_ref_id == job_ref_id)
        rows = (
            await self._session.scalars(stmt.order_by(JaResumeImprovementRow.created_at.desc()))
        ).all()
        return [_row_dict(r) for r in rows]

    async def upsert_detection_session(self, user_id: str, data: dict[str, Any]) -> dict[str, Any]:
        client_id = str(data.get("client_session_id") or "").strip()[:80]
        if not client_id:
            raise ValueError("client_session_id is required")
        row = await self._session.scalar(
            select(JaDetectionSessionRow).where(
                JaDetectionSessionRow.user_id == user_id,
                JaDetectionSessionRow.deleted_at.is_(None),
                JaDetectionSessionRow.client_session_id == client_id,
            )
        )
        assignable = _assignable(JaDetectionSessionRow, data)
        if row is None:
            row = JaDetectionSessionRow(user_id=user_id, **assignable)
            self._session.add(row)
        else:
            for key, value in assignable.items():
                setattr(row, key, value)
        await self._session.flush()
        return _row_dict(row)

    async def get_detection_session(
        self, user_id: str, session_id: str
    ) -> dict[str, Any] | None:
        row = await get_owned(self._session, JaDetectionSessionRow, user_id, session_id)
        if row is None:
            row = await self._session.scalar(
                select(JaDetectionSessionRow).where(
                    JaDetectionSessionRow.user_id == user_id,
                    JaDetectionSessionRow.deleted_at.is_(None),
                    JaDetectionSessionRow.client_session_id == session_id,
                )
            )
        return _row_dict(row) if row else None

    async def list_detection_sessions(
        self, user_id: str, *, application_id: str | None = None, limit: int = 50
    ) -> list[dict[str, Any]]:
        stmt = owned(JaDetectionSessionRow, user_id)
        if application_id:
            stmt = stmt.where(JaDetectionSessionRow.application_id == application_id)
        rows = (
            await self._session.scalars(
                stmt.order_by(JaDetectionSessionRow.updated_at.desc()).limit(limit)
            )
        ).all()
        return [_row_dict(row) for row in rows]

    async def list_application_timeline(
        self, user_id: str, application_id: str
    ) -> list[dict[str, Any]]:
        events = (
            await self._session.scalars(
                select(JaApplicationEventRow)
                .where(
                    JaApplicationEventRow.user_id == user_id,
                    JaApplicationEventRow.application_id == application_id,
                )
                .order_by(JaApplicationEventRow.created_at.asc())
            )
        ).all()
        browser = (
            await self._session.scalars(
                select(JaBrowserEventRow)
                .where(
                    JaBrowserEventRow.user_id == user_id,
                    JaBrowserEventRow.application_id == application_id,
                )
                .order_by(JaBrowserEventRow.created_at.asc())
            )
        ).all()
        items: list[dict[str, Any]] = []
        for row in events:
            items.append(
                {
                    "source": "application_event",
                    "kind": row.kind,
                    "created_at": row.created_at,
                    "payload": dict(row.payload or {}),
                    "confidence": row.confidence,
                }
            )
        for browser_row in browser:
            items.append(
                {
                    "source": "browser_event",
                    "kind": browser_row.event_type,
                    "created_at": browser_row.created_at,
                    "stage": browser_row.stage,
                    "evidence": dict(browser_row.evidence or {}),
                    "url": browser_row.url,
                    "confidence": browser_row.confidence_overall,
                }
            )
        items.sort(key=lambda item: item["created_at"] or utcnow())
        return items

    async def create_email_verification_task(
        self, user_id: str, data: dict[str, Any]
    ) -> dict[str, Any]:
        existing = await self._session.scalar(
            select(JaEmailVerificationTaskRow).where(
                JaEmailVerificationTaskRow.user_id == user_id,
                JaEmailVerificationTaskRow.deleted_at.is_(None),
                JaEmailVerificationTaskRow.application_id == data["application_id"],
                JaEmailVerificationTaskRow.status.in_(("pending", "running")),
            )
        )
        if existing is not None:
            return _row_dict(existing)
        row = JaEmailVerificationTaskRow(
            user_id=user_id, **_assignable(JaEmailVerificationTaskRow, data)
        )
        self._session.add(row)
        await self._session.flush()
        return _row_dict(row)

    async def get_email_verification_task(
        self, user_id: str, task_id: str
    ) -> dict[str, Any] | None:
        row = await get_owned(self._session, JaEmailVerificationTaskRow, user_id, task_id)
        return _row_dict(row) if row else None

    async def list_due_email_verification_tasks(
        self, *, before: datetime, limit: int = 20
    ) -> list[dict[str, Any]]:
        rows = (
            await self._session.scalars(
                select(JaEmailVerificationTaskRow)
                .where(
                    JaEmailVerificationTaskRow.deleted_at.is_(None),
                    JaEmailVerificationTaskRow.status == "pending",
                    JaEmailVerificationTaskRow.next_run_at.is_not(None),
                    JaEmailVerificationTaskRow.next_run_at <= before,
                )
                .order_by(JaEmailVerificationTaskRow.next_run_at.asc())
                .limit(limit)
            )
        ).all()
        return [_row_dict(row) for row in rows]

    async def update_email_verification_task(
        self, user_id: str, task_id: str, data: dict[str, Any]
    ) -> dict[str, Any] | None:
        row = await get_owned(self._session, JaEmailVerificationTaskRow, user_id, task_id)
        if row is None:
            return None
        for key, value in _assignable(JaEmailVerificationTaskRow, data).items():
            setattr(row, key, value)
        await self._session.flush()
        return _row_dict(row)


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
    allowed = {attr.key for attr in model.__mapper__.column_attrs if attr.key not in blocked}
    mapped = dict(data)
    if "meta" in mapped and "metadata" in allowed:
        mapped["metadata"] = mapped.pop("meta")
    return {key: value for key, value in mapped.items() if key in allowed}
