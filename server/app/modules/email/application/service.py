from __future__ import annotations

import base64
import hashlib
import json
import secrets
from datetime import datetime, timedelta
from typing import Any

import structlog
from pydantic import BaseModel, Field, ValidationError

from app.core.clock import utcnow
from app.core.events.realtime import RealtimeBroker
from app.core.ports import NotFound, UowFactory
from app.modules.email.api import EMAIL_REPO
from app.modules.email.application.ports import (
    EmailAccountRecord,
    EmailProviderPort,
    GmailOAuthPort,
    SyncCheckpointRecord,
    SyncMessage,
)
from app.modules.email.domain.classifier import (
    EMAIL_TYPE_TO_STATUS,
    EMAIL_TYPES,
    EmailClassification,
    classify_job_email,
)
from app.modules.email.domain.matcher import match_email_to_applications
from app.modules.job_assistant.api import JA_REPO

log = structlog.get_logger(__name__)


class _AiEmailClassification(BaseModel):
    is_job_related: bool = False
    email_type: str = "marketing_or_unrelated"
    company_name: str | None = None
    job_title: str | None = None
    application_id: str | None = None
    requisition_id: str | None = None
    suggested_status: str | None = None
    interview_datetime: str | None = None
    meeting_link: str | None = None
    assessment_link: str | None = None
    summary: str | None = None
    confidence: float = Field(default=0.5, ge=0.0, le=1.0)
    reasoning: str | None = None


def _pkce_pair() -> tuple[str, str]:
    verifier = secrets.token_urlsafe(48)
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    challenge = base64.urlsafe_b64encode(digest).decode("ascii").rstrip("=")
    return verifier, challenge


def _ja_email_kind(email_type: str) -> str:
    mapping = {
        "application_confirmation": "APPLICATION_CONFIRMATION",
        "application_under_review": "APPLICATION_CONFIRMATION",
        "rejection": "REJECTION",
        "interview_invitation": "INTERVIEW",
        "interview_rescheduled": "INTERVIEW",
        "interview_cancelled": "INTERVIEW",
        "interview_completed": "INTERVIEW",
        "assessment_received": "ASSESSMENT",
        "assessment_completed": "ASSESSMENT",
        "offer_received": "OFFER",
        "offer_accepted": "OFFER",
        "offer_declined": "OFFER",
        "recruiter_info_request": "RECRUITER_FOLLOWUP",
        "on_hold": "RECRUITER_FOLLOWUP",
        "withdrawn": "REJECTION",
        "position_closed": "REJECTION",
        "job_cancelled": "REJECTION",
    }
    return mapping.get(email_type, email_type.upper())


class EmailService:
    def __init__(
        self,
        uow: UowFactory,
        provider: EmailProviderPort,
        *,
        gmail_provider: GmailOAuthPort | None = None,
        ja_intelligence: Any | None = None,
        ai_executor: Any | None = None,
        rag_service: Any | None = None,
        realtime: RealtimeBroker | None = None,
    ) -> None:
        self._uow = uow
        self._provider = provider
        self._gmail = gmail_provider
        self._ja_intel = ja_intelligence
        self._ai = ai_executor
        self._rag = rag_service
        self._realtime = realtime
        # state -> (user_id, code_verifier, redirect_uri, expires_at)
        self._oauth_states: dict[str, tuple[str, str, str | None, datetime]] = {}

    @property
    def provider_id(self) -> str:
        return self._provider.provider_id

    def gmail_configured(self) -> bool:
        return self._gmail is not None and self._gmail.is_configured()

    async def _publish(self, user_id: str, event_type: str, data: dict[str, Any]) -> None:
        if self._realtime is None:
            return
        try:
            await self._realtime.publish(event_type, data, user_id=user_id)
        except Exception as exc:
            log.debug("email.realtime_publish_skipped", event_type=event_type, error=str(exc))

    def _cleanup_oauth_states(self) -> None:
        now = utcnow()
        expired = [k for k, v in self._oauth_states.items() if v[3] < now]
        for key in expired:
            self._oauth_states.pop(key, None)

    def build_gmail_auth_url(
        self, user_id: str, *, redirect_uri: str | None = None
    ) -> dict[str, Any]:
        if self._gmail is None or not self._gmail.is_configured():
            return {
                "configured": False,
                "auth_url": None,
                "state": None,
                "message": (
                    "Gmail OAuth is not configured on the local server. "
                    "Set BT__MODULES__EMAIL__GMAIL_CLIENT_ID and BT__MODULES__EMAIL__GMAIL_CLIENT_SECRET "
                    "in server/.env and restart the server."
                ),
            }
        self._cleanup_oauth_states()
        state = secrets.token_urlsafe(24)
        verifier, challenge = _pkce_pair()
        self._oauth_states[state] = (
            user_id,
            verifier,
            redirect_uri,
            utcnow() + timedelta(minutes=15),
        )
        url = self._gmail.build_auth_url(
            state=state, code_challenge=challenge, redirect_uri=redirect_uri
        )
        return {
            "configured": True,
            "auth_url": url,
            "state": state,
            "redirect_uri": redirect_uri or self._gmail.configured_redirect_uri(),
        }

    async def complete_gmail_callback(self, *, code: str, state: str) -> EmailAccountRecord:
        self._cleanup_oauth_states()
        entry = self._oauth_states.pop(state, None)
        if entry is None:
            raise ValueError("Invalid or expired OAuth state")
        user_id, verifier, redirect_uri, _ = entry
        return await self._finish_gmail_exchange(
            user_id=user_id, code=code, verifier=verifier, redirect_uri=redirect_uri
        )

    async def exchange_gmail_code(
        self,
        user_id: str,
        *,
        code: str,
        state: str,
        redirect_uri: str | None = None,
    ) -> EmailAccountRecord:
        self._cleanup_oauth_states()
        entry = self._oauth_states.pop(state, None)
        if entry is None or entry[0] != user_id:
            raise ValueError("Invalid or expired OAuth state")
        _, verifier, saved_redirect, _ = entry
        return await self._finish_gmail_exchange(
            user_id=user_id,
            code=code,
            verifier=verifier,
            redirect_uri=redirect_uri or saved_redirect,
        )

    async def _finish_gmail_exchange(
        self,
        *,
        user_id: str,
        code: str,
        verifier: str,
        redirect_uri: str | None,
    ) -> EmailAccountRecord:
        if self._gmail is None:
            raise ValueError("Gmail provider is not enabled")
        bundle = await self._gmail.exchange_code(
            code=code, code_verifier=verifier, redirect_uri=redirect_uri
        )
        async with self._uow() as work:
            account = await work.repo(EMAIL_REPO).upsert_oauth_account(
                user_id,
                address=bundle.email_address,
                provider="gmail",
                access_token=bundle.access_token,
                refresh_token=bundle.refresh_token,
                token_expires_at=bundle.expires_at,
                oauth_scopes=bundle.scopes,
            )
            await work.commit()
        await self._publish(
            user_id,
            "email.account.connected",
            {"account_id": account.id, "address": account.address, "provider": "gmail"},
        )
        return account

    async def list_accounts(self, user_id: str) -> list[EmailAccountRecord]:
        async with self._uow() as work:
            return await work.repo(EMAIL_REPO).list_accounts(user_id)

    async def connect_account(
        self,
        user_id: str,
        *,
        address: str,
        access_token: str,
        provider: str | None = None,
        refresh_token: str | None = None,
    ) -> EmailAccountRecord:
        async with self._uow() as work:
            account = await work.repo(EMAIL_REPO).create_account(
                user_id,
                address=address,
                provider=provider or self._provider.provider_id,
                access_token=access_token,
                refresh_token=refresh_token,
            )
            await work.commit()
        return account

    async def update_account_settings(
        self, user_id: str, account_id: str, patch: dict[str, Any]
    ) -> EmailAccountRecord:
        async with self._uow() as work:
            updated = await work.repo(EMAIL_REPO).update_account_settings(
                user_id, account_id, patch
            )
            await work.commit()
        return updated

    async def delete_account(self, user_id: str, account_id: str) -> None:
        async with self._uow() as work:
            await work.repo(EMAIL_REPO).delete_account(user_id, account_id)
            await work.commit()

    def _select_provider(self, provider_id: str) -> EmailProviderPort:
        if provider_id == "gmail" and self._gmail is not None:
            return self._gmail
        return self._provider

    async def _ensure_fresh_token(
        self, user_id: str, account: EmailAccountRecord, current_token: str
    ) -> str:
        if account.provider != "gmail" or self._gmail is None:
            return current_token
        if account.token_expires_at is None:
            return current_token
        if account.token_expires_at > utcnow() + timedelta(seconds=120):
            return current_token
        async with self._uow() as work:
            refresh_token = await work.repo(EMAIL_REPO).account_refresh_token(user_id, account.id)
        if not refresh_token:
            return current_token
        refreshed = await self._gmail.refresh_access_token(refresh_token=refresh_token)
        async with self._uow() as work:
            await work.repo(EMAIL_REPO).update_account_tokens(
                user_id,
                account.id,
                access_token=refreshed.access_token,
                refresh_token=refreshed.refresh_token,
                token_expires_at=refreshed.expires_at,
            )
            await work.commit()
        return refreshed.access_token

    async def _classify_with_hybrid_ai(self, user_id: str, msg: SyncMessage) -> EmailClassification:
        det = classify_job_email(
            subject=msg.subject,
            snippet=msg.snippet,
            body_text=msg.body_text,
            sender_name=msg.sender_name,
            sender_email=msg.sender_email,
        )
        # Skip LLM call for obvious marketing or if AI executor is unavailable
        if self._ai is None:
            return det
        if not det.is_job_related and det.confidence >= 0.85:
            return det
        # Use Ollama to enrich ambiguous or job-related emails
        try:
            email_payload = {
                "sender_name": msg.sender_name,
                "sender_email": msg.sender_email,
                "subject": msg.subject[:300],
                "body": (msg.body_text or msg.snippet or "")[:3000],
            }
            result = await self._ai.run(
                "email.classify_message",
                user_id=user_id,
                variables={"email_json": json.dumps(email_payload, ensure_ascii=False)},
                consent=True,
            )
            parsed = _AiEmailClassification.model_validate(dict(result.output))
            email_type = parsed.email_type if parsed.email_type in EMAIL_TYPES else det.email_type
            suggested = (
                parsed.suggested_status
                if parsed.suggested_status
                else EMAIL_TYPE_TO_STATUS.get(email_type)
            )
            # Keep deterministic high-confidence classification if AI disagrees weakly
            if det.confidence >= 0.88 and parsed.confidence < 0.7:
                return det
            return EmailClassification(
                is_job_related=parsed.is_job_related or det.is_job_related,
                email_type=email_type,
                suggested_status=suggested,
                confidence=round(max(parsed.confidence, det.confidence * 0.85), 3),
                company_name=parsed.company_name or det.company_name,
                company_domain=det.company_domain,
                job_title=parsed.job_title or det.job_title,
                application_id=parsed.application_id or det.application_id,
                requisition_id=parsed.requisition_id or det.requisition_id,
                interview_datetime=parsed.interview_datetime or det.interview_datetime,
                meeting_link=parsed.meeting_link or det.meeting_link,
                assessment_link=parsed.assessment_link or det.assessment_link,
                summary=parsed.summary or det.summary,
                reasoning=parsed.reasoning or det.reasoning,
            )
        except (ValidationError, ValueError, Exception) as exc:
            log.debug("email.ai_classify_fallback", error=str(exc))
            return det

    async def _load_user_applications(self, user_id: str) -> list[dict[str, Any]]:
        try:
            async with self._uow() as work:
                return await work.repo(JA_REPO).list_applications_enriched(user_id, limit=250)
        except Exception as exc:
            log.debug("email.ja_repo_unavailable", error=str(exc))
            return []

    async def _rag_candidate_boosts(self, user_id: str, query_text: str) -> dict[str, float]:
        if self._rag is None or not query_text.strip():
            return {}
        try:
            hits = await self._rag.search(user_id, query_text[:300], limit=8)
            boosts: dict[str, float] = {}
            for hit in hits:
                if getattr(hit, "source_id", None) != "ja.applications":
                    continue
                doc_id = getattr(hit, "document_id", None)
                score = float(getattr(hit, "score", 0.0) or 0.0)
                if doc_id:
                    boosts[str(doc_id)] = max(boosts.get(str(doc_id), 0.0), score)
            return boosts
        except Exception as exc:
            log.debug("email.rag_search_skipped", error=str(exc))
            return {}

    async def _index_email_rag(self, user_id: str, msg_row: dict[str, Any]) -> None:
        if self._rag is None:
            return
        try:
            text = (
                f"Email {msg_row['email_type']} from {msg_row.get('sender_email') or 'unknown'}: "
                f"{msg_row.get('subject') or ''} | "
                f"Company: {msg_row.get('extracted_company') or '-'} | "
                f"Role: {msg_row.get('extracted_role') or '-'} | "
                f"{msg_row.get('snippet') or ''}"
            )
            await self._rag.index_document(
                user_id,
                "email.messages",
                str(msg_row["id"]),
                [text[:2000]],
            )
        except Exception as exc:
            log.debug("email.rag_index_skipped", error=str(exc))

    async def ingest_and_process_messages(
        self,
        user_id: str,
        account_id: str,
        messages: list[SyncMessage],
    ) -> dict[str, Any]:
        """Deduplicate, classify, match, and apply status updates for a batch of messages."""
        applications = await self._load_user_applications(user_id)
        messages_new = 0
        job_emails_found = 0
        applications_updated = 0
        review_items_created = 0
        conflicts_found = 0
        processed_rows: list[dict[str, Any]] = []

        for msg in messages:
            ext_id = msg.external_message_id or msg.uid
            async with self._uow() as work:
                existing = await work.repo(EMAIL_REPO).get_message_by_external_id(
                    user_id, account_id, ext_id
                )
            if existing is not None:
                continue
            messages_new += 1

            cls = await self._classify_with_hybrid_ai(user_id, msg)
            match_state = "ignored"
            match_tier: str | None = None
            match_conf: float | None = None
            matched_app_id: str | None = None
            applied = False
            conflict_reason: str | None = None

            if cls.is_job_related:
                job_emails_found += 1
                rag_query = " ".join(
                    p
                    for p in (
                        cls.company_name,
                        cls.job_title,
                        cls.application_id,
                        cls.requisition_id,
                    )
                    if p
                )
                rag_boosts = await self._rag_candidate_boosts(user_id, rag_query)
                decision = match_email_to_applications(
                    company_name=cls.company_name,
                    company_domain=cls.company_domain,
                    job_title=cls.job_title,
                    application_id=cls.application_id,
                    requisition_id=cls.requisition_id,
                    received_at=msg.received_at,
                    applications=applications,
                    rag_boost_ids=rag_boosts,
                )
                match_tier = decision.tier
                match_conf = decision.confidence
                matched_app_id = decision.application_id

                if decision.match_state == "matched" and matched_app_id is not None:
                    if self._ja_intel is not None and cls.suggested_status:
                        outcome = await self._ja_intel.apply_email_signal(
                            user_id,
                            matched_app_id,
                            email_type=_ja_email_kind(cls.email_type),
                            proposed_status=cls.suggested_status,
                            sub_status=cls.email_type,
                            email_message_id=ext_id,
                            email_thread_id=msg.thread_id,
                            email_subject=msg.subject or cls.summary or cls.email_type,
                            email_date=msg.received_at or utcnow(),
                            confidence=min(cls.confidence, decision.confidence),
                            reference_number=cls.application_id or cls.requisition_id,
                            interview_date=None,
                        )
                        if outcome.get("status_decision") == "conflict":
                            match_state = "conflict"
                            conflict_reason = (
                                f"Manual status protected against email suggestion "
                                f"({cls.suggested_status})"
                            )
                            conflicts_found += 1
                        else:
                            match_state = "matched"
                            applied = True
                            if outcome.get("status_updated"):
                                applications_updated += 1
                    else:
                        match_state = "matched"
                else:
                    match_state = "needs_review"
                    conflict_reason = decision.reason
                    review_items_created += 1

            async with self._uow() as work:
                saved = await work.repo(EMAIL_REPO).create_message(
                    user_id,
                    account_id,
                    {
                        "external_message_id": ext_id,
                        "thread_id": msg.thread_id,
                        "sender_name": msg.sender_name,
                        "sender_email": msg.sender_email,
                        "recipient_email": msg.recipient_email,
                        "subject": msg.subject[:500],
                        "snippet": msg.snippet[:600],
                        "received_at": msg.received_at,
                        "email_type": cls.email_type,
                        "suggested_status": cls.suggested_status,
                        "classification_confidence": cls.confidence,
                        "match_confidence": match_conf,
                        "match_state": match_state,
                        "match_tier": match_tier,
                        "matched_application_id": matched_app_id,
                        "extracted_company": cls.company_name,
                        "extracted_role": cls.job_title,
                        "extracted_reference_id": cls.application_id or cls.requisition_id,
                        "extracted_payload": {
                            "company_domain": cls.company_domain,
                            "application_id": cls.application_id,
                            "requisition_id": cls.requisition_id,
                            "interview_datetime": cls.interview_datetime,
                            "meeting_link": cls.meeting_link,
                            "assessment_link": cls.assessment_link,
                            "reasoning": cls.reasoning,
                        },
                        "applied_to_application": applied,
                        "conflict_reason": conflict_reason,
                        "summary": cls.summary,
                    },
                )
                await work.commit()

            processed_rows.append(saved)
            if cls.is_job_related:
                await self._index_email_rag(user_id, saved)

        return {
            "messages_new": messages_new,
            "job_emails_found": job_emails_found,
            "applications_updated": applications_updated,
            "review_items_created": review_items_created,
            "conflicts_found": conflicts_found,
            "processed": processed_rows,
        }

    async def sync_account(
        self,
        user_id: str,
        account_id: str,
        *,
        trigger: str = "manual",
        lookback_days: int | None = None,
    ) -> dict[str, Any]:
        started_at = utcnow()
        async with self._uow() as work:
            repo = work.repo(EMAIL_REPO)
            account = await repo.get_account(user_id, account_id)
            if account is None:
                raise NotFound("account")
            token = await repo.account_token(user_id, account_id)
            if token is None:
                raise NotFound("account")
            checkpoint = await repo.get_checkpoint(user_id, account_id)

        await self._publish(
            user_id,
            "email.sync.started",
            {"account_id": account_id, "address": account.address, "trigger": trigger},
        )

        provider = self._select_provider(account.provider)
        try:
            fresh_token = await self._ensure_fresh_token(user_id, account, token)
            batch = await provider.sync(
                address=account.address,
                access_token=fresh_token,
                since_uid=checkpoint.last_uid,
                since_history_id=checkpoint.history_id,
                lookback_days=lookback_days or account.lookback_days,
            )
            stats = await self.ingest_and_process_messages(
                user_id, account_id, list(batch.messages)
            )
            async with self._uow() as work:
                repo = work.repo(EMAIL_REPO)
                await repo.save_checkpoint(
                    user_id,
                    account_id,
                    last_uid=batch.next_uid or checkpoint.last_uid,
                    history_id=batch.next_history_id or checkpoint.history_id,
                    last_status=batch.status_label,
                    last_error=None,
                )
                await repo.touch_sync(user_id, account_id, error=None)
                await repo.create_sync_log(
                    user_id,
                    account_id,
                    {
                        "trigger": trigger,
                        "status": batch.status_label,
                        "messages_fetched": len(batch.messages),
                        "messages_new": stats["messages_new"],
                        "job_emails_found": stats["job_emails_found"],
                        "applications_updated": stats["applications_updated"],
                        "review_items_created": stats["review_items_created"],
                        "conflicts_found": stats["conflicts_found"],
                        "started_at": started_at,
                        "finished_at": utcnow(),
                    },
                )
                await work.commit()
        except Exception as exc:
            err_msg = str(exc)[:400]
            async with self._uow() as work:
                repo = work.repo(EMAIL_REPO)
                await repo.save_checkpoint(
                    user_id,
                    account_id,
                    last_uid=checkpoint.last_uid,
                    history_id=checkpoint.history_id,
                    last_status="failed",
                    last_error=err_msg,
                )
                await repo.touch_sync(user_id, account_id, error=err_msg)
                await repo.create_sync_log(
                    user_id,
                    account_id,
                    {
                        "trigger": trigger,
                        "status": "failed",
                        "error_message": err_msg,
                        "started_at": started_at,
                        "finished_at": utcnow(),
                    },
                )
                await work.commit()
            await self._publish(
                user_id,
                "email.sync.failed",
                {"account_id": account_id, "error": err_msg},
            )
            raise

        await self._publish(
            user_id,
            "email.sync.completed",
            {
                "account_id": account_id,
                "messages_fetched": len(batch.messages),
                "job_emails_found": stats["job_emails_found"],
                "applications_updated": stats["applications_updated"],
                "review_items_created": stats["review_items_created"],
                "conflicts_found": stats["conflicts_found"],
            },
        )
        return {
            "account_id": account_id,
            "provider": provider.provider_id,
            "messages": [
                {
                    "uid": message.uid,
                    "subject": message.subject,
                    "snippet": message.snippet,
                    "sender_email": message.sender_email,
                }
                for message in batch.messages
            ],
            "next_uid": batch.next_uid,
            "next_history_id": batch.next_history_id,
            "status": batch.status_label,
            "messages_new": stats["messages_new"],
            "job_emails_found": stats["job_emails_found"],
            "applications_updated": stats["applications_updated"],
            "review_items_created": stats["review_items_created"],
            "conflicts_found": stats["conflicts_found"],
        }

    async def sync_all_accounts(self, user_id: str, *, trigger: str = "manual") -> dict[str, Any]:
        accounts = await self.list_accounts(user_id)
        results: list[dict[str, Any]] = []
        errors: list[dict[str, str]] = []
        for account in accounts:
            if not account.sync_enabled and trigger != "manual":
                continue
            try:
                res = await self.sync_account(user_id, account.id, trigger=trigger)
                results.append(res)
            except Exception as exc:
                errors.append({"account_id": account.id, "error": str(exc)})
        return {
            "accounts_synced": len(results),
            "applications_updated": sum(int(r.get("applications_updated", 0)) for r in results),
            "job_emails_found": sum(int(r.get("job_emails_found", 0)) for r in results),
            "review_items_created": sum(int(r.get("review_items_created", 0)) for r in results),
            "conflicts_found": sum(int(r.get("conflicts_found", 0)) for r in results),
            "results": results,
            "errors": errors,
        }

    async def dispatch_daily_syncs(self) -> int:
        now = utcnow()
        async with self._uow() as work:
            due = await work.repo(EMAIL_REPO).list_due_accounts(current_hour_utc=now.hour, now=now)
        synced = 0
        for account in due:
            try:
                await self.sync_account(account.user_id, account.id, trigger="scheduled")
                synced += 1
            except Exception as exc:
                log.warning(
                    "email.scheduled_sync_failed",
                    account_id=account.id,
                    error=str(exc),
                )
        return synced

    async def checkpoint(self, user_id: str, account_id: str) -> SyncCheckpointRecord:
        async with self._uow() as work:
            account = await work.repo(EMAIL_REPO).get_account(user_id, account_id)
            if account is None:
                raise NotFound("account")
            return await work.repo(EMAIL_REPO).get_checkpoint(user_id, account_id)

    async def get_sync_status(self, user_id: str) -> dict[str, Any]:
        async with self._uow() as work:
            repo = work.repo(EMAIL_REPO)
            accounts = await repo.list_accounts(user_id)
            checkpoints = [await repo.get_checkpoint(user_id, acc.id) for acc in accounts]
            counts = await repo.count_messages_by_state(user_id)
            logs = await repo.list_sync_logs(user_id, limit=15)
        return {
            "gmail_configured": self.gmail_configured(),
            "accounts": [
                {
                    "id": a.id,
                    "address": a.address,
                    "provider": a.provider,
                    "sync_enabled": a.sync_enabled,
                    "preferred_sync_hour_utc": a.preferred_sync_hour_utc,
                    "lookback_days": a.lookback_days,
                    "notify_on_updates": a.notify_on_updates,
                    "last_sync_at": a.last_sync_at,
                    "last_error": a.last_error,
                    "consecutive_failures": a.consecutive_failures,
                }
                for a in accounts
            ],
            "checkpoints": [
                {
                    "account_id": cp.account_id,
                    "last_uid": cp.last_uid,
                    "history_id": cp.history_id,
                    "last_status": cp.last_status,
                    "last_error": cp.last_error,
                    "last_sync_at": cp.last_sync_at,
                }
                for cp in checkpoints
            ],
            "message_counts": counts,
            "pending_review_count": counts.get("needs_review", 0) + counts.get("conflict", 0),
            "recent_logs": logs,
        }

    async def list_job_updates(
        self,
        user_id: str,
        *,
        application_id: str | None = None,
        match_state: str | None = None,
        limit: int = 50,
    ) -> list[dict[str, Any]]:
        async with self._uow() as work:
            return await work.repo(EMAIL_REPO).list_messages(
                user_id,
                application_id=application_id,
                match_state=match_state,
                only_job_related=True,
                limit=limit,
            )

    async def rematch_messages(
        self, user_id: str, *, message_id: str | None = None
    ) -> dict[str, Any]:
        applications = await self._load_user_applications(user_id)
        async with self._uow() as work:
            repo = work.repo(EMAIL_REPO)
            if message_id:
                one = await repo.get_message(user_id, message_id)
                targets = [one] if one is not None else []
            else:
                targets = await repo.list_messages(
                    user_id, match_state="needs_review", only_job_related=True, limit=100
                )

        matched = 0
        conflicts = 0
        for row in targets:
            payload = row.get("extracted_payload") or {}
            decision = match_email_to_applications(
                company_name=row.get("extracted_company"),
                company_domain=payload.get("company_domain"),
                job_title=row.get("extracted_role"),
                application_id=payload.get("application_id"),
                requisition_id=payload.get("requisition_id"),
                received_at=row.get("received_at"),
                applications=applications,
            )
            if decision.match_state != "matched" or not decision.application_id:
                continue
            new_state = "matched"
            applied = False
            conflict_reason = None
            if self._ja_intel is not None and row.get("suggested_status"):
                outcome = await self._ja_intel.apply_email_signal(
                    user_id,
                    decision.application_id,
                    email_type=_ja_email_kind(str(row.get("email_type") or "")),
                    proposed_status=row.get("suggested_status"),
                    sub_status=str(row.get("email_type") or ""),
                    email_message_id=str(row.get("external_message_id") or row["id"]),
                    email_thread_id=row.get("thread_id"),
                    email_subject=str(row.get("subject") or row.get("summary") or ""),
                    email_date=row.get("received_at") or utcnow(),
                    confidence=decision.confidence,
                    reference_number=row.get("extracted_reference_id"),
                )
                if outcome.get("status_decision") == "conflict":
                    new_state = "conflict"
                    conflict_reason = (
                        f"Manual status protected against email suggestion "
                        f"({row.get('suggested_status')})"
                    )
                    conflicts += 1
                else:
                    applied = True
                    matched += 1
            else:
                matched += 1
            async with self._uow() as work:
                await work.repo(EMAIL_REPO).update_message(
                    user_id,
                    row["id"],
                    {
                        "match_state": new_state,
                        "match_tier": decision.tier,
                        "match_confidence": decision.confidence,
                        "matched_application_id": decision.application_id,
                        "applied_to_application": applied,
                        "conflict_reason": conflict_reason,
                    },
                )
                await work.commit()
        return {"evaluated": len(targets), "matched": matched, "conflicts": conflicts}

    async def resolve_review_message(
        self,
        user_id: str,
        message_id: str,
        *,
        action: str,
        application_id: str | None = None,
        override_status: str | None = None,
    ) -> dict[str, Any]:
        async with self._uow() as work:
            msg = await work.repo(EMAIL_REPO).get_message(user_id, message_id)
        if msg is None:
            raise NotFound("message")

        if action == "dismiss":
            async with self._uow() as work:
                updated = await work.repo(EMAIL_REPO).update_message(
                    user_id, message_id, {"match_state": "dismissed", "conflict_reason": None}
                )
                await work.commit()
            return updated

        target_app_id = application_id or msg.get("matched_application_id")
        if action == "link_and_apply" and target_app_id:
            status_to_apply = override_status or msg.get("suggested_status")
            if self._ja_intel is not None and status_to_apply:
                await self._ja_intel.apply_email_signal(
                    user_id,
                    target_app_id,
                    email_type=_ja_email_kind(str(msg.get("email_type") or "")),
                    proposed_status=status_to_apply,
                    sub_status=str(msg.get("email_type") or ""),
                    email_message_id=str(msg.get("external_message_id") or msg["id"]),
                    email_thread_id=msg.get("thread_id"),
                    email_subject=str(msg.get("subject") or msg.get("summary") or ""),
                    email_date=msg.get("received_at") or utcnow(),
                    confidence=1.0,
                    reference_number=msg.get("extracted_reference_id"),
                    force=True,
                )
            async with self._uow() as work:
                updated = await work.repo(EMAIL_REPO).update_message(
                    user_id,
                    message_id,
                    {
                        "matched_application_id": target_app_id,
                        "match_state": "matched",
                        "applied_to_application": True,
                        "conflict_reason": None,
                    },
                )
                await work.commit()
            await self._publish(
                user_id,
                "email.review.resolved",
                {"message_id": message_id, "application_id": target_app_id},
            )
            return updated

        if action == "keep_manual":
            async with self._uow() as work:
                updated = await work.repo(EMAIL_REPO).update_message(
                    user_id,
                    message_id,
                    {
                        "matched_application_id": target_app_id,
                        "match_state": "matched",
                        "applied_to_application": False,
                        "conflict_reason": None,
                    },
                )
                await work.commit()
            return updated

        raise ValueError(f"Unsupported review action: {action}")
