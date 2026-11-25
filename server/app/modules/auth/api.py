"""Public contract of the auth module (used by admin and the CLI)."""

from __future__ import annotations

from typing import Protocol

from app.core.container import ServiceKey
from app.modules.auth.application.bootstrap import (
    BootstrapResult,
    WeakBootstrapSecret,
    token_problems,
)


class AuthAdmin(Protocol):
    async def revoke_all(self, user_id: str, *, keep: str | None, reason: str) -> int: ...

    async def send_password_reset(self, user_id: str) -> bool: ...

    async def invite(self, email: str, *, roles: frozenset[str], invited_by: str | None) -> str: ...


class AdminBootstrap(Protocol):
    async def admin_count(self) -> int: ...

    async def run(
        self, *, email: str, password: str | None = None, token: str | None = None
    ) -> BootstrapResult: ...


AUTH_ADMIN = ServiceKey[AuthAdmin]("auth.admin")
BOOTSTRAP = ServiceKey[AdminBootstrap]("auth.bootstrap")

__all__ = [
    "AUTH_ADMIN",
    "BOOTSTRAP",
    "AdminBootstrap",
    "AuthAdmin",
    "BootstrapResult",
    "WeakBootstrapSecret",
    "token_problems",
]
