"""Sessions, refresh-token families and one-time tokens. Pure rules, no frameworks."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Literal

Purpose = Literal["password_reset", "email_verify", "admin_bootstrap", "invitation"]


@dataclass(frozen=True, slots=True)
class OneTimeToken:
    id: str
    purpose: Purpose
    user_id: str
    expires_at: datetime
    consumed_at: datetime | None
    created_at: datetime

    def state(self, now: datetime) -> Literal["usable", "expired", "used"]:
        if self.consumed_at is not None:
            return "used"
        if self.expires_at <= now:
            return "expired"
        return "usable"


@dataclass(frozen=True, slots=True)
class SessionRecord:
    """A signed-in device. The session is the refresh-token family: revoking it ends every token
    that was ever rotated from it."""

    id: str
    user_id: str
    remember: bool
    created_at: datetime
    last_seen_at: datetime
    expires_at: datetime
    revoked_at: datetime | None
    revoke_reason: str | None
    user_agent: str | None

    def active(self, now: datetime) -> bool:
        return self.revoked_at is None and self.expires_at > now


@dataclass(frozen=True, slots=True)
class RefreshRecord:
    id: str
    session_id: str
    expires_at: datetime
    used_at: datetime | None
    revoked_at: datetime | None


RefreshDecision = Literal["rotate", "reuse", "expired", "revoked"]


def refresh_decision(
    token: RefreshRecord, session: SessionRecord | None, now: datetime
) -> RefreshDecision:
    """A refresh token is single-use. Presenting one twice means it leaked (or two clients
    raced), so the whole family is revoked."""
    if session is None or session.revoked_at is not None or token.revoked_at is not None:
        return "revoked"
    if token.used_at is not None:
        return "reuse"
    if token.expires_at <= now or session.expires_at <= now:
        return "expired"
    return "rotate"
