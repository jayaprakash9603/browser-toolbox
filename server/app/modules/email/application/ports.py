from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Protocol


@dataclass(frozen=True, slots=True)
class SyncMessage:
    uid: str
    subject: str
    snippet: str


@dataclass(frozen=True, slots=True)
class SyncBatch:
    messages: tuple[SyncMessage, ...]
    next_uid: str | None


@dataclass(frozen=True, slots=True)
class EmailAccountRecord:
    id: str
    address: str
    provider: str
    created_at: datetime
    last_sync_at: datetime | None


@dataclass(frozen=True, slots=True)
class SyncCheckpointRecord:
    account_id: str
    last_uid: str | None
    last_sync_at: datetime | None


class EmailProviderPort(Protocol):
    provider_id: str

    async def sync(
        self,
        *,
        address: str,
        access_token: str,
        since_uid: str | None,
        limit: int = 25,
    ) -> SyncBatch: ...


class EmailRepository(Protocol):
    async def list_accounts(self, user_id: str) -> list[EmailAccountRecord]: ...

    async def create_account(
        self, user_id: str, *, address: str, provider: str, access_token: str
    ) -> EmailAccountRecord: ...

    async def get_account(self, user_id: str, account_id: str) -> EmailAccountRecord | None: ...

    async def account_token(self, user_id: str, account_id: str) -> str | None: ...

    async def get_checkpoint(self, user_id: str, account_id: str) -> SyncCheckpointRecord: ...

    async def save_checkpoint(
        self, user_id: str, account_id: str, *, last_uid: str | None
    ) -> SyncCheckpointRecord: ...

    async def touch_sync(self, user_id: str, account_id: str) -> None: ...
