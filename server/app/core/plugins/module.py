from __future__ import annotations

import re
from collections import defaultdict
from dataclasses import dataclass
from typing import TYPE_CHECKING, Protocol, cast, runtime_checkable

from pydantic import BaseModel, ConfigDict

from app.core.container import Container

if TYPE_CHECKING:
    from fastapi import APIRouter

    from app.core.config import Settings

MODULE_ID = re.compile(r"^[a-z][a-z0-9_]{1,39}$")
TABLE_PREFIX = re.compile(r"^[a-z][a-z0-9]{0,7}_$")
API_PREFIX = re.compile(r"^[a-z][a-z0-9-]{0,39}$")


class ModuleSettings(BaseModel):
    """Base for a module's settings block (`modules.<id>` in YAML / `BT__MODULES__<ID>__*`)."""

    model_config = ConfigDict(extra="forbid")

    enabled: bool = False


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
    # Routes mount at /api/v1/<api_prefix>.
    api_prefix: str | None = None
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
        if self.api_prefix is not None and not API_PREFIX.match(self.api_prefix):
            raise ValueError(f"module {self.id}: api prefix must be a lowercase path segment")

    @property
    def key(self) -> str:
        return self.manifest_key or self.id


@dataclass(frozen=True, slots=True)
class ExtensionPoint[T]:
    """A typed slot modules contribute to (AI tasks, chat tools, RAG sources, ...). The module
    that owns the slot defines it in its public `api` and reads contributions at startup."""

    key: str


class ExtensionRegistry:
    def __init__(self) -> None:
        self._items: defaultdict[str, list[tuple[str, object]]] = defaultdict(list)

    def add[T](self, point: ExtensionPoint[T], module_id: str, item: T) -> None:
        self._items[point.key].append((module_id, item))

    def items[T](self, point: ExtensionPoint[T]) -> list[tuple[str, T]]:
        return cast(list[tuple[str, T]], list(self._items[point.key]))


class RegistrationContext:
    """What a module may touch while registering. Everything else is off limits."""

    def __init__(
        self,
        info: ModuleInfo,
        settings: ModuleSettings,
        container: Container,
        extensions: ExtensionRegistry,
    ) -> None:
        self.info = info
        self.settings = settings
        self.container = container
        self._extensions = extensions
        self.routers: list[APIRouter] = []

    def settings_as[S: ModuleSettings](self, model: type[S]) -> S:
        if not isinstance(self.settings, model):
            raise TypeError(f"module {self.info.id} settings are not {model.__name__}")
        return self.settings

    def add_router(self, router: APIRouter) -> None:
        if self.info.api_prefix is None:
            raise ValueError(f"module {self.info.id} must declare api_prefix to add routes")
        self.routers.append(router)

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
    """Convenience base: set `info` (and `settings_model`), override only what you need. Import
    heavy adapters inside `register` so installed-but-dormant modules stay metadata only."""

    info: ModuleInfo
    settings_model: type[ModuleSettings] = ModuleSettings

    def register(self, ctx: RegistrationContext) -> None:
        return None

    async def start(self, ctx: RuntimeContext) -> None:
        return None

    async def stop(self, ctx: RuntimeContext) -> None:
        return None
