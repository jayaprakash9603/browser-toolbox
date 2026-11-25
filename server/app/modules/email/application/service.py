from __future__ import annotations

from typing import Any

from app.core.ports import NotFound, UowFactory
from app.modules.email.api import EMAIL_REPO
from app.modules.email.application.ports import (
    EmailAccountRecord,
    EmailProviderPort,
    SyncCheckpointRecord,
)


class EmailService:
    def __init__(self, uow: UowFactory, provider: EmailProviderPort) -> None:
        self._uow = uow
        self._provider = provider

    @property
    def provider_id(self) -> str:
        return self._provider.provider_id

    async def list_accounts(self, user_id: str) -> list[EmailAccountRecord]:
        async with self._uow() as work:
            return await work.repo(EMAIL_REPO).list_accounts(user_id)

    async def connect_account(
        self, user_id: str, *, address: str, access_token: str
    ) -> EmailAccountRecord:
        async with self._uow() as work:
            account = await work.repo(EMAIL_REPO).create_account(
                user_id,
                address=address,
                provider=self._provider.provider_id,
                access_token=access_token,
            )
            await work.commit()
        return account

    async def sync_account(self, user_id: str, account_id: str) -> dict[str, Any]:
        async with self._uow() as work:
            repo = work.repo(EMAIL_REPO)
            account = await repo.get_account(user_id, account_id)
            if account is None:
                raise NotFound("account")
            token = await repo.account_token(user_id, account_id)
            if token is None:
                raise NotFound("account")
            checkpoint = await repo.get_checkpoint(user_id, account_id)
            batch = await self._provider.sync(
                address=account.address,
                access_token=token,
                since_uid=checkpoint.last_uid,
            )
            await repo.save_checkpoint(user_id, account_id, last_uid=batch.next_uid)
            await repo.touch_sync(user_id, account_id)
            await work.commit()
        return {
            "account_id": account_id,
            "provider": self._provider.provider_id,
            "messages": [
                {"uid": message.uid, "subject": message.subject, "snippet": message.snippet}
                for message in batch.messages
            ],
            "next_uid": batch.next_uid,
            "status": "stub",
        }

    async def checkpoint(self, user_id: str, account_id: str) -> SyncCheckpointRecord:
        async with self._uow() as work:
            account = await work.repo(EMAIL_REPO).get_account(user_id, account_id)
            if account is None:
                raise NotFound("account")
            return await work.repo(EMAIL_REPO).get_checkpoint(user_id, account_id)
