from __future__ import annotations

from datetime import datetime
from typing import Any

from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import utcnow
from app.core.ports import NotFound
from app.core.security.crypto import KeyRing
from app.modules.email.adapters.outbound.models import (
    EmAccountRow,
    EmMessageRow,
    EmSyncCheckpointRow,
    EmSyncLogRow,
)
from app.modules.email.application.ports import EmailAccountRecord, SyncCheckpointRecord
from app.modules.email.domain.accounts import mailbox_aad, mailbox_refresh_aad


class SqlEmailRepository:
    def __init__(self, session: AsyncSession, keyring: KeyRing) -> None:
        self._session = session
        self._keyring = keyring

    async def list_accounts(self, user_id: str) -> list[EmailAccountRecord]:
        rows = await self._session.scalars(
            select(EmAccountRow)
            .where(
                EmAccountRow.user_id == user_id,
                EmAccountRow.deleted_at.is_(None),
            )
            .order_by(EmAccountRow.created_at.asc())
        )
        return [_account_record(row) for row in rows]

    async def list_due_accounts(
        self, *, current_hour_utc: int, now: datetime
    ) -> list[EmailAccountRecord]:
        rows = await self._session.scalars(
            select(EmAccountRow).where(
                EmAccountRow.deleted_at.is_(None),
                EmAccountRow.sync_enabled.is_(True),
                EmAccountRow.preferred_sync_hour_utc == current_hour_utc,
            )
        )
        due: list[EmailAccountRecord] = []
        today = now.date()
        for row in rows:
            if row.last_sync_at is not None and row.last_sync_at.date() >= today:
                continue
            due.append(_account_record(row))
        return due

    async def create_account(
        self,
        user_id: str,
        *,
        address: str,
        provider: str,
        access_token: str,
        refresh_token: str | None = None,
        token_expires_at: datetime | None = None,
        oauth_scopes: str | None = None,
    ) -> EmailAccountRecord:
        row = EmAccountRow(
            user_id=user_id,
            address=address.lower(),
            provider=provider,
            token_ciphertext="",
            token_key_id=self._keyring.primary_kid,
            token_expires_at=token_expires_at,
            oauth_scopes=oauth_scopes,
        )
        self._session.add(row)
        await self._session.flush()
        row.token_ciphertext = self._keyring.encrypt_text(access_token, aad=mailbox_aad(row.id))
        if refresh_token:
            row.refresh_token_ciphertext = self._keyring.encrypt_text(
                refresh_token, aad=mailbox_refresh_aad(row.id)
            )
        checkpoint = EmSyncCheckpointRow(
            user_id=user_id,
            account_id=row.id,
            created_at=utcnow(),
            updated_at=utcnow(),
        )
        self._session.add(checkpoint)
        await self._session.flush()
        return _account_record(row)

    async def upsert_oauth_account(
        self,
        user_id: str,
        *,
        address: str,
        provider: str,
        access_token: str,
        refresh_token: str | None = None,
        token_expires_at: datetime | None = None,
        oauth_scopes: str | None = None,
    ) -> EmailAccountRecord:
        existing = await self._session.scalar(
            select(EmAccountRow).where(
                EmAccountRow.user_id == user_id,
                EmAccountRow.address == address.lower(),
            )
        )
        if existing is None:
            return await self.create_account(
                user_id,
                address=address,
                provider=provider,
                access_token=access_token,
                refresh_token=refresh_token,
                token_expires_at=token_expires_at,
                oauth_scopes=oauth_scopes,
            )
        existing.deleted_at = None
        existing.provider = provider
        existing.token_key_id = self._keyring.primary_kid
        existing.token_ciphertext = self._keyring.encrypt_text(
            access_token, aad=mailbox_aad(existing.id)
        )
        if refresh_token:
            existing.refresh_token_ciphertext = self._keyring.encrypt_text(
                refresh_token, aad=mailbox_refresh_aad(existing.id)
            )
        existing.token_expires_at = token_expires_at
        if oauth_scopes is not None:
            existing.oauth_scopes = oauth_scopes
        existing.last_error = None
        existing.consecutive_failures = 0
        await self._session.flush()
        return _account_record(existing)

    async def get_account(self, user_id: str, account_id: str) -> EmailAccountRecord | None:
        row = await self._session.scalar(
            select(EmAccountRow).where(
                EmAccountRow.user_id == user_id,
                EmAccountRow.id == account_id,
                EmAccountRow.deleted_at.is_(None),
            )
        )
        return _account_record(row) if row is not None else None

    async def update_account_settings(
        self, user_id: str, account_id: str, patch: dict[str, Any]
    ) -> EmailAccountRecord:
        row = await self._session.scalar(
            select(EmAccountRow).where(
                EmAccountRow.user_id == user_id,
                EmAccountRow.id == account_id,
                EmAccountRow.deleted_at.is_(None),
            )
        )
        if row is None:
            raise NotFound("account")
        for key in (
            "sync_enabled",
            "preferred_sync_hour_utc",
            "lookback_days",
            "notify_on_updates",
        ):
            if key in patch and patch[key] is not None:
                setattr(row, key, patch[key])
        await self._session.flush()
        return _account_record(row)

    async def delete_account(self, user_id: str, account_id: str) -> None:
        row = await self._session.scalar(
            select(EmAccountRow).where(
                EmAccountRow.user_id == user_id,
                EmAccountRow.id == account_id,
                EmAccountRow.deleted_at.is_(None),
            )
        )
        if row is None:
            raise NotFound("account")
        row.deleted_at = utcnow()
        row.sync_enabled = False
        await self._session.flush()

    async def account_token(self, user_id: str, account_id: str) -> str | None:
        row = await self._session.scalar(
            select(EmAccountRow).where(
                EmAccountRow.user_id == user_id,
                EmAccountRow.id == account_id,
                EmAccountRow.deleted_at.is_(None),
            )
        )
        if row is None:
            return None
        return self._keyring.decrypt_text(row.token_ciphertext, aad=mailbox_aad(row.id))

    async def account_refresh_token(self, user_id: str, account_id: str) -> str | None:
        row = await self._session.scalar(
            select(EmAccountRow).where(
                EmAccountRow.user_id == user_id,
                EmAccountRow.id == account_id,
                EmAccountRow.deleted_at.is_(None),
            )
        )
        if row is None or not row.refresh_token_ciphertext:
            return None
        return self._keyring.decrypt_text(
            row.refresh_token_ciphertext, aad=mailbox_refresh_aad(row.id)
        )

    async def update_account_tokens(
        self,
        user_id: str,
        account_id: str,
        *,
        access_token: str,
        refresh_token: str | None = None,
        token_expires_at: datetime | None = None,
    ) -> None:
        row = await self._session.scalar(
            select(EmAccountRow).where(
                EmAccountRow.user_id == user_id,
                EmAccountRow.id == account_id,
                EmAccountRow.deleted_at.is_(None),
            )
        )
        if row is None:
            raise NotFound("account")
        row.token_key_id = self._keyring.primary_kid
        row.token_ciphertext = self._keyring.encrypt_text(access_token, aad=mailbox_aad(row.id))
        if refresh_token:
            row.refresh_token_ciphertext = self._keyring.encrypt_text(
                refresh_token, aad=mailbox_refresh_aad(row.id)
            )
        if token_expires_at is not None:
            row.token_expires_at = token_expires_at
        await self._session.flush()

    async def get_checkpoint(self, user_id: str, account_id: str) -> SyncCheckpointRecord:
        row = await self._session.scalar(
            select(EmSyncCheckpointRow).where(
                EmSyncCheckpointRow.user_id == user_id,
                EmSyncCheckpointRow.account_id == account_id,
            )
        )
        if row is None:
            if await self.get_account(user_id, account_id) is None:
                raise NotFound("account")
            return SyncCheckpointRecord(account_id=account_id, last_uid=None, last_sync_at=None)
        return _checkpoint_record(row)

    async def save_checkpoint(
        self,
        user_id: str,
        account_id: str,
        *,
        last_uid: str | None,
        history_id: str | None = None,
        last_status: str | None = None,
        last_error: str | None = None,
    ) -> SyncCheckpointRecord:
        row = await self._session.scalar(
            select(EmSyncCheckpointRow).where(
                EmSyncCheckpointRow.user_id == user_id,
                EmSyncCheckpointRow.account_id == account_id,
            )
        )
        now = utcnow()
        if row is None:
            row = EmSyncCheckpointRow(
                user_id=user_id,
                account_id=account_id,
                last_uid=last_uid,
                history_id=history_id,
                last_status=last_status,
                last_error=last_error,
                last_sync_at=now,
                created_at=now,
                updated_at=now,
            )
            self._session.add(row)
        else:
            if last_uid is not None:
                row.last_uid = last_uid
            if history_id is not None:
                row.history_id = history_id
            row.last_status = last_status
            row.last_error = last_error
            row.last_sync_at = now
            row.updated_at = now
        await self._session.flush()
        return _checkpoint_record(row)

    async def touch_sync(self, user_id: str, account_id: str, *, error: str | None = None) -> None:
        row = await self._session.scalar(
            select(EmAccountRow).where(
                EmAccountRow.user_id == user_id,
                EmAccountRow.id == account_id,
                EmAccountRow.deleted_at.is_(None),
            )
        )
        if row is None:
            raise NotFound("account")
        row.last_sync_at = utcnow()
        if error:
            row.last_error = error[:400]
            row.consecutive_failures = int(row.consecutive_failures or 0) + 1
        else:
            row.last_error = None
            row.consecutive_failures = 0
        await self._session.flush()

    async def get_message_by_external_id(
        self, user_id: str, account_id: str, external_message_id: str
    ) -> dict[str, Any] | None:
        row = await self._session.scalar(
            select(EmMessageRow).where(
                EmMessageRow.user_id == user_id,
                EmMessageRow.account_id == account_id,
                EmMessageRow.external_message_id == external_message_id,
                EmMessageRow.deleted_at.is_(None),
            )
        )
        return _message_dict(row) if row is not None else None

    async def get_message(self, user_id: str, message_id: str) -> dict[str, Any] | None:
        row = await self._session.scalar(
            select(EmMessageRow).where(
                EmMessageRow.user_id == user_id,
                EmMessageRow.id == message_id,
                EmMessageRow.deleted_at.is_(None),
            )
        )
        return _message_dict(row) if row is not None else None

    async def create_message(
        self, user_id: str, account_id: str, data: dict[str, Any]
    ) -> dict[str, Any]:
        allowed = {
            "external_message_id",
            "thread_id",
            "sender_name",
            "sender_email",
            "recipient_email",
            "subject",
            "snippet",
            "received_at",
            "email_type",
            "suggested_status",
            "classification_confidence",
            "match_confidence",
            "match_state",
            "match_tier",
            "matched_application_id",
            "extracted_company",
            "extracted_role",
            "extracted_reference_id",
            "extracted_payload",
            "applied_to_application",
            "conflict_reason",
            "summary",
        }
        fields = {k: v for k, v in data.items() if k in allowed}
        row = EmMessageRow(user_id=user_id, account_id=account_id, **fields)
        self._session.add(row)
        await self._session.flush()
        return _message_dict(row)

    async def update_message(
        self, user_id: str, message_id: str, patch: dict[str, Any]
    ) -> dict[str, Any]:
        row = await self._session.scalar(
            select(EmMessageRow).where(
                EmMessageRow.user_id == user_id,
                EmMessageRow.id == message_id,
                EmMessageRow.deleted_at.is_(None),
            )
        )
        if row is None:
            raise NotFound("message")
        for key in (
            "email_type",
            "suggested_status",
            "classification_confidence",
            "match_confidence",
            "match_state",
            "match_tier",
            "matched_application_id",
            "extracted_company",
            "extracted_role",
            "extracted_reference_id",
            "extracted_payload",
            "applied_to_application",
            "conflict_reason",
            "summary",
        ):
            if key in patch:
                setattr(row, key, patch[key])
        await self._session.flush()
        return _message_dict(row)

    async def list_messages(
        self,
        user_id: str,
        *,
        application_id: str | None = None,
        match_state: str | None = None,
        only_job_related: bool = True,
        limit: int = 50,
    ) -> list[dict[str, Any]]:
        stmt = select(EmMessageRow).where(
            EmMessageRow.user_id == user_id,
            EmMessageRow.deleted_at.is_(None),
        )
        if application_id is not None:
            stmt = stmt.where(EmMessageRow.matched_application_id == application_id)
        if match_state is not None:
            if match_state == "review":
                stmt = stmt.where(EmMessageRow.match_state.in_(("needs_review", "conflict")))
            else:
                stmt = stmt.where(EmMessageRow.match_state == match_state)
        if only_job_related:
            stmt = stmt.where(EmMessageRow.email_type != "marketing_or_unrelated")
        stmt = stmt.order_by(desc(EmMessageRow.received_at), desc(EmMessageRow.created_at)).limit(
            max(1, min(limit, 200))
        )
        rows = await self._session.scalars(stmt)
        return [_message_dict(row) for row in rows]

    async def count_messages_by_state(self, user_id: str) -> dict[str, int]:
        rows = await self._session.execute(
            select(EmMessageRow.match_state, func.count(EmMessageRow.id))
            .where(
                EmMessageRow.user_id == user_id,
                EmMessageRow.deleted_at.is_(None),
                EmMessageRow.email_type != "marketing_or_unrelated",
            )
            .group_by(EmMessageRow.match_state)
        )
        return {str(state): int(cnt) for state, cnt in rows.all()}

    async def create_sync_log(
        self, user_id: str, account_id: str, data: dict[str, Any]
    ) -> dict[str, Any]:
        row = EmSyncLogRow(
            user_id=user_id,
            account_id=account_id,
            trigger=str(data.get("trigger") or "manual"),
            status=str(data.get("status") or "completed"),
            messages_fetched=int(data.get("messages_fetched") or 0),
            messages_new=int(data.get("messages_new") or 0),
            job_emails_found=int(data.get("job_emails_found") or 0),
            applications_updated=int(data.get("applications_updated") or 0),
            review_items_created=int(data.get("review_items_created") or 0),
            conflicts_found=int(data.get("conflicts_found") or 0),
            error_message=(str(data["error_message"])[:400] if data.get("error_message") else None),
            started_at=data.get("started_at") or utcnow(),
            finished_at=data.get("finished_at") or utcnow(),
        )
        self._session.add(row)
        await self._session.flush()
        return _sync_log_dict(row)

    async def list_sync_logs(self, user_id: str, *, limit: int = 20) -> list[dict[str, Any]]:
        rows = await self._session.scalars(
            select(EmSyncLogRow)
            .where(EmSyncLogRow.user_id == user_id)
            .order_by(desc(EmSyncLogRow.started_at))
            .limit(max(1, min(limit, 100)))
        )
        return [_sync_log_dict(row) for row in rows]


def _account_record(row: EmAccountRow) -> EmailAccountRecord:
    return EmailAccountRecord(
        id=row.id,
        user_id=row.user_id,
        address=row.address,
        provider=row.provider,
        created_at=row.created_at,
        last_sync_at=row.last_sync_at,
        sync_enabled=row.sync_enabled,
        preferred_sync_hour_utc=row.preferred_sync_hour_utc,
        lookback_days=row.lookback_days,
        notify_on_updates=row.notify_on_updates,
        oauth_scopes=row.oauth_scopes,
        token_expires_at=row.token_expires_at,
        last_error=row.last_error,
        consecutive_failures=row.consecutive_failures,
    )


def _checkpoint_record(row: EmSyncCheckpointRow) -> SyncCheckpointRecord:
    return SyncCheckpointRecord(
        account_id=row.account_id,
        last_uid=row.last_uid,
        last_sync_at=row.last_sync_at,
        history_id=row.history_id,
        last_status=row.last_status,
        last_error=row.last_error,
    )


def _message_dict(row: EmMessageRow) -> dict[str, Any]:
    return {
        "id": row.id,
        "account_id": row.account_id,
        "external_message_id": row.external_message_id,
        "thread_id": row.thread_id,
        "sender_name": row.sender_name,
        "sender_email": row.sender_email,
        "recipient_email": row.recipient_email,
        "subject": row.subject,
        "snippet": row.snippet,
        "received_at": row.received_at,
        "email_type": row.email_type,
        "suggested_status": row.suggested_status,
        "classification_confidence": row.classification_confidence,
        "match_confidence": row.match_confidence,
        "match_state": row.match_state,
        "match_tier": row.match_tier,
        "matched_application_id": row.matched_application_id,
        "extracted_company": row.extracted_company,
        "extracted_role": row.extracted_role,
        "extracted_reference_id": row.extracted_reference_id,
        "extracted_payload": row.extracted_payload,
        "applied_to_application": row.applied_to_application,
        "conflict_reason": row.conflict_reason,
        "summary": row.summary,
        "created_at": row.created_at,
    }


def _sync_log_dict(row: EmSyncLogRow) -> dict[str, Any]:
    return {
        "id": row.id,
        "account_id": row.account_id,
        "trigger": row.trigger,
        "status": row.status,
        "messages_fetched": row.messages_fetched,
        "messages_new": row.messages_new,
        "job_emails_found": row.job_emails_found,
        "applications_updated": row.applications_updated,
        "review_items_created": row.review_items_created,
        "conflicts_found": row.conflicts_found,
        "error_message": row.error_message,
        "started_at": row.started_at,
        "finished_at": row.finished_at,
    }
