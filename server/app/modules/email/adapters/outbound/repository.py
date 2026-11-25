from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import utcnow
from app.core.ports import NotFound
from app.core.security.crypto import KeyRing
from app.modules.email.adapters.outbound.models import EmAccountRow, EmSyncCheckpointRow
from app.modules.email.application.ports import EmailAccountRecord, SyncCheckpointRecord
from app.modules.email.domain.accounts import mailbox_aad


class SqlEmailRepository:
    def __init__(self, session: AsyncSession, keyring: KeyRing) -> None:
        self._session = session
        self._keyring = keyring

    async def list_accounts(self, user_id: str) -> list[EmailAccountRecord]:
        rows = await self._session.scalars(
            select(EmAccountRow).where(
                EmAccountRow.user_id == user_id,
                EmAccountRow.deleted_at.is_(None),
            )
        )
        return [_account_record(row) for row in rows]

    async def create_account(
        self, user_id: str, *, address: str, provider: str, access_token: str
    ) -> EmailAccountRecord:
        row = EmAccountRow(
            user_id=user_id,
            address=address.lower(),
            provider=provider,
            token_ciphertext="",
            token_key_id=self._keyring.primary_kid,
        )
        self._session.add(row)
        await self._session.flush()
        row.token_ciphertext = self._keyring.encrypt_text(access_token, aad=mailbox_aad(row.id))
        checkpoint = EmSyncCheckpointRow(
            user_id=user_id,
            account_id=row.id,
            created_at=utcnow(),
            updated_at=utcnow(),
        )
        self._session.add(checkpoint)
        await self._session.flush()
        return _account_record(row)

    async def get_account(self, user_id: str, account_id: str) -> EmailAccountRecord | None:
        row = await self._session.scalar(
            select(EmAccountRow).where(
                EmAccountRow.user_id == user_id,
                EmAccountRow.id == account_id,
                EmAccountRow.deleted_at.is_(None),
            )
        )
        return _account_record(row) if row is not None else None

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
        return SyncCheckpointRecord(
            account_id=row.account_id,
            last_uid=row.last_uid,
            last_sync_at=row.last_sync_at,
        )

    async def save_checkpoint(
        self, user_id: str, account_id: str, *, last_uid: str | None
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
                last_sync_at=now,
                created_at=now,
                updated_at=now,
            )
            self._session.add(row)
        else:
            row.last_uid = last_uid
            row.last_sync_at = now
            row.updated_at = now
        await self._session.flush()
        return SyncCheckpointRecord(
            account_id=row.account_id, last_uid=row.last_uid, last_sync_at=row.last_sync_at
        )

    async def touch_sync(self, user_id: str, account_id: str) -> None:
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


def _account_record(row: EmAccountRow) -> EmailAccountRecord:
    return EmailAccountRecord(
        id=row.id,
        address=row.address,
        provider=row.provider,
        created_at=row.created_at,
        last_sync_at=row.last_sync_at,
    )
