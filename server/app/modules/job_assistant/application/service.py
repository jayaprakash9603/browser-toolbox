from __future__ import annotations

from contextlib import suppress
from datetime import timedelta
from typing import Any

from app.core.clock import utcnow
from app.core.events.model import DomainEvent
from app.core.events.realtime import RealtimeBroker
from app.core.ports import NotFound, UowFactory
from app.core.query import CollectionQuery, PageResult
from app.modules.job_assistant.api import (
    APPLICATION_CHANGED_EVENT,
    JA_REPO,
    STATUS_EVENT,
    ApplicationSnapshot,
)
from app.modules.job_assistant.application.ports import ApplicationRecord, JobRecord
from app.modules.job_assistant.domain.applications import InvalidTransition
from app.modules.job_assistant.domain.dedupe import (
    canonicalize_url,
    compute_dedupe_fingerprint,
    extract_domain,
)
from app.modules.job_assistant.domain.detection import email_retry_delays_minutes


class JobAssistantService:
    def __init__(self, uow: UowFactory, realtime: RealtimeBroker | None = None) -> None:
        self._uow = uow
        self._realtime = realtime

    async def _publish(self, user_id: str, event_type: str, data: dict[str, Any]) -> None:
        if self._realtime is None:
            return
        await self._realtime.publish(event_type, data, user_id=user_id)

    async def create_job(self, user_id: str, data: dict[str, Any]) -> JobRecord:
        async with self._uow() as work:
            job = await work.repo(JA_REPO).create_job(user_id, data)
            await work.commit()
        return job

    async def get_job(self, user_id: str, job_id: str) -> dict[str, Any]:
        async with self._uow() as work:
            job = await work.repo(JA_REPO).get_job_dict(user_id, job_id)
        if job is None:
            raise NotFound("job")
        return job

    async def create_application(self, user_id: str, data: dict[str, Any]) -> ApplicationRecord:
        async with self._uow() as work:
            app = await work.repo(JA_REPO).create_application(user_id, data)
            work.collect(
                DomainEvent(
                    name=APPLICATION_CHANGED_EVENT,
                    user_id=user_id,
                    payload={"application_id": app.id, "status": app.status, "action": "created"},
                )
            )
            await work.commit()
        return app

    async def get_application(self, user_id: str, application_id: str) -> ApplicationRecord:
        async with self._uow() as work:
            app = await work.repo(JA_REPO).get_application(user_id, application_id)
        if app is None:
            raise NotFound("application")
        return app

    async def get_application_detail(self, user_id: str, application_id: str) -> dict[str, Any]:
        async with self._uow() as work:
            detail = await work.repo(JA_REPO).get_application_detail(user_id, application_id)
        if detail is None:
            raise NotFound("application")
        return detail

    async def update_application(
        self, user_id: str, application_id: str, data: dict[str, Any]
    ) -> dict[str, Any]:
        patch = dict(data)
        if "status" in patch:
            patch["manual_status_override"] = True
        async with self._uow() as work:
            repo = work.repo(JA_REPO)
            before = await repo.get_application(user_id, application_id)
            if before is None:
                raise NotFound("application")
            updated = await repo.update_application(user_id, application_id, patch)
            if updated is None:
                raise NotFound("application")
            if "status" in patch and patch["status"] != before.status:
                await repo.record_application_event(
                    user_id,
                    application_id,
                    kind="status_change",
                    actor="user",
                    payload={"from_status": before.status, "to_status": patch["status"]},
                )
            elif "notes" in patch:
                await repo.record_application_event(
                    user_id,
                    application_id,
                    kind="note_updated",
                    actor="user",
                    payload={"notes_length": len(str(patch.get("notes") or ""))},
                )
            work.collect(
                DomainEvent(
                    name=APPLICATION_CHANGED_EVENT,
                    user_id=user_id,
                    payload={
                        "application_id": application_id,
                        "status": str(updated.get("status") or before.status),
                        "action": "updated",
                    },
                )
            )
            await work.commit()
        return updated

    async def delete_application(self, user_id: str, application_id: str) -> None:
        async with self._uow() as work:
            await work.repo(JA_REPO).delete_resource(user_id, "applications", application_id)
            work.collect(
                DomainEvent(
                    name=APPLICATION_CHANGED_EVENT,
                    user_id=user_id,
                    payload={"application_id": application_id, "action": "deleted"},
                )
            )
            await work.commit()

    async def transition_application(
        self,
        user_id: str,
        application_id: str,
        *,
        to_status: str,
        actor: str = "user",
        manual_override: bool = True,
    ) -> ApplicationRecord:
        try:
            async with self._uow() as work:
                repo = work.repo(JA_REPO)
                before = await repo.get_application(user_id, application_id)
                app = await repo.transition_application(
                    user_id,
                    application_id,
                    to_status=to_status,
                    actor=actor,
                    manual_override=manual_override,
                )
                if before is not None and before.status != app.status:
                    work.collect(
                        DomainEvent(
                            name=STATUS_EVENT,
                            user_id=user_id,
                            payload={
                                "application_id": application_id,
                                "from_status": before.status,
                                "to_status": app.status,
                            },
                        )
                    )
                    work.collect(
                        DomainEvent(
                            name=APPLICATION_CHANGED_EVENT,
                            user_id=user_id,
                            payload={
                                "application_id": application_id,
                                "status": app.status,
                                "action": "transitioned",
                            },
                        )
                    )
                await work.commit()
            return app
        except InvalidTransition:
            raise
        except NotFound:
            raise

    async def undo_application(self, user_id: str, application_id: str) -> ApplicationRecord:
        async with self._uow() as work:
            app = await work.repo(JA_REPO).undo_last_transition(user_id, application_id)
            work.collect(
                DomainEvent(
                    name=APPLICATION_CHANGED_EVENT,
                    user_id=user_id,
                    payload={
                        "application_id": application_id,
                        "status": app.status,
                        "action": "undone",
                    },
                )
            )
            await work.commit()
        return app

    async def list_jobs(self, user_id: str, query: CollectionQuery) -> PageResult[dict[str, Any]]:
        async with self._uow() as work:
            return await work.repo(JA_REPO).list_jobs(user_id, query)

    async def list_applications(
        self, user_id: str, query: CollectionQuery
    ) -> PageResult[dict[str, Any]]:
        async with self._uow() as work:
            return await work.repo(JA_REPO).list_applications(user_id, query)

    async def list_resource(
        self, user_id: str, resource: str, query: CollectionQuery
    ) -> PageResult[dict[str, Any]]:
        async with self._uow() as work:
            return await work.repo(JA_REPO).list_resource(user_id, resource, query)

    async def get_resource(self, user_id: str, resource: str, entity_id: str) -> dict[str, Any]:
        async with self._uow() as work:
            row = await work.repo(JA_REPO).get_resource(user_id, resource, entity_id)
        if row is None:
            raise NotFound(resource)
        return row

    async def create_resource(
        self, user_id: str, resource: str, data: dict[str, Any]
    ) -> dict[str, Any]:
        async with self._uow() as work:
            row = await work.repo(JA_REPO).create_resource(user_id, resource, data)
            await work.commit()
        return row

    async def update_resource(
        self, user_id: str, resource: str, entity_id: str, data: dict[str, Any]
    ) -> dict[str, Any]:
        async with self._uow() as work:
            row = await work.repo(JA_REPO).update_resource(user_id, resource, entity_id, data)
            await work.commit()
        return row

    async def delete_resource(self, user_id: str, resource: str, entity_id: str) -> None:
        async with self._uow() as work:
            await work.repo(JA_REPO).delete_resource(user_id, resource, entity_id)
            await work.commit()

    async def profile_autofill_memory(self, user_id: str) -> dict[str, Any]:
        async with self._uow() as work:
            return await work.repo(JA_REPO).profile_autofill_memory(user_id)

    async def get_profile(self, user_id: str) -> dict[str, Any]:
        async with self._uow() as work:
            profile = await work.repo(JA_REPO).get_full_profile(user_id)
            await work.commit()
        return profile

    async def update_profile(self, user_id: str, data: dict[str, Any]) -> dict[str, Any]:
        async with self._uow() as work:
            profile = await work.repo(JA_REPO).update_full_profile(user_id, data)
            await work.commit()
        return profile

    async def dashboard_overview(self, user_id: str) -> dict[str, Any]:
        async with self._uow() as work:
            return await work.repo(JA_REPO).dashboard_overview(user_id)

    # --- ApplicationLookupPort implementation (live DB queries, never stale embeddings) ---

    async def list_live_applications(
        self, user_id: str, *, limit: int = 500
    ) -> list[ApplicationSnapshot]:
        async with self._uow() as work:
            rows = await work.repo(JA_REPO).list_applications_enriched(user_id, limit=limit)
        out: list[ApplicationSnapshot] = []
        for item in rows:
            out.append(
                ApplicationSnapshot(
                    id=str(item["id"]),
                    job_id=item.get("job_id"),
                    status=str(item.get("status") or "saved"),
                    title=item.get("title") or item.get("job_title"),
                    company_name=item.get("company_name") or item.get("job_company_name"),
                    company_domain=item.get("company_domain"),
                    location=item.get("location") or item.get("job_location"),
                    job_url=item.get("job_url") or item.get("url"),
                    application_url=item.get("application_url"),
                    external_application_id=item.get("external_application_id"),
                    requisition_id=item.get("requisition_id"),
                    portal_name=item.get("portal_name"),
                    applied_at=item.get("applied_at"),
                    created_at=item.get("created_at"),
                )
            )
        return out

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
        extra_job_fields: dict[str, Any] | None = None,
        application_source: str | None = None,
    ) -> dict[str, Any]:
        canon = canonicalize_url(canonical_url or url)
        domain = extract_domain(canon)
        now = utcnow()
        app_source = (application_source or "discovery")[:40]
        result: dict[str, Any]
        async with self._uow() as work:
            repo = work.repo(JA_REPO)
            existing_job = await repo.find_job_by_canonical_url(user_id, canon) if canon else None
            if existing_job is not None:
                job_id = str(existing_job["id"])
            else:
                created_job = await repo.create_job(
                    user_id,
                    {
                        "title": title[:240],
                        "company_name": company_name[:160] if company_name else None,
                        "location": location[:160] if location else None,
                        "work_mode": work_mode[:32] if work_mode else None,
                        "employment_type": employment_type[:48] if employment_type else None,
                        "source": (source or app_source)[:40],
                        "external_id": external_id[:120] if external_id else None,
                        "url": url,
                        "canonical_url": canon,
                        "requisition_id": requisition_id[:120] if requisition_id else None,
                        "description_raw": description,
                        "description_clean": description,
                        "salary_range_text": salary_range[:120] if salary_range else None,
                        **(extra_job_fields or {}),
                    },
                )
                job_id = created_job.id

            # Avoid duplicate applications when an existing one matches canonical URL or job_id
            existing_apps = await repo.list_applications_enriched(user_id, limit=500)
            matched_app = next(
                (
                    a
                    for a in existing_apps
                    if (a.get("job_id") and a.get("job_id") == job_id)
                    or (canon and canonicalize_url(a.get("job_url")) == canon)
                    or (canon and canonicalize_url(a.get("application_url")) == canon)
                ),
                None,
            )
            if matched_app is not None:
                app_id = str(matched_app["id"])
                if status == "applied" and matched_app.get("status") == "saved":
                    await repo.update_application(
                        user_id,
                        app_id,
                        {
                            "status": "applied",
                            "applied_at": matched_app.get("applied_at") or now,
                            "manual_status_override": True,
                            "submission_status": "SUBMISSION_PENDING",
                            "email_confirmation_status": "pending",
                        },
                    )
                    work.collect(
                        DomainEvent(
                            name=APPLICATION_CHANGED_EVENT,
                            user_id=user_id,
                            payload={
                                "application_id": app_id,
                                "status": "applied",
                                "action": "updated",
                            },
                        )
                    )
                    await work.commit()
                    result = {
                        "application_id": app_id,
                        "job_id": job_id,
                        "status": "applied",
                        "already_existed": True,
                    }
                else:
                    result = {
                        "application_id": app_id,
                        "job_id": job_id,
                        "status": str(matched_app.get("status") or "saved"),
                        "already_existed": True,
                    }
            else:
                fingerprint = compute_dedupe_fingerprint(
                    company_name=company_name,
                    job_title=title,
                    canonical_url=canon,
                    requisition_id=requisition_id,
                    external_application_id=None,
                )
                created_app = await repo.create_application(
                    user_id,
                    {
                        "job_id": job_id,
                        "title": title[:240],
                        "company_name": company_name[:160] if company_name else None,
                        "company_domain": domain,
                        "status": status,
                        "source": app_source,
                        "portal_name": source[:80] if source else None,
                        "job_url": canon or url,
                        "application_url": canon or url,
                        "requisition_id": requisition_id[:120] if requisition_id else None,
                        "applied_at": now if status == "applied" else None,
                        "dedupe_fingerprint": fingerprint,
                        "detection_confidence": (extra_job_fields or {}).get(
                            "detection_confidence"
                        ),
                        "submission_status": (
                            "SUBMISSION_PENDING" if status == "applied" else "NOT_SUBMITTED"
                        ),
                        "email_confirmation_status": "pending" if status == "applied" else "none",
                    },
                )
                await repo.record_application_event(
                    user_id,
                    created_app.id,
                    kind="tracked_from_discovery",
                    actor="user",
                    payload={"source": source, "status": status},
                )
                work.collect(
                    DomainEvent(
                        name=APPLICATION_CHANGED_EVENT,
                        user_id=user_id,
                        payload={
                            "application_id": created_app.id,
                            "status": created_app.status,
                            "action": "created",
                        },
                    )
                )
                await work.commit()
                result = {
                    "application_id": created_app.id,
                    "job_id": job_id,
                    "status": created_app.status,
                    "already_existed": False,
                }
        await self._publish(
            user_id,
            "ja.application.updated",
            {
                "application_id": result["application_id"],
                "status": result["status"],
                "already_existed": result["already_existed"],
            },
        )
        return result

    async def lookup_job_by_url(self, user_id: str, url: str) -> dict[str, Any]:
        """Return the existing application for a posting URL, if the user already saved it."""
        canon = canonicalize_url(url)
        async with self._uow() as work:
            repo = work.repo(JA_REPO)
            job = await repo.find_job_by_canonical_url(user_id, canon) if canon else None
            apps = await repo.list_applications_enriched(user_id, limit=500)
        job_id = str(job["id"]) if job else None
        matched = next(
            (
                a
                for a in apps
                if (job_id and a.get("job_id") == job_id)
                or (canon and canonicalize_url(a.get("job_url")) == canon)
                or (canon and canonicalize_url(a.get("application_url")) == canon)
            ),
            None,
        )
        saved = matched is not None or job is not None
        matched_job_id = str(matched["job_id"]) if matched and matched.get("job_id") else None
        return {
            "saved": saved,
            "canonical_url": canon,
            "application_id": str(matched["id"]) if matched else None,
            "job_id": job_id or matched_job_id,
            "status": str(matched["status"]) if matched else ("saved" if job is not None else None),
        }

    async def save_detected_job(self, user_id: str, data: dict[str, Any]) -> dict[str, Any]:
        """Phase 4: save a job from the page detector.

        Saving never creates or upgrades an application to "applied". The status is
        fixed to "saved" here, so a caller cannot submit a different status.
        """
        return await self.track_external_job(
            user_id,
            title=str(data["title"]),
            company_name=data.get("company_name"),
            location=data.get("location"),
            work_mode=data.get("work_mode"),
            employment_type=data.get("employment_type"),
            source=data.get("source"),
            external_id=None,
            url=data.get("url"),
            canonical_url=data.get("canonical_url"),
            requisition_id=data.get("requisition_id"),
            description=data.get("description"),
            salary_range=data.get("salary_range"),
            status="saved",
            extra_job_fields={
                "portal_type": data.get("portal_type"),
                "source_type": data.get("source_type") or "browser_detected",
                "detection_confidence": data.get("detection_confidence"),
            },
            application_source="browser_detected",
        )

    async def mark_detected_applied(self, user_id: str, data: dict[str, Any]) -> dict[str, Any]:
        """Record a high-confidence final Apply/Submit click as applied.

        Upgrades an existing saved row for the same canonical URL. Email
        confirmation is scheduled separately so the Kanban status stays Applied
        until a confirmation page or mailbox match upgrades it.
        """
        result = await self.track_external_job(
            user_id,
            title=str(data["title"]),
            company_name=data.get("company_name"),
            location=data.get("location"),
            work_mode=data.get("work_mode"),
            employment_type=data.get("employment_type"),
            source=data.get("source"),
            external_id=None,
            url=data.get("url"),
            canonical_url=data.get("canonical_url"),
            requisition_id=data.get("requisition_id"),
            description=data.get("description"),
            salary_range=data.get("salary_range"),
            status="applied",
            extra_job_fields={
                "portal_type": data.get("portal_type"),
                "source_type": data.get("source_type") or "browser_detected",
                "detection_confidence": data.get("detection_confidence"),
            },
            application_source="browser_applied",
        )
        app_id = result.get("application_id")
        if app_id:
            with suppress(NotFound):
                await self.schedule_email_verification(
                    user_id,
                    {"application_id": app_id, "submission_status": "SUBMISSION_PENDING"},
                )
        return result

    async def upsert_detection_session(self, user_id: str, data: dict[str, Any]) -> dict[str, Any]:
        payload = {
            "client_session_id": data.get("client_session_id") or data.get("sessionId"),
            "chain_stage": data.get("chain_stage") or data.get("chainStage") or "JOB_DETAILS",
            "progress_state": data.get("progress_state") or data.get("state") or "IDLE",
            "job_title": data.get("job_title") or data.get("jobTitle"),
            "company_name": data.get("company_name") or data.get("companyName"),
            "canonical_url": canonicalize_url(
                data.get("canonical_url") or data.get("canonicalUrl") or data.get("url")
            ),
            "original_listing_url": data.get("original_listing_url")
            or data.get("originalListingUrl"),
            "application_id": data.get("application_id") or data.get("applicationId"),
            "redirect_urls": data.get("redirect_urls") or data.get("redirectUrls") or [],
            "evidence": data.get("evidence") or {},
            "snapshot": data.get("snapshot") or {},
        }
        async with self._uow() as work:
            row = await work.repo(JA_REPO).upsert_detection_session(user_id, payload)
            await work.commit()
        return row

    async def get_detection_session(self, user_id: str, session_id: str) -> dict[str, Any]:
        async with self._uow() as work:
            row = await work.repo(JA_REPO).get_detection_session(user_id, session_id)
        if row is None:
            raise NotFound("detection session")
        return row

    async def application_timeline(self, user_id: str, application_id: str) -> dict[str, Any]:
        async with self._uow() as work:
            repo = work.repo(JA_REPO)
            app = await repo.get_application(user_id, application_id)
            if app is None:
                raise NotFound("application")
            items = await repo.list_application_timeline(user_id, application_id)
            sessions = await repo.list_detection_sessions(
                user_id, application_id=application_id, limit=10
            )
        return {
            "application_id": application_id,
            "items": items,
            "sessions": sessions,
        }

    async def schedule_email_verification(
        self, user_id: str, data: dict[str, Any]
    ) -> dict[str, Any]:
        application_id = str(data.get("application_id") or "").strip()
        if not application_id:
            raise NotFound("application")
        delays = email_retry_delays_minutes()
        next_run = utcnow() + timedelta(minutes=delays[0])
        async with self._uow() as work:
            repo = work.repo(JA_REPO)
            app = await repo.get_application(user_id, application_id)
            if app is None:
                raise NotFound("application")
            task = await repo.create_email_verification_task(
                user_id,
                {
                    "application_id": application_id,
                    "detection_session_id": data.get("detection_session_id"),
                    "status": "pending",
                    "attempt": 0,
                    "max_attempts": len(delays),
                    "next_run_at": next_run,
                    "search_query": data.get("search_query"),
                },
            )
            await repo.update_application(
                user_id,
                application_id,
                {
                    "email_confirmation_status": "pending",
                    "submission_status": data.get("submission_status") or "SUBMISSION_PENDING",
                },
            )
            await work.commit()
        return task

    async def get_email_verification_task(self, user_id: str, task_id: str) -> dict[str, Any]:
        async with self._uow() as work:
            row = await work.repo(JA_REPO).get_email_verification_task(user_id, task_id)
        if row is None:
            raise NotFound("email verification task")
        return row
