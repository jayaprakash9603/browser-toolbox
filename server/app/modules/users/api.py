"""Public contract of the users module (used by auth and admin)."""

from __future__ import annotations

from typing import Protocol

from app.core.container import ServiceKey
from app.core.ports import RepoKey
from app.core.query import FieldSpec, Resource
from app.modules.users.application.ports import UserRepository, UserSettingsRepository
from app.modules.users.domain.users import (
    ROLES,
    AvatarValidationError,
    EmailTaken,
    LastAdmin,
    User,
    UserStatus,
    mask_email,
    normalize_email,
)

USER_REPO = RepoKey[UserRepository]("users.users")
USER_SETTINGS_REPO = RepoKey[UserSettingsRepository]("users.settings")


class SessionRevoker(Protocol):
    """Auth implements this so users can end sessions without depending on the auth module."""

    async def revoke_all(self, user_id: str, *, keep: str | None, reason: str) -> int: ...


SESSION_REVOKER = ServiceKey[SessionRevoker]("users.session_revoker")

USERS_RESOURCE = Resource(
    name="users",
    fields=(
        FieldSpec("id", "id"),
        FieldSpec("email", "string", sortable=True, ops=None),
        FieldSpec("status", "enum", values=("active", "suspended", "deleted")),
        FieldSpec("role", "enum", values=ROLES, ops=None),
        FieldSpec("verified", "bool"),
        FieldSpec("created_at", "datetime", sortable=True),
        FieldSpec("last_login_at", "datetime", nullable=True),
    ),
    default_sort=("-created_at",),
    searchable=True,
)

__all__ = [
    "ROLES",
    "SESSION_REVOKER",
    "USERS_RESOURCE",
    "USER_REPO",
    "USER_SETTINGS_REPO",
    "AvatarValidationError",
    "EmailTaken",
    "LastAdmin",
    "SessionRevoker",
    "User",
    "UserRepository",
    "UserSettingsRepository",
    "UserStatus",
    "mask_email",
    "normalize_email",
]
