from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Protocol

from app.core.ports import RepoKey
from app.modules.auth.domain.tokens import OneTimeToken, Purpose, RefreshRecord, SessionRecord


class SessionRepository(Protocol):
    async def create(
        self,
        *,
        user_id: str,
        remember: bool,
        expires_at: datetime,
        ip_fingerprint: str | None,
        user_agent: str | None,
    ) -> SessionRecord: ...

    async def get(self, session_id: str) -> SessionRecord | None: ...

    async def touch(self, session_id: str, at: datetime) -> None: ...

    async def revoke(self, session_id: str, *, at: datetime, reason: str) -> None: ...

    async def revoke_all(
        self, user_id: str, *, at: datetime, reason: str, keep: str | None = None
    ) -> list[str]:
        """Revokes every active session of a user (except `keep`) and returns their ids."""
        ...

    async def list_active(self, user_id: str, now: datetime) -> list[SessionRecord]: ...


class RefreshTokenRepository(Protocol):
    async def add(
        self, *, session_id: str, token_hash: str, parent_id: str | None, expires_at: datetime
    ) -> str: ...

    async def by_hash(self, token_hash: str) -> RefreshRecord | None: ...

    async def mark_used(self, token_id: str, at: datetime) -> bool:
        """Atomic: true only for the one caller that flipped `used_at` from NULL."""
        ...

    async def revoke_sessions(self, session_ids: list[str], at: datetime) -> None: ...


class OneTimeTokenRepository(Protocol):
    async def add(
        self,
        *,
        purpose: Purpose,
        user_id: str,
        token_hash: str,
        expires_at: datetime,
        meta: Mapping[str, Any] | None = None,
    ) -> str: ...

    async def by_hash(self, purpose: Purpose, token_hash: str) -> OneTimeToken | None: ...

    async def consume(self, token_id: str, at: datetime) -> bool:
        """Atomic single use: false if it was already consumed (concurrent redemption)."""
        ...

    async def invalidate(self, user_id: str, purpose: Purpose, at: datetime) -> None: ...

    async def latest(self, user_id: str, purpose: Purpose) -> tuple[OneTimeToken, str] | None:
        """Most recent token of a purpose with its stored hash."""
        ...

    async def count_since(self, user_id: str, purpose: Purpose, since: datetime) -> int: ...


class IdentityRepository(Protocol):
    async def find(self, provider: str, subject: str) -> str | None: ...

    async def link(self, provider: str, subject: str, user_id: str) -> None: ...

    async def providers_for(self, user_id: str) -> list[str]: ...


class SecurityMailer(Protocol):
    async def verification(self, to: str, link: str) -> None: ...

    async def password_reset(self, to: str, link: str) -> None: ...

    async def password_changed(self, to: str) -> None: ...

    async def account_exists(self, to: str) -> None: ...

    async def invitation(self, to: str, link: str) -> None: ...


@dataclass(frozen=True, slots=True)
class ExternalIdentity:
    provider: str
    subject: str
    email: str
    email_verified: bool
    name: str | None
    picture: str | None = None


class IdentityProvider(Protocol):
    async def exchange(
        self, *, code: str, code_verifier: str, redirect_uri: str
    ) -> ExternalIdentity: ...


class Links(Protocol):
    def reset(self, token: str) -> str: ...

    def verify(self, token: str) -> str: ...


SESSION_REPO = RepoKey[SessionRepository]("auth.sessions")
REFRESH_REPO = RepoKey[RefreshTokenRepository]("auth.refresh_tokens")
TOKEN_REPO = RepoKey[OneTimeTokenRepository]("auth.one_time_tokens")
IDENTITY_REPO = RepoKey[IdentityRepository]("auth.identities")
