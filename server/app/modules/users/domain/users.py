"""Account rules shared by auth and admin. Pure: no framework imports."""

from __future__ import annotations

from dataclasses import dataclass, field, replace
from datetime import datetime, timedelta
from typing import Literal

UserStatus = Literal["active", "suspended", "deleted"]
ROLES = ("user", "admin")
LOCK_AFTER_FAILURES = 10
LOCK_DURATION = timedelta(minutes=15)


class EmailTaken(Exception):
    """Another account already uses this address (raised by repositories on unique conflicts)."""


class LastAdmin(Exception):
    """The change would leave the deployment without an active administrator."""


class AvatarValidationError(ValueError):
    """Raised when an uploaded avatar violates type or size policy."""


def normalize_email(raw: str) -> str:
    return raw.strip().lower()


def mask_email(email: str) -> str:
    local, _, domain = email.partition("@")
    visible = local[:1] if len(local) <= 2 else local[:2]
    return f"{visible}{'*' * max(len(local) - len(visible), 1)}@{domain}"


@dataclass(frozen=True, slots=True)
class User:
    id: str
    email: str
    display_name: str | None
    password_hash: str | None
    status: UserStatus
    roles: frozenset[str]
    email_verified_at: datetime | None = None
    must_change_password: bool = False
    failed_login_count: int = 0
    locked_until: datetime | None = None
    last_login_at: datetime | None = None
    perm_version: int = 1
    created_at: datetime | None = None
    updated_at: datetime | None = None
    avatar_url: str | None = None
    google_picture_url: str | None = None
    tags: tuple[str, ...] = field(default=())

    @property
    def verified(self) -> bool:
        return self.email_verified_at is not None

    @property
    def avatar_uploaded(self) -> bool:
        return bool(self.avatar_url and self.avatar_url.startswith("upload:"))

    @property
    def picture_url(self) -> str | None:
        if self.avatar_uploaded:
            return None
        return self.google_picture_url

    @property
    def is_admin(self) -> bool:
        return "admin" in self.roles

    def locked(self, now: datetime) -> bool:
        return self.locked_until is not None and self.locked_until > now

    def after_failed_login(self, now: datetime) -> User:
        failures = self.failed_login_count + 1
        locked_until = now + LOCK_DURATION if failures >= LOCK_AFTER_FAILURES else self.locked_until
        return replace(self, failed_login_count=failures, locked_until=locked_until)

    def after_login(self, now: datetime) -> User:
        return replace(self, failed_login_count=0, locked_until=None, last_login_at=now)
