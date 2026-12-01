from __future__ import annotations

from datetime import datetime
from typing import Any

import structlog
from pydantic import BaseModel, Field

from app.core.clock import utcnow
from app.core.events.model import DomainEvent
from app.core.events.realtime import RealtimeBroker
from app.core.jobs import JobQueue
from app.core.ports import NotFound, UowFactory
from app.modules.ai.api import AIExecutor
from app.modules.job_assistant.api import APPLICATION_CHANGED_EVENT, JA_REPO
from app.modules.job_assistant.application.ports import JobScraperPort
from app.modules.job_assistant.domain.applications import (
    APPLICATION_STATUSES,
    decide_automated_status_update,
)
from app.modules.job_assistant.domain.confidence import (
    PAGE_CLASSIFICATIONS,
    decide_browser_event_action,
    normalize_weights,
)
from app.modules.job_assistant.domain.field_inventory import sanitize_field_inventory
from app.modules.job_assistant.domain.progress import STAGE_EVENT_TYPES, StageProgress, advance
from app.modules.job_assistant.domain.ingest import (
    MissingIdempotencyKey,
    PayloadConflict,
    InvalidConfidence,
    payload_hash,
    require_idempotency_key,
    validate_confidence,
)
from app.modules.job_assistant.domain.dedupe import (
    DedupeCandidate,
    canonicalize_url,
    compute_dedupe_fingerprint,
    extract_domain,
    score_duplicate_match,
)

log = structlog.get_logger("app.ja.intelligence")


class AiPageClassificationOut(BaseModel):
    classification: str = "UNKNOWN"
    confidence: float = Field(default=0.5, ge=0.0, le=1.0)
    reason: str = ""


class AiJobAnalysisOut(BaseModel):
    job_summary: str | None = None
    responsibilities: list[str] = Field(default_factory=list)
    required_skills: list[str] = Field(default_factory=list)
    preferred_skills: list[str] = Field(default_factory=list)
    technical_skills: list[str] = Field(default_factory=list)
    soft_skills: list[str] = Field(default_factory=list)
    experience_required: str | None = None
    education_requirements: list[str] = Field(default_factory=list)
    job_category: str | None = None
    seniority: str | None = None
    job_keywords: list[str] = Field(default_factory=list)
    interview_prep_topics: list[str] = Field(default_factory=list)


def _str_list(raw: Any, limit: int = 20) -> list[str]:
    if not isinstance(raw, list):
        return []
    out: list[str] = []
    seen: set[str] = set()
    for item in raw:
        text = str(item).strip()
        if not text:
            continue
        low = text.lower()
        if low in seen:
            continue
        seen.add(low)
        out.append(text[:120])
        if len(out) >= limit:
            break
    return out


class JobIntelligenceService:
    """Coordinates browser event ingestion, deduplication, scraping, Ollama analysis, and RAG."""

    def __init__(
        self,
        uow: UowFactory,
        scraper: JobScraperPort,
        *,
        ai_executor: AIExecutor | None = None,
        rag_service: Any | None = None,
        realtime: RealtimeBroker | None = None,
        queue: JobQueue | None = None,
    ) -> None:
        self._uow = uow
        self._scraper = scraper
        self._ai = ai_executor
        self._rag = rag_service
        self._realtime = realtime
        self._queue = queue

    async def _publish(self, user_id: str, event_type: str, data: dict[str, Any]) -> None:
        if self._realtime is not None:
            await self._realtime.publish(event_type, data, user_id=user_id)

    async def _index_rag_safe(
        self, user_id: str, source_id: str, document_id: str, chunks: list[str]
    ) -> None:
        if self._rag is None or not chunks:
            return
        try:
            await self._rag.index_document(user_id, source_id, document_id, chunks)
        except Exception as error:
            log.debug("ja.rag.index_skipped", source=source_id, error=type(error).__name__)

    async def classify_page(self, user_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        deterministic = str(payload.get("deterministicClassification") or "UNKNOWN")
        if deterministic not in PAGE_CLASSIFICATIONS:
            deterministic = "UNKNOWN"

        if self._ai is None:
            return {
                "classification": deterministic,
                "confidence": 0.5,
                "source": "deterministic",
                "reason": "AI module unavailable; used deterministic classification.",
            }

        sanitized_context = {
            "host": str(payload.get("host") or "")[:160],
            "path": str(payload.get("path") or "")[:240],
            "pageTitle": str(payload.get("pageTitle") or "")[:180],
            "portalHint": payload.get("portalHint"),
            "headings": _str_list(payload.get("headings"), limit=12),
            "buttonLabels": _str_list(payload.get("buttonLabels"), limit=16),
            "fieldLabels": list(payload.get("fieldLabels") or [])[:25],
            "snippet": str(payload.get("snippet") or "")[:1800],
        }
        try:
            run = await self._ai.run(
                "job_assistant.classify_page",
                user_id=user_id,
                variables={"page_json": sanitized_context},
                consent=True,
            )
            validated = AiPageClassificationOut.model_validate(dict(run.output))
            label = (
                validated.classification
                if validated.classification in PAGE_CLASSIFICATIONS
                else deterministic
            )
            return {
                "classification": label,
                "confidence": validated.confidence,
                "source": f"ai:{run.model}",
                "reason": validated.reason,
            }
        except Exception as error:
            log.warning("ja.classify_page.ai_fallback", error=type(error).__name__)
            return {
                "classification": deterministic,
                "confidence": 0.5,
                "source": "deterministic_fallback",
                "reason": "Ollama unavailable; fell back to deterministic classification.",
            }

    async def get_detection_settings(self, user_id: str) -> dict[str, Any]:
        async with self._uow() as work:
            return await work.repo(JA_REPO).get_detection_settings(user_id)

    async def update_detection_settings(
        self, user_id: str, patch: dict[str, Any]
    ) -> dict[str, Any]:
        cleaned = dict(patch)
        if "weights" in cleaned and isinstance(cleaned["weights"], dict):
            cleaned["weights"] = normalize_weights(cleaned["weights"])
        async with self._uow() as work:
            saved = await work.repo(JA_REPO).save_detection_settings(user_id, cleaned)
            await work.commit()
        return saved

    async def ingest_browser_event(self, user_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        # A missing key is rejected (MissingIdempotencyKey -> 422). A time-based fallback
        # could never match a retry, so it would defeat the unique constraint.
        idempotency_key = require_idempotency_key(payload.get("idempotencyKey"))
        validate_confidence(payload.get("confidence") if isinstance(payload.get("confidence"), dict) else None)
        incoming_hash = payload_hash(payload)

        async with self._uow() as work:
            repo = work.repo(JA_REPO)
            existing_evt = await repo.get_browser_event_by_key(user_id, idempotency_key)
            if existing_evt is not None:
                stored_hash = (existing_evt.get("payload") or {}).get("payload_hash")
                if stored_hash and stored_hash != incoming_hash:
                    raise PayloadConflict("this idempotency key was already used with a different payload")
                return {
                    "status": "deduplicated",
                    "event_id": existing_evt["id"],
                    "application_id": existing_evt.get("application_id"),
                    "candidate_id": existing_evt.get("candidate_id"),
                    "review_required": bool(existing_evt.get("candidate_id")),
                }

            event_type = str(payload.get("eventType") or "JOB_VIEWED")
            if event_type in STAGE_EVENT_TYPES:
                # Stage events move the progress record only. They never reach the status gate.
                return await self._record_stage_event(
                    work, user_id, payload, idempotency_key, incoming_hash, event_type
                )
            state = str(payload.get("state") or "VIEWING_JOB")
            classification = str(payload.get("classification") or "UNKNOWN")
            job_data = dict(payload.get("job") or {})
            confirmation_data = dict(payload.get("confirmation") or {})
            identifiers = {
                **dict(confirmation_data.get("identifiers") or {}),
                **dict(payload.get("identifiers") or {}),
            }
            form_summary = dict(payload.get("formSummary") or {})
            submission = dict(payload.get("submission") or {})
            confidence = dict(payload.get("confidence") or {})

            overall_conf = float(confidence.get("overallScore") or 0.0)
            portal_conf = float(confidence.get("portalConfidence") or 0.0)
            identity_conf = float(confidence.get("jobIdentityConfidence") or 0.0)
            intent_conf = float(confidence.get("intentConfidence") or 0.0)
            sub_conf = float(confidence.get("submissionConfidence") or 0.0)

            job_title = str(job_data.get("jobTitle") or "").strip() or None
            company_name = str(job_data.get("companyName") or "").strip() or None
            job_url = canonicalize_url(
                job_data.get("originalJobUrl") or job_data.get("canonicalUrl")
            )
            app_url = canonicalize_url(job_data.get("applicationUrl") or job_url)
            portal_name = str(job_data.get("portalName") or "").strip() or None
            company_domain = job_data.get("companyDomain") or extract_domain(job_url)

            ext_app_id = identifiers.get("applicationId") or identifiers.get("submissionId")
            req_id = identifiers.get("requisitionId") or job_data.get("requisitionId")
            ext_job_id = identifiers.get("jobId") or job_data.get("jobId")
            cand_id = identifiers.get("candidateId")
            ref_num = identifiers.get("referenceNumber") or ext_app_id

            is_manual_save = (
                event_type == "JOB_VIEWED" and str(submission.get("buttonText") or "") == "Save Job"
            )
            decision = decide_browser_event_action(
                event_type=event_type,
                state=state,
                submission_confidence=sub_conf,
                overall_confidence=overall_conf,
                has_title=bool(job_title),
                has_company=bool(company_name),
                is_manual_save=is_manual_save,
                job_identity_confidence=identity_conf,
            )

            existing_apps = await repo.list_applications_enriched(user_id, limit=250)
            incoming_dedupe = DedupeCandidate(
                company_name=company_name,
                company_domain=company_domain,
                job_title=job_title,
                job_url=job_url,
                application_url=app_url,
                external_job_id=ext_job_id,
                requisition_id=req_id,
                external_application_id=ext_app_id,
                portal_name=portal_name,
                created_at=utcnow(),
            )
            best_match: dict[str, Any] | None = None
            best_score = 0.0
            best_reason = "no_match"
            for item in existing_apps:
                ex_cand = DedupeCandidate(
                    company_name=item.get("company_name"),
                    company_domain=item.get("company_domain"),
                    job_title=item.get("title"),
                    job_url=item.get("job_url"),
                    application_url=item.get("application_url"),
                    external_job_id=None,
                    requisition_id=item.get("requisition_id"),
                    external_application_id=item.get("external_application_id"),
                    portal_name=item.get("portal_name"),
                    created_at=item.get("created_at"),
                )
                score, reason = score_duplicate_match(incoming_dedupe, ex_cand)
                if score > best_score:
                    best_score = score
                    best_match = item
                    best_reason = reason

            application_id: str | None = None
            candidate_id: str | None = None
            job_id_to_enrich: str | None = None
            now = utcnow()

            if decision.action == "create_or_update_application":
                job_record_id = await self._upsert_job(
                    repo,
                    user_id,
                    job_data=job_data,
                    canonical_job_url=job_url,
                    portal_name=portal_name,
                    requisition_id=req_id,
                    external_job_id=ext_job_id,
                    existing_job_id=best_match.get("job_id") if best_match else None,
                )
                job_id_to_enrich = job_record_id

                fingerprint = compute_dedupe_fingerprint(
                    company_name=company_name,
                    job_title=job_title,
                    canonical_url=job_url or app_url,
                    requisition_id=req_id,
                    external_application_id=ext_app_id,
                )

                if best_match is not None and best_score >= 0.85:
                    application_id = str(best_match["id"])
                    target_status = decision.target_status or best_match["status"]
                    update_data: dict[str, Any] = {
                        "job_id": best_match.get("job_id") or job_record_id,
                        "company_name": company_name or best_match.get("company_name"),
                        "company_domain": company_domain or best_match.get("company_domain"),
                        "title": job_title or best_match.get("title"),
                        "portal_name": portal_name or best_match.get("portal_name"),
                        "job_url": job_url or best_match.get("job_url"),
                        "application_url": app_url or best_match.get("application_url"),
                        "external_application_id": ext_app_id
                        or best_match.get("external_application_id"),
                        "requisition_id": req_id or best_match.get("requisition_id"),
                        "candidate_id": cand_id or best_match.get("candidate_id"),
                        "confirmation_reference": ref_num
                        or best_match.get("confirmation_reference"),
                        "resume_uploaded": bool(
                            form_summary.get("resumeUploaded") or best_match.get("resume_uploaded")
                        ),
                        "resume_filename": (
                            form_summary.get("resumeFileName") or best_match.get("resume_filename")
                        ),
                        "detection_confidence": max(
                            overall_conf, float(best_match.get("detection_confidence") or 0.0)
                        ),
                        "portal_confidence": max(
                            portal_conf, float(best_match.get("portal_confidence") or 0.0)
                        ),
                        "job_identity_confidence": max(
                            identity_conf, float(best_match.get("job_identity_confidence") or 0.0)
                        ),
                        "intent_confidence": max(
                            intent_conf, float(best_match.get("intent_confidence") or 0.0)
                        ),
                        "submission_confidence": max(
                            sub_conf, float(best_match.get("submission_confidence") or 0.0)
                        ),
                        "dedupe_fingerprint": fingerprint,
                    }
                    if target_status in ("applied", "confirmed") and not best_match.get(
                        "applied_at"
                    ):
                        update_data["applied_at"] = now
                    if target_status == "confirmed" and not best_match.get(
                        "confirmation_received_at"
                    ):
                        update_data["confirmation_received_at"] = now

                    status_action = decide_automated_status_update(
                        str(best_match["status"]),
                        target_status,
                        manual_status_override=bool(best_match.get("manual_status_override")),
                    )
                    if status_action == "apply":
                        update_data["status"] = target_status
                    await repo.update_application(user_id, application_id, update_data)
                    await repo.record_application_event(
                        user_id,
                        application_id,
                        kind=event_type.lower(),
                        actor="browser",
                        confidence=sub_conf or overall_conf,
                        payload={
                            "state": state,
                            "dedupe_strategy": best_reason,
                            "dedupe_score": round(best_score, 3),
                            "confirmation_surface": submission.get("confirmationSurface"),
                            "matched_phrases": submission.get("matchedPhrases") or [],
                            "reference": ref_num,
                        },
                    )
                else:
                    target_status = decision.target_status or "applied"
                    created = await repo.create_application(
                        user_id,
                        {
                            "job_id": job_record_id,
                            "title": job_title or "Untitled Application",
                            "company_name": company_name,
                            "company_domain": company_domain,
                            "status": target_status,
                            "source": "browser_detector",
                            "portal_name": portal_name,
                            "job_url": job_url,
                            "application_url": app_url,
                            "external_application_id": ext_app_id,
                            "requisition_id": req_id,
                            "candidate_id": cand_id,
                            "confirmation_reference": ref_num,
                            "resume_uploaded": bool(form_summary.get("resumeUploaded")),
                            "resume_filename": form_summary.get("resumeFileName"),
                            "application_started_at": now,
                            "applied_at": now
                            if target_status in ("applied", "confirmed")
                            else None,
                            "confirmation_received_at": now
                            if target_status == "confirmed"
                            else None,
                            "applied_via": portal_name[:40] if portal_name else "browser",
                            "detection_confidence": overall_conf,
                            "portal_confidence": portal_conf,
                            "job_identity_confidence": identity_conf,
                            "intent_confidence": intent_conf,
                            "submission_confidence": sub_conf,
                            "dedupe_fingerprint": fingerprint,
                        },
                    )
                    application_id = created.id
                    await repo.record_application_event(
                        user_id,
                        application_id,
                        kind=event_type.lower(),
                        actor="browser",
                        confidence=sub_conf or overall_conf,
                        payload={
                            "state": state,
                            "portal": portal_name,
                            "confirmation_surface": submission.get("confirmationSurface"),
                            "matched_phrases": submission.get("matchedPhrases") or [],
                            "reference": ref_num,
                        },
                    )

                # Store metadata-only form snapshot (never contains personal field values!)
                fields_meta = payload.get("fieldMetadata")
                if isinstance(fields_meta, list) and fields_meta:
                    sanitized_fields = [
                        {
                            "category": f.get("category"),
                            "fieldType": f.get("fieldType"),
                            "label": str(f.get("label") or "")[:100],
                            "required": bool(f.get("required")),
                            "populated": bool(f.get("populated")),
                            "hasFile": bool(f.get("hasFile")),
                        }
                        for f in fields_meta[:60]
                        if isinstance(f, dict)
                    ]
                    await repo.create_resource(
                        user_id,
                        "form_snapshots",
                        {
                            "application_id": application_id,
                            "ats_type": portal_name[:40] if portal_name else None,
                            "url": app_url,
                            "fields": sanitized_fields,
                            "new_questions": [],
                        },
                    )

            elif decision.action == "create_review_candidate":
                cand = await repo.create_resource(
                    user_id,
                    "capture_candidates",
                    {
                        "source": "browser_detector",
                        "source_ref": app_url or job_url,
                        "review_state": "pending",
                        "confidence": sub_conf or overall_conf,
                        "application_id": best_match["id"]
                        if best_match and best_score >= 0.7
                        else None,
                        "proposed": {
                            "reason": decision.reason,
                            "event_type": event_type,
                            "state": state,
                            "target_status": decision.target_status or "applied",
                            "job_title": job_title,
                            "company_name": company_name,
                            "company_domain": company_domain,
                            "portal_name": portal_name,
                            "job_url": job_url,
                            "application_url": app_url,
                            "external_application_id": ext_app_id,
                            "requisition_id": req_id,
                            "candidate_id": cand_id,
                            "confirmation_reference": ref_num,
                            "resume_uploaded": bool(form_summary.get("resumeUploaded")),
                            "resume_filename": form_summary.get("resumeFileName"),
                            "job_description": str(job_data.get("jobDescription") or "")[:8000]
                            or None,
                            "confidence": confidence,
                            "suspected_duplicate_id": best_match["id"]
                            if best_match and best_score >= 0.7
                            else None,
                        },
                    },
                )
                candidate_id = str(cand["id"])

            elif best_match is not None and best_score >= 0.85:
                # Attach progression event to existing tracked application without changing status
                application_id = str(best_match["id"])
                await repo.record_application_event(
                    user_id,
                    application_id,
                    kind=event_type.lower(),
                    actor="browser",
                    confidence=overall_conf,
                    payload={
                        "state": state,
                        "populated_fields": form_summary.get("populatedFields"),
                        "resume_uploaded": form_summary.get("resumeUploaded"),
                        "failure_reason": submission.get("failureReason"),
                    },
                )

            evidence = dict(payload.get("evidence") or {})
            stage = str(payload.get("stage") or payload.get("chainStage") or "")[:48] or None
            evt_row = await repo.create_browser_event(
                user_id,
                {
                    "idempotency_key": idempotency_key,
                    "session_id": str(payload.get("sessionId") or "unknown")[:80],
                    "event_type": event_type[:40],
                    "state": state[:32],
                    "classification": classification[:32],
                    "url": app_url,
                    "application_id": application_id,
                    "candidate_id": candidate_id,
                    "confidence_overall": overall_conf,
                    "submission_confidence": sub_conf,
                    "stage": stage,
                    "evidence": evidence,
                    "payload": {
                        "decision": decision.action,
                        "reason": decision.reason,
                        "portal": portal_name,
                        "form_summary": form_summary,
                        "payload_hash": incoming_hash,
                    },
                },
            )
            if application_id is not None:
                work.collect(
                    DomainEvent(
                        name=APPLICATION_CHANGED_EVENT,
                        user_id=user_id,
                        payload={
                            "application_id": application_id,
                            "action": "browser_event",
                            "event_type": event_type,
                        },
                    )
                )
            await work.commit()

        # Enqueue asynchronous job scraping + Ollama analysis outside the request DB transaction
        if job_id_to_enrich is not None:
            if self._queue is not None:
                await self._queue.enqueue(
                    "job_assistant.job.enrich",
                    {"user_id": user_id, "job_id": job_id_to_enrich, "url": job_url},
                    dedupe_key=f"{user_id}:{job_id_to_enrich}",
                )
            else:
                await self.enrich_job(user_id, job_id_to_enrich, url=job_url)

        if application_id is not None:
            await self._publish(
                user_id,
                "ja.application.updated",
                {"application_id": application_id, "event_type": event_type, "state": state},
            )
            app_rag_line = (
                f"Application {application_id}: {job_title or 'Untitled'} "
                f"at {company_name or 'Unknown'} "
                f"(Portal: {portal_name or 'Direct'}, Req: {req_id or '-'}, "
                f"AppID: {ext_app_id or '-'}, Status: {decision.target_status or state})"
            )
            await self._index_rag_safe(
                user_id,
                "ja.applications",
                application_id,
                [app_rag_line],
            )
        elif candidate_id is not None:
            await self._publish(
                user_id,
                "ja.review.created",
                {"candidate_id": candidate_id, "reason": decision.reason},
            )

        return {
            "status": decision.action,
            "reason": decision.reason,
            "event_id": evt_row["id"],
            "application_id": application_id,
            "candidate_id": candidate_id,
            "review_required": candidate_id is not None,
        }

    async def _record_stage_event(
        self,
        work: Any,
        user_id: str,
        payload: dict[str, Any],
        idempotency_key: str,
        incoming_hash: str,
        event_type: str,
    ) -> dict[str, Any]:
        """Stores one stage event and advances progress. Never changes an application's status."""
        repo = work.repo(JA_REPO)
        session_id = str(payload.get("sessionId") or "unknown")[:80]
        current_row = await repo.get_stage_progress(user_id, session_id)
        current = StageProgress(
            highest_stage=int(current_row["highest_stage"]) if current_row else 0,
            last_seq=int(current_row["last_seq"]) if current_row else -1,
        )
        advanced = advance(current, payload.get("stageIndex"), payload.get("seq"))
        await repo.upsert_stage_progress(
            user_id,
            session_id,
            highest_stage=advanced.highest_stage,
            last_seq=advanced.last_seq,
        )

        kept_fields, dropped = sanitize_field_inventory(payload.get("fieldMetadata") or [])
        evt_row = await repo.create_browser_event(
            user_id,
            {
                "idempotency_key": idempotency_key,
                "session_id": session_id,
                "event_type": event_type[:40],
                "state": str(payload.get("state") or "STAGE")[:32],
                "classification": str(payload.get("classification") or "UNKNOWN")[:32],
                "url": canonicalize_url(payload.get("url")),
                "application_id": None,
                "candidate_id": None,
                "confidence_overall": None,
                "submission_confidence": None,
                "stage": f"STAGE_{advanced.highest_stage}",
                "evidence": {"fieldInventory": kept_fields, "fieldsDropped": dropped},
                "payload": {
                    "decision": "stage_progress",
                    "reason": "stage events never change application status",
                    "highest_stage": advanced.highest_stage,
                    "payload_hash": incoming_hash,
                },
            },
        )
        await work.commit()
        return {
            "status": "stage_recorded",
            "reason": "stage events never change application status",
            "event_id": evt_row["id"],
            "application_id": None,
            "candidate_id": None,
            "review_required": False,
            "highest_stage": advanced.highest_stage,
        }

    async def _upsert_job(
        self,
        repo: Any,
        user_id: str,
        *,
        job_data: dict[str, Any],
        canonical_job_url: str | None,
        portal_name: str | None,
        requisition_id: str | None,
        external_job_id: str | None,
        existing_job_id: str | None,
    ) -> str:
        existing: dict[str, Any] | None = None
        if existing_job_id:
            existing = await repo.get_job_dict(user_id, existing_job_id)
        if existing is None and canonical_job_url:
            existing = await repo.find_job_by_canonical_url(user_id, canonical_job_url)

        desc = str(job_data.get("jobDescription") or "").strip() or None
        update_fields: dict[str, Any] = {
            "title": str(job_data.get("jobTitle") or "").strip() or None,
            "company_name": str(job_data.get("companyName") or "").strip() or None,
            "location": str(job_data.get("jobLocation") or "").strip() or None,
            "work_mode": job_data.get("workMode"),
            "employment_type": job_data.get("employmentType"),
            "experience_required": job_data.get("experienceRequired"),
            "salary_range_text": job_data.get("salaryRange"),
            "requisition_id": requisition_id,
            "portal_name": portal_name,
            "url": canonical_job_url or job_data.get("applicationUrl"),
            "canonical_url": canonical_job_url,
            "source": portal_name[:40] if portal_name else "browser",
        }
        if desc:
            update_fields["description_raw"] = desc
            update_fields["description_clean"] = desc

        if existing is not None:
            merged = {
                k: v for k, v in update_fields.items() if v is not None and not existing.get(k)
            }
            if desc and len(desc) > len(str(existing.get("description_clean") or "")):
                merged["description_raw"] = desc
                merged["description_clean"] = desc
            if merged:
                await repo.update_job(user_id, str(existing["id"]), merged)
            return str(existing["id"])

        create_payload = {k: v for k, v in update_fields.items() if v is not None}
        create_payload.setdefault("title", "Untitled Role")
        if external_job_id:
            create_payload["external_id"] = str(external_job_id)[:120]
        created = await repo.create_job(user_id, create_payload)
        return str(created.id)

    async def scrape_job_url(
        self, user_id: str, *, url: str, job_id: str | None = None
    ) -> dict[str, Any]:
        page = await self._scraper.scrape(url)
        if job_id is not None:
            async with self._uow() as work:
                repo = work.repo(JA_REPO)
                existing = await repo.get_job_dict(user_id, job_id)
                if existing is not None:
                    patch: dict[str, Any] = {"scraped_at": utcnow()}
                    if page.canonical_url:
                        patch["canonical_url"] = page.canonical_url
                    if page.title and (
                        not existing.get("title") or existing.get("title") == "Untitled Role"
                    ):
                        patch["title"] = page.title
                    if page.company_name and not existing.get("company_name"):
                        patch["company_name"] = page.company_name
                    if page.location and not existing.get("location"):
                        patch["location"] = page.location
                    if page.employment_type and not existing.get("employment_type"):
                        patch["employment_type"] = page.employment_type
                    if page.work_mode and not existing.get("work_mode"):
                        patch["work_mode"] = page.work_mode
                    if page.salary_range and not existing.get("salary_range_text"):
                        patch["salary_range_text"] = page.salary_range
                    if page.requisition_id and not existing.get("requisition_id"):
                        patch["requisition_id"] = page.requisition_id
                    if page.description_clean and len(page.description_clean) > len(
                        str(existing.get("description_clean") or "")
                    ):
                        patch["description_clean"] = page.description_clean
                    await repo.update_job(user_id, job_id, patch)
                    await work.commit()
        return {
            "url": page.url,
            "canonical_url": page.canonical_url,
            "title": page.title,
            "company_name": page.company_name,
            "location": page.location,
            "employment_type": page.employment_type,
            "work_mode": page.work_mode,
            "salary_range": page.salary_range,
            "description_length": len(page.description_clean or ""),
            "requisition_id": page.requisition_id,
            "blocked_reason": page.blocked_reason,
            "from_cache": page.from_cache,
        }

    async def analyze_job(
        self,
        user_id: str,
        *,
        job_id: str | None = None,
        description: str | None = None,
        title: str | None = None,
        company_name: str | None = None,
    ) -> dict[str, Any]:
        job_row: dict[str, Any] | None = None
        if job_id:
            async with self._uow() as work:
                job_row = await work.repo(JA_REPO).get_job_dict(user_id, job_id)
            if job_row is None:
                raise NotFound("job")

        effective_desc = (
            description
            or (str(job_row.get("description_clean") or "") if job_row else "")
            or (str(job_row.get("description_raw") or "") if job_row else "")
        ).strip()
        effective_title = title or (str(job_row.get("title") or "") if job_row else "")
        effective_company = company_name or (
            str(job_row.get("company_name") or "") if job_row else ""
        )

        if not effective_desc:
            # Never hallucinate missing job description details
            empty_result = AiJobAnalysisOut().model_dump()
            if job_id:
                async with self._uow() as work:
                    await work.repo(JA_REPO).update_job(
                        user_id, job_id, {"ai_status": "description_unavailable"}
                    )
                    await work.commit()
            return {"status": "description_unavailable", "analysis": empty_result}

        if self._ai is None:
            if job_id:
                async with self._uow() as work:
                    await work.repo(JA_REPO).update_job(
                        user_id, job_id, {"ai_status": "pending_retry"}
                    )
                    await work.commit()
            return {"status": "pending_retry", "analysis": AiJobAnalysisOut().model_dump()}

        try:
            run = await self._ai.run(
                "job_assistant.summarize_job",
                user_id=user_id,
                variables={
                    "title": effective_title[:240],
                    "company": effective_company[:160],
                    "description": effective_desc[:9000],
                },
                consent=True,
            )
            parsed = AiJobAnalysisOut.model_validate(dict(run.output))
        except Exception as error:
            log.warning("ja.analyze_job.ollama_unavailable", error=type(error).__name__)
            if job_id:
                async with self._uow() as work:
                    await work.repo(JA_REPO).update_job(
                        user_id, job_id, {"ai_status": "pending_retry"}
                    )
                    await work.commit()
            return {
                "status": "pending_retry",
                "error": f"AI unavailable ({type(error).__name__}); queued for retry.",
                "analysis": AiJobAnalysisOut().model_dump(),
            }

        if job_id:
            async with self._uow() as work:
                await work.repo(JA_REPO).update_job(
                    user_id,
                    job_id,
                    {
                        "job_summary": parsed.job_summary,
                        "responsibilities": parsed.responsibilities[:12],
                        "required_skills": parsed.required_skills[:20],
                        "preferred_skills": parsed.preferred_skills[:15],
                        "technical_skills": parsed.technical_skills[:20],
                        "soft_skills": parsed.soft_skills[:12],
                        "experience_required": parsed.experience_required
                        or (job_row.get("experience_required") if job_row else None),
                        "education_requirements": parsed.education_requirements[:6],
                        "job_category": parsed.job_category[:80] if parsed.job_category else None,
                        "seniority": parsed.seniority[:40] if parsed.seniority else None,
                        "job_keywords": parsed.job_keywords[:25],
                        "interview_prep_topics": parsed.interview_prep_topics[:12],
                        "ai_analyzed_at": utcnow(),
                        "ai_status": "completed",
                    },
                )
                await work.commit()

            chunks = [
                f"Job {effective_title} at {effective_company}: {parsed.job_summary or ''}",
                f"Skills: {', '.join(parsed.required_skills + parsed.technical_skills)}",
                effective_desc[:2000],
            ]
            await self._index_rag_safe(user_id, "ja.jobs", job_id, [c for c in chunks if c.strip()])
            await self._publish(
                user_id,
                "ja.enrichment.completed",
                {"job_id": job_id, "ai_status": "completed"},
            )

        return {"status": "completed", "analysis": parsed.model_dump()}

    async def enrich_job(
        self, user_id: str, job_id: str, *, url: str | None = None
    ) -> dict[str, Any]:
        async with self._uow() as work:
            job_row = await work.repo(JA_REPO).get_job_dict(user_id, job_id)
        if job_row is None:
            return {"status": "not_found"}

        target_url = url or job_row.get("canonical_url") or job_row.get("url")
        has_desc = len(str(job_row.get("description_clean") or "")) >= 180
        if not has_desc and target_url and not job_row.get("scraped_at"):
            await self._publish(
                user_id, "ja.enrichment.progress", {"job_id": job_id, "stage": "scraping"}
            )
            await self.scrape_job_url(user_id, url=str(target_url), job_id=job_id)

        await self._publish(
            user_id, "ja.enrichment.progress", {"job_id": job_id, "stage": "analyzing"}
        )
        return await self.analyze_job(user_id, job_id=job_id)

    async def retry_pending_ai_jobs(self, *, limit: int = 10) -> int:
        async with self._uow() as work:
            pending = await work.repo(JA_REPO).list_jobs_pending_ai(limit=limit)
        completed = 0
        for row in pending:
            res = await self.analyze_job(str(row["user_id"]), job_id=str(row["id"]))
            if res.get("status") == "completed":
                completed += 1
        return completed

    async def list_review_queue(
        self, user_id: str, *, review_state: str | None = "pending"
    ) -> list[dict[str, Any]]:
        async with self._uow() as work:
            return await work.repo(JA_REPO).list_review_candidates(
                user_id, review_state=review_state
            )

    async def resolve_review_item(
        self,
        user_id: str,
        candidate_id: str,
        *,
        action: str,
        company_name: str | None = None,
        job_title: str | None = None,
        status: str | None = None,
        merge_application_id: str | None = None,
    ) -> dict[str, Any]:
        async with self._uow() as work:
            repo = work.repo(JA_REPO)
            cand = await repo.get_resource(user_id, "capture_candidates", candidate_id)
            if cand is None:
                raise NotFound("review candidate")
            proposed = dict(cand.get("proposed") or {})
            final_company = company_name or proposed.get("company_name")
            final_title = job_title or proposed.get("job_title") or "Untitled Application"
            final_status = (
                status
                if status in APPLICATION_STATUSES
                else str(proposed.get("target_status") or "applied")
            )

            app_id: str | None = merge_application_id or cand.get("application_id")
            if action == "dismiss":
                await repo.update_resource(
                    user_id, "capture_candidates", candidate_id, {"review_state": "rejected"}
                )
                await work.commit()
                return {"review_state": "rejected", "application_id": None}

            now = utcnow()
            if action == "merge" and app_id:
                existing = await repo.get_application(user_id, app_id)
                if existing is None:
                    raise NotFound("application")
                await repo.update_application(
                    user_id,
                    app_id,
                    {
                        "company_name": final_company,
                        "title": final_title,
                        "status": final_status,
                        "manual_status_override": True,
                        "confirmation_reference": proposed.get("confirmation_reference"),
                    },
                )
                await repo.record_application_event(
                    user_id,
                    app_id,
                    kind="review_merged",
                    actor="user",
                    payload={"candidate_id": candidate_id, "status": final_status},
                )
            else:
                job_id = await self._upsert_job(
                    repo,
                    user_id,
                    job_data={
                        "jobTitle": final_title,
                        "companyName": final_company,
                        "jobDescription": proposed.get("job_description"),
                        "applicationUrl": proposed.get("application_url"),
                    },
                    canonical_job_url=proposed.get("job_url"),
                    portal_name=proposed.get("portal_name"),
                    requisition_id=proposed.get("requisition_id"),
                    external_job_id=None,
                    existing_job_id=None,
                )
                created = await repo.create_application(
                    user_id,
                    {
                        "job_id": job_id,
                        "title": final_title,
                        "company_name": final_company,
                        "company_domain": proposed.get("company_domain"),
                        "status": final_status,
                        "portal_name": proposed.get("portal_name"),
                        "job_url": proposed.get("job_url"),
                        "application_url": proposed.get("application_url"),
                        "external_application_id": proposed.get("external_application_id"),
                        "requisition_id": proposed.get("requisition_id"),
                        "confirmation_reference": proposed.get("confirmation_reference"),
                        "resume_uploaded": bool(proposed.get("resume_uploaded")),
                        "resume_filename": proposed.get("resume_filename"),
                        "applied_at": now if final_status != "saved" else None,
                        "detection_confidence": cand.get("confidence"),
                    },
                )
                app_id = created.id
                await repo.record_application_event(
                    user_id,
                    app_id,
                    kind="review_confirmed",
                    actor="user",
                    payload={"candidate_id": candidate_id, "status": final_status},
                )

            await repo.update_resource(
                user_id,
                "capture_candidates",
                candidate_id,
                {"review_state": "accepted", "application_id": app_id},
            )
            if app_id is not None:
                work.collect(
                    DomainEvent(
                        name=APPLICATION_CHANGED_EVENT,
                        user_id=user_id,
                        payload={"application_id": app_id, "action": "review_resolved"},
                    )
                )
            await work.commit()

        await self._publish(
            user_id, "ja.application.updated", {"application_id": app_id, "source": "review"}
        )
        return {"review_state": "accepted", "application_id": app_id}

    async def apply_email_signal(
        self,
        user_id: str,
        application_id: str,
        *,
        email_type: str,
        proposed_status: str | None,
        sub_status: str | None,
        email_message_id: str,
        email_thread_id: str | None,
        email_subject: str,
        email_date: datetime,
        confidence: float,
        reference_number: str | None = None,
        interview_date: datetime | None = None,
        force: bool = False,
    ) -> dict[str, Any]:
        """Called by the email module via JA_INTELLIGENCE to update an application cleanly."""
        async with self._uow() as work:
            repo = work.repo(JA_REPO)
            detail = await repo.get_application_detail(user_id, application_id)
            if detail is None:
                raise NotFound("application")

            from app.modules.job_assistant.domain.detection import (
                EMAIL_TYPE_TO_DETAIL,
                kanban_for_detail_status,
            )

            detail_status = EMAIL_TYPE_TO_DETAIL.get(sub_status or "") or EMAIL_TYPE_TO_DETAIL.get(
                str(email_type or "").lower()
            )
            if detail_status and not proposed_status:
                proposed_status = kanban_for_detail_status(
                    detail_status, str(detail.get("status") or "applied")
                )

            status_decision = "skip"
            if proposed_status:
                status_decision = (
                    "apply"
                    if force
                    else decide_automated_status_update(
                        str(detail["status"]),
                        proposed_status,
                        manual_status_override=bool(detail.get("manual_status_override")),
                    )
                )

            patch: dict[str, Any] = {
                "last_email_checked_at": utcnow(),
                "latest_email_summary": f"{email_type}: {email_subject}"[:300],
                "latest_email_at": email_date,
            }
            if detail_status:
                patch["detail_status"] = detail_status
            if email_type == "APPLICATION_CONFIRMATION" or (
                sub_status or ""
            ).startswith("application_"):
                patch["email_confirmation_status"] = "confirmed"
                patch["submission_status"] = "EMAIL_CONFIRMED"
                if not detail.get("confirmation_received_at"):
                    patch["confirmation_received_at"] = email_date
            if reference_number and not detail.get("confirmation_reference"):
                patch["confirmation_reference"] = reference_number
            if sub_status:
                if "interview" in sub_status or "assessment" in sub_status:
                    patch["interview_stage"] = sub_status
                elif "offer" in sub_status:
                    patch["outcome"] = sub_status
            if email_type == "REJECTION":
                patch["outcome"] = "rejected"

            status_updated = False
            if status_decision == "apply" and proposed_status:
                patch["status"] = proposed_status
                status_updated = True

            await repo.update_application(user_id, application_id, patch)
            await repo.record_application_event(
                user_id,
                application_id,
                kind=f"email_{email_type.lower()}",
                actor="email_sync",
                confidence=confidence,
                payload={
                    "email_message_id": email_message_id,
                    "email_thread_id": email_thread_id,
                    "subject": email_subject[:200],
                    "email_date": email_date.isoformat(),
                    "proposed_status": proposed_status,
                    "sub_status": sub_status,
                    "status_applied": status_updated,
                    "conflict": status_decision == "conflict",
                    "reference_number": reference_number,
                },
            )

            if email_type in ("INTERVIEW", "ASSESSMENT"):
                await repo.create_interview_if_new(
                    user_id,
                    application_id,
                    kind="assessment" if email_type == "ASSESSMENT" else "interview",
                    scheduled_at=interview_date,
                    prep_notes=f"Detected from email: {email_subject[:200]}",
                )

            work.collect(
                DomainEvent(
                    name=APPLICATION_CHANGED_EVENT,
                    user_id=user_id,
                    payload={
                        "application_id": application_id,
                        "action": "email_signal",
                        "email_type": email_type,
                    },
                )
            )
            await work.commit()

        await self._publish(
            user_id,
            "ja.application.updated",
            {
                "application_id": application_id,
                "source": "email",
                "email_type": email_type,
                "conflict": status_decision == "conflict",
            },
        )
        return {
            "application_id": application_id,
            "status_decision": status_decision,
            "status_updated": status_updated,
            "conflict": status_decision == "conflict",
        }

    async def get_analytics(self, user_id: str) -> dict[str, Any]:
        async with self._uow() as work:
            return await work.repo(JA_REPO).analytics_summary(user_id)

    async def rollup_daily_stats(self) -> int:
        async with self._uow() as work:
            count = await work.repo(JA_REPO).rollup_daily_stats_all_users()
            await work.commit()
        return count
