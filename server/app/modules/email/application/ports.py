from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Any, Protocol


@dataclass(frozen=True, slots=True)
class SyncMessage:
    uid: str
    subject: str
    snippet: str
    external_message_id: str | None = None
    thread_id: str | None = None
    sender_name: str | None = None
    sender_email: str | None = None
    recipient_email: str | None = None
    body_text: str | None = None
    received_at: datetime | None = None


@dataclass(frozen=True, slots=True)
class SyncBatch:
    messages: tuple[SyncMessage, ...]
    next_uid: str | None
    next_history_id: str | None = None
    status_label: str = "completed"


@dataclass(frozen=True, slots=True)
class OAuthTokenBundle:
    access_token: str
    refresh_token: str | None
    expires_at: datetime | None
    scopes: str | None
    email_address: str


@dataclass(frozen=True, slots=True)
class EmailAccountRecord:
    id: str
    address: str
    provider: str
    created_at: datetime
    last_sync_at: datetime | None
    sync_enabled: bool = True
    preferred_sync_hour_utc: int = 9
    lookback_days: int = 14
    notify_on_updates: bool = True
    oauth_scopes: str | None = None
    token_expires_at: datetime | None = None
    last_error: str | None = None
    consecutive_failures: int = 0
    user_id: str = ""


@dataclass(frozen=True, slots=True)
class SyncCheckpointRecord:
    account_id: str
    last_uid: str | None
    last_sync_at: datetime | None
    history_id: str | None = None
    last_status: str | None = None
    last_error: str | None = None


class EmailProviderPort(Protocol):
    provider_id: str

    async def sync(
        self,
        *,
        address: str,
        access_token: str,
        since_uid: str | None,
        since_history_id: str | None = None,
        lookback_days: int = 14,
        limit: int = 25,
    ) -> SyncBatch: ...


class GmailOAuthPort(EmailProviderPort, Protocol):
    def is_configured(self) -> bool: ...

    def configured_redirect_uri(self) -> str: ...

    def build_auth_url(
        self,
        *,
        state: str,
        code_challenge: str,
        redirect_uri: str | None = None,
    ) -> str: ...

    async def exchange_code(
        self,
        *,
        code: str,
        code_verifier: str,
        redirect_uri: str | None = None,
    ) -> OAuthTokenBundle: ...

    async def refresh_access_token(self, *, refresh_token: str) -> OAuthTokenBundle: ...


class EmailRepository(Protocol):
    async def list_accounts(self, user_id: str) -> list[EmailAccountRecord]: ...

    async def list_due_accounts(
        self, *, current_hour_utc: int, now: datetime
    ) -> list[EmailAccountRecord]: ...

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
    ) -> EmailAccountRecord: ...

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
    ) -> EmailAccountRecord: ...

    async def get_account(self, user_id: str, account_id: str) -> EmailAccountRecord | None: ...

    async def update_account_settings(
        self, user_id: str, account_id: str, patch: dict[str, Any]
    ) -> EmailAccountRecord: ...

    async def delete_account(self, user_id: str, account_id: str) -> None: ...

    async def account_token(self, user_id: str, account_id: str) -> str | None: ...

    async def account_refresh_token(self, user_id: str, account_id: str) -> str | None: ...

    async def update_account_tokens(
        self,
        user_id: str,
        account_id: str,
        *,
        access_token: str,
        refresh_token: str | None = None,
        token_expires_at: datetime | None = None,
    ) -> None: ...

    async def get_checkpoint(self, user_id: str, account_id: str) -> SyncCheckpointRecord: ...

    async def save_checkpoint(
        self,
        user_id: str,
        account_id: str,
        *,
        last_uid: str | None,
        history_id: str | None = None,
        last_status: str | None = None,
        last_error: str | None = None,
    ) -> SyncCheckpointRecord: ...

    async def touch_sync(
        self, user_id: str, account_id: str, *, error: str | None = None
    ) -> None: ...

    async def get_message_by_external_id(
        self, user_id: str, account_id: str, external_message_id: str
    ) -> dict[str, Any] | None: ...

    async def get_message(self, user_id: str, message_id: str) -> dict[str, Any] | None: ...

    async def create_message(
        self, user_id: str, account_id: str, data: dict[str, Any]
    ) -> dict[str, Any]: ...

    async def update_message(
        self, user_id: str, message_id: str, patch: dict[str, Any]
    ) -> dict[str, Any]: ...

    async def list_messages(
        self,
        user_id: str,
        *,
        application_id: str | None = None,
        match_state: str | None = None,
        only_job_related: bool = True,
        limit: int = 50,
    ) -> list[dict[str, Any]]: ...

    async def count_messages_by_state(self, user_id: str) -> dict[str, int]: ...

    async def create_sync_log(
        self, user_id: str, account_id: str, data: dict[str, Any]
    ) -> dict[str, Any]: ...

    async def list_sync_logs(self, user_id: str, *, limit: int = 20) -> list[dict[str, Any]]: ...
