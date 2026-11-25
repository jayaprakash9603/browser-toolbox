"""Runtime configuration: admin-editable module settings without a redeploy.

Boot configuration (YAML + environment) provides defaults; overrides live in
`runtime_config_overrides`, and every change writes a full snapshot to
`runtime_config_revisions`. A PATCH is validated as a whole (keys, reload modes, value schemas,
module dependency graph), committed atomically, bumps `config_version` and publishes
`capabilities.changed`. Other processes notice the new version by polling and reconcile."""

from __future__ import annotations

import asyncio
import contextlib
from collections.abc import Awaitable, Callable, Mapping
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Literal

import structlog
from pydantic import SecretStr
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError

from app.core.config import Settings
from app.core.db.engine import Database
from app.core.db.tables import RuntimeOverrideRow, RuntimeRevisionRow
from app.core.plugins.loader import ModuleGraphError, plan_modules
from app.core.plugins.runtime import ModuleRuntime
from app.core.ports import StaleVersion

log = structlog.get_logger("app.runtime_config")
ReloadMode = Literal["immediate", "next_request", "scheduled", "restart_required"]
Publish = Callable[[str, Mapping[str, Any]], Awaitable[None]]


@dataclass(frozen=True, slots=True)
class SettingDescriptor:
    key: str
    owner: str
    schema: Mapping[str, Any]
    default: Any
    description: str
    reload_mode: ReloadMode
    scope: Literal["deployment"] = "deployment"
    read_only: bool = False


@dataclass(frozen=True, slots=True)
class Revision:
    version: int
    overrides: Mapping[str, Any]
    changed_keys: tuple[str, ...]
    actor_id: str | None
    reason: str | None
    created_at: datetime


class RuntimeConfigInvalid(ValueError):
    def __init__(self, problems: list[str]) -> None:
        super().__init__("; ".join(problems))
        self.problems = problems


def nest(overrides: Mapping[str, Any]) -> dict[str, dict[str, Any]]:
    """`modules.<id>.<field>` / `modules.<id>.features.<name>` → per-module override dicts."""
    nested: dict[str, dict[str, Any]] = {}
    for key, value in overrides.items():
        parts = key.split(".")
        if len(parts) < 3 or parts[0] != "modules":
            continue
        module = nested.setdefault(parts[1], {})
        if len(parts) == 4 and parts[2] == "features":
            module.setdefault("features", {})[parts[3]] = value
        elif len(parts) == 3:
            module[parts[2]] = value
    return nested


class RuntimeConfigStore:
    def __init__(self, db: Database) -> None:
        self._db = db

    async def load(self) -> tuple[int, dict[str, Any]]:
        async with self._db.session() as session:
            version = (await session.execute(select(func.max(RuntimeRevisionRow.version)))).scalar()
            rows = (await session.execute(select(RuntimeOverrideRow))).scalars().all()
        return int(version or 0), {row.key: row.value for row in rows}

    async def version(self) -> int:
        async with self._db.session() as session:
            value = (await session.execute(select(func.max(RuntimeRevisionRow.version)))).scalar()
        return int(value or 0)

    async def write(
        self,
        *,
        expected_version: int,
        overrides: Mapping[str, Any],
        changed_keys: list[str],
        actor_id: str | None,
        reason: str | None,
    ) -> int:
        try:
            async with self._db.transaction() as session:
                current = (
                    await session.execute(select(func.max(RuntimeRevisionRow.version)))
                ).scalar()
                if int(current or 0) != expected_version:
                    raise StaleVersion("runtime configuration changed; reload and retry")
                version = expected_version + 1
                await session.execute(delete(RuntimeOverrideRow))
                session.add_all(
                    RuntimeOverrideRow(key=key, value=value, updated_by=actor_id)
                    for key, value in sorted(overrides.items())
                )
                session.add(
                    RuntimeRevisionRow(
                        version=version,
                        overrides=dict(overrides),
                        changed_keys=changed_keys,
                        actor_id=actor_id,
                        reason=reason,
                    )
                )
        except IntegrityError as error:
            raise StaleVersion("runtime configuration changed; reload and retry") from error
        return version

    async def revisions(self, limit: int = 50) -> list[Revision]:
        async with self._db.session() as session:
            rows = (
                await session.execute(
                    select(RuntimeRevisionRow)
                    .order_by(RuntimeRevisionRow.version.desc())
                    .limit(limit)
                )
            ).scalars()
            return [_revision(row) for row in rows]

    async def revision(self, version: int) -> Revision | None:
        async with self._db.session() as session:
            row = await session.get(RuntimeRevisionRow, version)
            return None if row is None else _revision(row)


def _revision(row: RuntimeRevisionRow) -> Revision:
    return Revision(
        version=row.version,
        overrides=dict(row.overrides),
        changed_keys=tuple(row.changed_keys),
        actor_id=row.actor_id,
        reason=row.reason,
        created_at=row.created_at,
    )


def _field_schema(annotation_schema: Mapping[str, Any], name: str) -> Mapping[str, Any]:
    properties = annotation_schema.get("properties", {})
    return dict(properties.get(name, {}))


class RuntimeControl:
    def __init__(
        self,
        store: RuntimeConfigStore,
        modules: ModuleRuntime,
        settings: Settings,
        *,
        publish: Publish,
    ) -> None:
        self._store = store
        self._modules = modules
        self._settings = settings
        self._publish = publish
        self.version = 0
        self.overrides: dict[str, Any] = {}
        self._lock = asyncio.Lock()
        self._poller: asyncio.Task[None] | None = None

    # descriptors ---------------------------------------------------------------------------

    def descriptors(self) -> list[SettingDescriptor]:
        found: list[SettingDescriptor] = []
        for plugin in self._modules.installed():
            info = plugin.info
            model = plugin.settings_model
            schema = model.model_json_schema()
            found.append(
                SettingDescriptor(
                    key=f"modules.{info.id}.enabled",
                    owner=info.id,
                    schema={"type": "boolean"},
                    default=self._settings.module_section(info.id).enabled or info.core,
                    description=f"Enable {info.name}",
                    reload_mode="immediate",
                    read_only=info.core,
                )
            )
            for spec in self._modules.features.get(info.id, ()):
                found.append(
                    SettingDescriptor(
                        key=f"modules.{info.id}.features.{spec.name}",
                        owner=info.id,
                        schema={"type": "boolean"},
                        default=spec.default,
                        description=spec.description,
                        reload_mode="immediate",
                    )
                )
            for name, model_field in model.model_fields.items():
                if name in ("enabled", "features"):
                    continue
                annotation = model_field.annotation
                if annotation is SecretStr or "SecretStr" in str(annotation):
                    continue
                extra = model_field.json_schema_extra
                reload_mode: Any = (
                    extra.get("reload", "immediate") if isinstance(extra, dict) else "immediate"
                )
                found.append(
                    SettingDescriptor(
                        key=f"modules.{info.id}.{name}",
                        owner=info.id,
                        schema=_field_schema(schema, name),
                        default=model_field.get_default(call_default_factory=True),
                        description=model_field.description or "",
                        reload_mode=reload_mode,
                    )
                )
        return found

    def effective(self) -> dict[str, Any]:
        values: dict[str, Any] = {}
        for descriptor in self.descriptors():
            if descriptor.key in self.overrides:
                values[descriptor.key] = self.overrides[descriptor.key]
                continue
            parts = descriptor.key.split(".")
            module_id = parts[1]
            if self._modules.is_active(module_id):
                current = self._modules.current_settings(module_id)
                if parts[2] == "enabled":
                    values[descriptor.key] = True
                elif parts[2] == "features":
                    values[descriptor.key] = current.features.get(parts[3], descriptor.default)
                else:
                    values[descriptor.key] = getattr(current, parts[2], descriptor.default)
            elif parts[2] == "enabled":
                values[descriptor.key] = False
            else:
                section = self._settings.module_section(module_id).model_dump()
                if parts[2] == "features":
                    values[descriptor.key] = section.get("features", {}).get(
                        parts[3], descriptor.default
                    )
                else:
                    values[descriptor.key] = section.get(parts[2], descriptor.default)
        return values

    # loading and reconciling -----------------------------------------------------------------

    async def load(self) -> None:
        self.version, self.overrides = await self._store.load()

    def plan(self, overrides: Mapping[str, Any] | None = None) -> Any:
        return plan_modules(
            self._modules.installed(),
            self._settings,
            nest(self.overrides if overrides is None else overrides),
        )

    async def reconcile(self) -> None:
        plan = self.plan()
        desired = [plugin.info.id for plugin in plan.enabled]
        for plugin in reversed(self._modules.active()):
            if plugin.info.id not in desired:
                await self._modules.disable(plugin.info.id)
        for plugin in plan.enabled:
            module_id = plugin.info.id
            if self._modules.is_active(module_id):
                self._modules.update_settings(module_id, plan.settings[module_id])
            else:
                await self._modules.enable(module_id, plan.settings[module_id])

    def apply_boot_overrides(self) -> list[str]:
        """Before modules start: register/unregister to match persisted overrides."""
        plan = self.plan()
        desired = {plugin.info.id for plugin in plan.enabled}
        changed: list[str] = []
        for plugin in reversed(self._modules.active()):
            if plugin.info.id not in desired:
                self._modules.drop(plugin.info.id)
                changed.append(plugin.info.id)
        for plugin in plan.enabled:
            module_id = plugin.info.id
            if not self._modules.is_active(module_id):
                self._modules.register(plugin, plan.settings[module_id])
                changed.append(module_id)
            else:
                self._modules.update_settings(module_id, plan.settings[module_id])
        return changed

    # changes -------------------------------------------------------------------------------

    def validate(self, changes: Mapping[str, Any]) -> dict[str, Any]:
        descriptors = {d.key: d for d in self.descriptors()}
        problems: list[str] = []
        candidate = dict(self.overrides)
        for key, value in changes.items():
            descriptor = descriptors.get(key)
            if descriptor is None:
                problems.append(f"{key}: unknown setting")
                continue
            if descriptor.read_only:
                problems.append(f"{key}: cannot be changed at runtime")
                continue
            if descriptor.reload_mode == "restart_required":
                problems.append(f"{key}: needs a restart; change it in deployment configuration")
                continue
            if value is None:
                candidate.pop(key, None)
            else:
                candidate[key] = value
        if problems:
            raise RuntimeConfigInvalid(problems)
        try:
            self.plan(candidate)
        except ModuleGraphError as error:
            raise RuntimeConfigInvalid(list(error.problems)) from error
        for module_id, values in nest(candidate).items():
            if values.get("enabled") is False:
                active_dependents = [
                    dep
                    for dep in self._modules.dependents(module_id)
                    if nest(candidate).get(dep, {}).get("enabled") is not False
                ]
                if active_dependents:
                    problems.append(
                        f"modules.{module_id}.enabled: disable {', '.join(active_dependents)} first"
                    )
        if problems:
            raise RuntimeConfigInvalid(problems)
        return candidate

    async def patch(
        self,
        changes: Mapping[str, Any],
        *,
        expected_version: int,
        actor_id: str | None,
        reason: str | None = None,
    ) -> int:
        async with self._lock:
            candidate = self.validate(changes)
            version = await self._store.write(
                expected_version=expected_version,
                overrides=candidate,
                changed_keys=sorted(changes),
                actor_id=actor_id,
                reason=reason,
            )
            self.version, self.overrides = version, candidate
            await self.reconcile()
        await self._publish("capabilities.changed", {"config_version": version})
        return version

    async def rollback(self, version: int, *, actor_id: str | None, reason: str | None) -> int:
        revision = await self._store.revision(version)
        if revision is None:
            raise RuntimeConfigInvalid([f"revision {version} does not exist"])
        target = dict(revision.overrides)
        changes: dict[str, Any] = {key: None for key in self.overrides if key not in target}
        changes.update({k: v for k, v in target.items() if self.overrides.get(k) != v})
        return await self.patch(
            changes,
            expected_version=self.version,
            actor_id=actor_id,
            reason=reason or f"rollback to {version}",
        )

    async def bump(self, reason: str, *, actor_id: str | None) -> int:
        """Records a capability-relevant change made elsewhere (feature flags)."""
        async with self._lock:
            for attempt in range(3):
                latest, overrides = await self._store.load()
                try:
                    version = await self._store.write(
                        expected_version=latest,
                        overrides=overrides,
                        changed_keys=[reason],
                        actor_id=actor_id,
                        reason=reason,
                    )
                    break
                except StaleVersion:
                    if attempt == 2:
                        raise
            if overrides != self.overrides:
                self.overrides = overrides
                await self.reconcile()
            self.version = version
        await self._publish("capabilities.changed", {"config_version": version})
        return version

    async def revisions(self, limit: int = 50) -> list[Revision]:
        return await self._store.revisions(limit)

    async def poll_once(self) -> bool:
        latest = await self._store.version()
        if latest <= self.version:
            return False
        async with self._lock:
            await self.load()
            try:
                await self.reconcile()
            except ModuleGraphError as error:
                log.error("runtime_config_reconcile_failed", problems=list(error.problems))
        await self._publish("capabilities.changed", {"config_version": self.version})
        return True

    def start_polling(self, interval_s: float) -> None:
        async def loop() -> None:
            while True:
                await asyncio.sleep(interval_s)
                try:
                    await self.poll_once()
                except Exception:
                    log.exception("runtime_config_poll_failed")

        self._poller = asyncio.create_task(loop(), name="runtime-config-poll")

    async def stop_polling(self) -> None:
        if self._poller is not None:
            self._poller.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._poller
            self._poller = None
