from __future__ import annotations

import time
from collections.abc import Mapping

from sqlalchemy import delete, select

from app.core.db import Database
from app.core.plugins.runtime import ModuleRuntime
from app.core.runtime.config import RuntimeControl
from app.modules.flags.adapters.outbound.models import FeatureFlagRow
from app.modules.flags.api import FlagDefinition, FlagOverride, Scope

CACHE_TTL_S = 5.0


def _override(row: FeatureFlagRow) -> FlagOverride:
    return FlagOverride(
        key=row.key,
        scope=row.scope,  # type: ignore[arg-type]
        user_id=row.subject or None,
        enabled=row.enabled,
        note=row.note,
        updated_by=row.updated_by,
        updated_at=row.updated_at,
    )


class FlagService:
    """Stores global and per-user overrides and evaluates them (user beats global). Every change
    bumps the runtime config version so capability manifests refresh everywhere."""

    def __init__(self, db: Database, modules: ModuleRuntime, runtime: RuntimeControl) -> None:
        self._db = db
        self._modules = modules
        self._runtime = runtime
        self._global: tuple[float, dict[str, bool]] | None = None
        self._users: dict[str, tuple[float, dict[str, bool]]] = {}

    def definitions(self) -> list[FlagDefinition]:
        found: list[FlagDefinition] = []
        for plugin in self._modules.installed():
            info = plugin.info
            found.append(
                FlagDefinition(
                    key=info.key,
                    module=info.id,
                    description=f"Kill switch for {info.name}",
                    default=True,
                    public=False,
                )
            )
            for spec in self._modules.features.get(info.id, ()):
                found.append(
                    FlagDefinition(
                        key=f"{info.key}.{spec.name}",
                        module=info.id,
                        description=spec.description,
                        default=spec.default,
                        public=spec.public,
                    )
                )
        return found

    def _known(self, key: str) -> bool:
        return any(definition.key == key for definition in self.definitions())

    async def _load(self, scope: Scope, subject: str) -> dict[str, bool]:
        async with self._db.session() as session:
            rows = await session.execute(
                select(FeatureFlagRow.key, FeatureFlagRow.enabled).where(
                    FeatureFlagRow.scope == scope, FeatureFlagRow.subject == subject
                )
            )
            return {row.key: row.enabled for row in rows}

    async def overrides_for(self, user_id: str | None) -> Mapping[str, bool]:
        now = time.monotonic()
        if self._global is None or now - self._global[0] > CACHE_TTL_S:
            self._global = (now, await self._load("global", ""))
        merged = dict(self._global[1])
        if user_id:
            cached = self._users.get(user_id)
            if cached is None or now - cached[0] > CACHE_TTL_S:
                if len(self._users) > 10_000:
                    self._users.clear()
                cached = (now, await self._load("user", user_id))
                self._users[user_id] = cached
            merged.update(cached[1])
        return merged

    def invalidate(self) -> None:
        self._global = None
        self._users.clear()

    async def overrides(self) -> list[FlagOverride]:
        async with self._db.session() as session:
            rows = (
                await session.execute(
                    select(FeatureFlagRow).order_by(FeatureFlagRow.key, FeatureFlagRow.scope)
                )
            ).scalars()
            return [_override(row) for row in rows]

    async def set(
        self,
        key: str,
        enabled: bool,
        *,
        scope: Scope,
        user_id: str | None,
        actor_id: str | None,
        note: str | None = None,
    ) -> FlagOverride:
        if not self._known(key):
            raise KeyError(key)
        if (scope == "user") != (user_id is not None):
            raise ValueError("user overrides need a user id; global overrides must not have one")
        subject = user_id or ""
        async with self._db.transaction() as session:
            row = (
                await session.execute(
                    select(FeatureFlagRow).where(
                        FeatureFlagRow.key == key,
                        FeatureFlagRow.scope == scope,
                        FeatureFlagRow.subject == subject,
                    )
                )
            ).scalar_one_or_none()
            if row is None:
                row = FeatureFlagRow(key=key, scope=scope, subject=subject, enabled=enabled)
                session.add(row)
            row.enabled = enabled
            row.note = note
            row.updated_by = actor_id
            await session.flush()
            result = _override(row)
        self.invalidate()
        await self._runtime.bump(f"flags:{key}", actor_id=actor_id)
        return result

    async def clear(
        self, key: str, *, scope: Scope, user_id: str | None, actor_id: str | None
    ) -> bool:
        async with self._db.transaction() as session:
            result = await session.execute(
                delete(FeatureFlagRow).where(
                    FeatureFlagRow.key == key,
                    FeatureFlagRow.scope == scope,
                    FeatureFlagRow.subject == (user_id or ""),
                )
            )
        removed = bool(getattr(result, "rowcount", 0))
        if removed:
            self.invalidate()
            await self._runtime.bump(f"flags:{key}", actor_id=actor_id)
        return removed
