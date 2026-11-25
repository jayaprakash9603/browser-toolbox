from __future__ import annotations

import re
from collections import defaultdict
from collections.abc import Awaitable, Callable, Mapping
from dataclasses import dataclass, field
from typing import TYPE_CHECKING, Any, Literal, Protocol, cast, runtime_checkable

from pydantic import BaseModel, ConfigDict, Field

from app.core.container import Container, ServiceKey

if TYPE_CHECKING:
    from fastapi import APIRouter
    from sqlalchemy.ext.asyncio import AsyncSession

    from app.core.config import Settings
    from app.core.db.uow import RepositoryRegistry
    from app.core.events.bus import EventBus, Handler
    from app.core.jobs import Schedule, TaskHandler, TaskRegistry
    from app.core.ports import RepoKey
    from app.core.security.principal import PermissionRegistry, Principal

MODULE_ID = re.compile(r"^[a-z][a-z0-9_]{1,39}$")
FEATURE_KEY = re.compile(r"^[a-z][a-z0-9_]{1,39}$")
TABLE_PREFIX = re.compile(r"^[a-z][a-z0-9]{0,7}_$")
API_PREFIX = re.compile(r"^[a-z][a-z0-9-]{0,39}$")


class ModuleSettings(BaseModel):
    """Base for a module's settings block (`modules.<id>` in YAML / `BT__MODULES__<ID>__*`).

    Fields become runtime-configurable keys (`modules.<id>.<field>`) unless their
    `json_schema_extra` says `{"reload": "restart_required"}`; secrets are never exposed."""

    model_config = ConfigDict(extra="forbid")

    enabled: bool = False
    # Deployment defaults for the module's feature flags (`modules.<id>.features.<name>`).
    features: dict[str, bool] = Field(default_factory=dict)


@dataclass(frozen=True, slots=True)
class ModuleInfo:
    id: str
    name: str
    version: str
    description: str = ""
    # Hard dependencies: must be installed and enabled, or startup fails.
    requires: tuple[str, ...] = ()
    # Soft dependencies: started first when enabled, otherwise ignored.
    optional: tuple[str, ...] = ()
    # Routes mount at /api/v1/<api_prefix>; extra prefixes for routers mounted elsewhere.
    api_prefix: str | None = None
    extra_api_prefixes: tuple[str, ...] = ()
    # Every table the module owns starts with this prefix and lives in its own Alembic branch.
    table_prefix: str | None = None
    # Key in the capability manifest; defaults to the id.
    manifest_key: str | None = None
    # Platform modules that are always on and cannot be disabled by configuration.
    core: bool = False

    def __post_init__(self) -> None:
        if not MODULE_ID.match(self.id):
            raise ValueError(f"module id must be snake_case (2-40 chars): {self.id!r}")
        if self.id in self.requires or self.id in self.optional:
            raise ValueError(f"module {self.id} cannot depend on itself")
        if self.table_prefix is not None and not TABLE_PREFIX.match(self.table_prefix):
            raise ValueError(f"module {self.id}: table prefix must look like 'ja_'")
        for prefix in (self.api_prefix, *self.extra_api_prefixes):
            if prefix is not None and not API_PREFIX.match(prefix):
                raise ValueError(f"module {self.id}: api prefix must be a lowercase path segment")

    @property
    def key(self) -> str:
        return self.manifest_key or self.id

    @property
    def api_prefixes(self) -> tuple[str, ...]:
        base = (self.api_prefix,) if self.api_prefix else ()
        return (*base, *self.extra_api_prefixes)


@dataclass(frozen=True, slots=True)
class ExtensionPoint[T]:
    """A typed slot modules contribute to (AI tasks, chat tools, RAG sources, ...). The module
    that owns the slot defines it in its public `api` and reads contributions at startup."""

    key: str


# Well-known slots filled by the named hooks; their owners (rag, chat, ai) give them types.
RAG_SOURCES = ExtensionPoint[Any]("rag.sources")
CHAT_TOOLS = ExtensionPoint[Any]("chat.tools")
AI_TASKS = ExtensionPoint[Any]("ai.tasks")


class ExtensionRegistry:
    def __init__(self) -> None:
        self._items: defaultdict[str, list[tuple[str, object]]] = defaultdict(list)
        self._listeners: list[Callable[[str], None]] = []

    def add[T](self, point: ExtensionPoint[T], module_id: str, item: T) -> None:
        self._items[point.key].append((module_id, item))
        for listener in self._listeners:
            listener(point.key)

    def items[T](self, point: ExtensionPoint[T]) -> list[tuple[str, T]]:
        return cast(list[tuple[str, T]], list(self._items[point.key]))

    def remove_owner(self, module_id: str) -> None:
        for key, entries in self._items.items():
            kept = [entry for entry in entries if entry[0] != module_id]
            if len(kept) != len(entries):
                self._items[key] = kept
                for listener in self._listeners:
                    listener(key)

    def on_change(self, listener: Callable[[str], None]) -> None:
        self._listeners.append(listener)


class Contributions[T](Protocol):
    def add(self, item: T) -> None: ...


@dataclass(frozen=True, slots=True)
class _PointSink[T]:
    registry: ExtensionRegistry
    point: ExtensionPoint[T]
    owner: str

    def add(self, item: T) -> None:
        self.registry.add(self.point, self.owner, item)


@dataclass(frozen=True, slots=True)
class FeatureFlagSpec:
    """A feature a module can switch on and off. `name` is the part after the module key, so
    the manifest exposes `<module>.<name>`; flags are evaluated user > global > config > default."""

    name: str
    default: bool
    description: str
    # Usable by guests (still subject to the module being enabled).
    public: bool = False

    def __post_init__(self) -> None:
        if not FEATURE_KEY.match(self.name):
            raise ValueError(f"feature name must be snake_case: {self.name!r}")


@dataclass(frozen=True, slots=True)
class ModuleHealth:
    status: Literal["ok", "degraded", "down"] = "ok"
    detail: str | None = None
    checks: Mapping[str, str] = field(default_factory=dict)


@dataclass(frozen=True, slots=True)
class ModuleCapabilities:
    """What the capability manifest advertises for one module."""

    features: Mapping[str, bool] = field(default_factory=dict)
    capabilities: tuple[str, ...] = ()
    public: tuple[str, ...] = ()
    # Small, non-sensitive readiness facts (e.g. {"ai": {"ready": true}}).
    status: Mapping[str, Any] = field(default_factory=dict)
    # Hide the module from callers without the admin role (admin console).
    admin_only: bool = False
    extra: Mapping[str, Any] = field(default_factory=dict)


@dataclass(frozen=True, slots=True)
class CapabilityContext:
    principal: Principal | None
    # Evaluated feature flags for this module, by feature name.
    features: Mapping[str, bool]
    settings: ModuleSettings


class TaskRegistrar:
    def __init__(self, registry: TaskRegistry, owner: str) -> None:
        self._registry = registry
        self._owner = owner

    def add(
        self,
        name: str,
        handler: TaskHandler,
        *,
        schedule: Schedule | None = None,
        max_attempts: int = 5,
        timeout_s: float = 300,
        priority: str = "normal",
    ) -> None:
        from app.core.jobs import TaskSpec

        if not name.startswith(f"{self._owner}."):
            raise ValueError(f"task names start with the module id: {self._owner}.<name>")
        self._registry.add(
            TaskSpec(
                name=name,
                handler=handler,
                owner=self._owner,
                schedule=schedule,
                max_attempts=max_attempts,
                timeout_s=timeout_s,
                priority=priority,
            )
        )


class EventRegistrar:
    def __init__(self, bus: EventBus, owner: str) -> None:
        self._bus = bus
        self._owner = owner

    def on(self, pattern: str, handler: Handler) -> None:
        self._bus.subscribe(pattern, handler, owner=self._owner)


class PermissionRegistrar:
    def __init__(self, registry: PermissionRegistry, owner: str) -> None:
        self._registry = registry
        self._owner = owner

    def define(self, name: str, description: str, *, roles: tuple[str, ...] = ("admin",)) -> None:
        self._registry.define(name, owner=self._owner, description=description, roles=roles)


class RepositoryRegistrar:
    def __init__(self, registry: RepositoryRegistry, owner: str) -> None:
        self._registry = registry
        self._owner = owner

    def register[T](self, key: RepoKey[T], factory: Callable[[AsyncSession], T]) -> None:
        self._registry.register(key, factory, owner=self._owner)


class RegistrationContext:
    """What a module may touch while activating. Everything else is off limits."""

    def __init__(
        self,
        info: ModuleInfo,
        settings: ModuleSettings,
        container: Container,
        extensions: ExtensionRegistry,
        *,
        current_settings: Callable[[], ModuleSettings] | None = None,
        repositories: RepositoryRegistry | None = None,
    ) -> None:
        self.info = info
        self.settings = settings
        self.container = container
        self._extensions = extensions
        self._current = current_settings or (lambda: self.settings)
        self._repositories = repositories
        self.routers: list[tuple[APIRouter, str]] = []
        self.provided: list[ServiceKey[Any]] = []

    def settings_as[S: ModuleSettings](self, model: type[S]) -> S:
        if not isinstance(self.settings, model):
            raise TypeError(f"module {self.info.id} settings are not {model.__name__}")
        return self.settings

    def live_settings[S: ModuleSettings](self, model: type[S]) -> Callable[[], S]:
        """Settings as changed at runtime by an admin (read on every use, never cached)."""

        def read() -> S:
            current = self._current()
            if not isinstance(current, model):
                raise TypeError(f"module {self.info.id} settings are not {model.__name__}")
            return current

        return read

    def provide[T](self, key: ServiceKey[T], factory: Callable[[Container], T]) -> None:
        """Registers a service that is removed again when the module is disabled."""
        self.container.provide(key, factory)
        self.provided.append(key)

    def provide_value[T](self, key: ServiceKey[T], value: T) -> None:
        self.container.provide_value(key, value)
        self.provided.append(key)

    @property
    def repositories(self) -> RepositoryRegistrar:
        if self._repositories is None:
            raise RuntimeError("repositories are only available inside a running app")
        return RepositoryRegistrar(self._repositories, self.info.id)

    def add_router(self, router: APIRouter, *, prefix: str | None = None) -> None:
        chosen = prefix or self.info.api_prefix
        if chosen is None:
            raise ValueError(f"module {self.info.id} must declare api_prefix to add routes")
        if chosen not in self.info.api_prefixes:
            raise ValueError(f"module {self.info.id} does not own the api prefix {chosen!r}")
        self.routers.append((router, chosen))

    def contribute[T](self, point: ExtensionPoint[T], item: T) -> None:
        self._extensions.add(point, self.info.id, item)


@dataclass(frozen=True, slots=True)
class RuntimeContext:
    settings: Settings
    container: Container
    extensions: ExtensionRegistry


@runtime_checkable
class ModulePlugin(Protocol):
    @property
    def info(self) -> ModuleInfo: ...

    @property
    def settings_model(self) -> type[ModuleSettings]: ...

    def register(self, ctx: RegistrationContext) -> None: ...

    async def start(self, ctx: RuntimeContext) -> None: ...

    async def stop(self, ctx: RuntimeContext) -> None: ...


class Module:
    """Convenience base: set `info` (and `settings_model`), override only the hooks you need.
    Import heavy adapters inside hooks so installed-but-dormant modules stay metadata only.

    Activation order: register_models (always, for every installed module) → register →
    register_routes → register_permissions → register_feature_flags → register_tasks →
    register_event_handlers → register_ai_tasks → register_rag_sources → register_chat_tools →
    start → on_enable. Disabling runs on_disable → stop and removes everything registered."""

    info: ModuleInfo
    settings_model: type[ModuleSettings] = ModuleSettings
    # Per-user preferences exposed at /api/v1/settings/me under the module key.
    user_settings_model: type[BaseModel] | None = None

    def register_models(self) -> None:
        return None

    def register(self, ctx: RegistrationContext) -> None:
        return None

    def register_routes(self, ctx: RegistrationContext) -> None:
        return None

    def register_permissions(self, permissions: PermissionRegistrar) -> None:
        return None

    def register_feature_flags(self, flags: Contributions[FeatureFlagSpec]) -> None:
        return None

    def register_tasks(self, tasks: TaskRegistrar) -> None:
        return None

    def register_event_handlers(self, events: EventRegistrar) -> None:
        return None

    def register_ai_tasks(self, tasks: Contributions[Any]) -> None:
        return None

    def register_rag_sources(self, sources: Contributions[Any]) -> None:
        return None

    def register_chat_tools(self, tools: Contributions[Any]) -> None:
        return None

    def capability_manifest(self, ctx: CapabilityContext) -> ModuleCapabilities:
        return ModuleCapabilities(features=dict(ctx.features))

    async def start(self, ctx: RuntimeContext) -> None:
        return None

    async def stop(self, ctx: RuntimeContext) -> None:
        return None

    async def on_enable(self, ctx: RuntimeContext) -> None:
        return None

    async def on_disable(self, ctx: RuntimeContext) -> None:
        return None

    async def health(self, ctx: RuntimeContext) -> ModuleHealth:
        return ModuleHealth()


Hook = Callable[..., Awaitable[None] | None]


def hook(plugin: ModulePlugin, name: str) -> Hook | None:
    """Named hooks are optional for plugins that implement the bare protocol."""
    candidate = getattr(plugin, name, None)
    return candidate if callable(candidate) else None


def point_sink[T](
    registry: ExtensionRegistry, point: ExtensionPoint[T], owner: str
) -> Contributions[T]:
    return _PointSink(registry, point, owner)
