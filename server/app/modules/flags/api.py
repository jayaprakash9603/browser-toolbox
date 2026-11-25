"""Public contract of the flags module."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Literal, Protocol

from app.core.container import ServiceKey

Scope = Literal["global", "user"]


@dataclass(frozen=True, slots=True)
class FlagOverride:
    key: str
    scope: Scope
    user_id: str | None
    enabled: bool
    note: str | None
    updated_by: str | None
    updated_at: datetime


@dataclass(frozen=True, slots=True)
class FlagDefinition:
    key: str
    module: str
    description: str
    default: bool
    public: bool


class FlagAdmin(Protocol):
    def definitions(self) -> list[FlagDefinition]: ...

    async def overrides(self) -> list[FlagOverride]: ...

    async def set(
        self,
        key: str,
        enabled: bool,
        *,
        scope: Scope,
        user_id: str | None,
        actor_id: str | None,
        note: str | None = None,
    ) -> FlagOverride: ...

    async def clear(
        self, key: str, *, scope: Scope, user_id: str | None, actor_id: str | None
    ) -> bool: ...


FLAG_ADMIN = ServiceKey[FlagAdmin]("flags.admin")
