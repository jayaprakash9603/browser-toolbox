from __future__ import annotations

from collections.abc import Mapping
from datetime import datetime
from typing import Any, Protocol

from app.core.query import CollectionQuery, PageResult
from app.modules.users.domain.users import User, UserStatus


class UserRepository(Protocol):
    async def by_id(self, user_id: str) -> User | None: ...

    async def by_email(self, email: str) -> User | None: ...

    async def create(
        self,
        *,
        email: str,
        password_hash: str | None,
        display_name: str | None,
        roles: frozenset[str],
        verified_at: datetime | None,
        must_change_password: bool,
    ) -> User: ...

    async def save_login_state(self, user: User) -> None:
        """Persists failed-login counters, lock and last-login time."""
        ...

    async def set_password(
        self, user_id: str, password_hash: str, *, must_change: bool
    ) -> None: ...

    async def mark_verified(self, user_id: str, at: datetime) -> None: ...

    async def set_status(self, user_id: str, status: UserStatus) -> None: ...

    async def set_roles(
        self, user_id: str, roles: frozenset[str], *, granted_by: str | None
    ) -> None:
        """Replaces roles and bumps `perm_version` so cached permissions refresh."""
        ...

    async def update_profile(self, user_id: str, *, display_name: str | None) -> None: ...

    async def set_avatar_fields(
        self,
        user_id: str,
        *,
        avatar_url: str | object | None = ...,
        google_picture_url: str | object | None = ...,
    ) -> None: ...

    async def count_with_role(self, role: str, *, lock: bool = False) -> int:
        """Active, non-deleted holders of a role; `lock` holds their rows until commit so two
        admins cannot demote each other at the same time."""
        ...

    async def list(self, query: CollectionQuery, *, principal: str) -> PageResult[User]: ...

    async def stats(self) -> dict[str, int]:
        """Counts for the admin overview: total, active, suspended, verified, admins."""
        ...

    async def soft_delete(self, user_id: str, at: datetime) -> None: ...


class AvatarStore(Protocol):
    def save(self, user_id: str, *, content_type: str | None, data: bytes) -> str: ...

    def read(self, user_id: str, marker: str) -> tuple[bytes, str]: ...

    def clear(self, user_id: str) -> None: ...


class UserSettingsRepository(Protocol):
    async def all_for(self, user_id: str) -> tuple[int, dict[str, Mapping[str, Any]]]:
        """Returns (version, values by module key)."""
        ...

    async def save(
        self, user_id: str, values: Mapping[str, Mapping[str, Any]], *, expected_version: int | None
    ) -> int: ...
