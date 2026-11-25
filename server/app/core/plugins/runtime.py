"""Activates installed modules at boot and enables or disables them at runtime.

Enabling registers services, repositories, tasks, event handlers, flags and contributions, mounts
the module's routers (behind a per-module gate) and runs start → on_enable. Disabling reverses
all of it, so a disabled module has no routes, jobs, handlers or chat tools left behind."""

from __future__ import annotations

from collections.abc import Awaitable, Callable, Sequence
from dataclasses import dataclass, field
from typing import Any

import structlog
from fastapi import Depends, FastAPI
from starlette.routing import BaseRoute

from app.core.config import Settings
from app.core.container import Container
from app.core.db.uow import RepositoryRegistry
from app.core.events.bus import EventBus
from app.core.http.problems import not_found
from app.core.jobs import TaskRegistry
from app.core.plugins.loader import ModuleGraphError, topological_order
from app.core.plugins.module import (
    AI_TASKS,
    CHAT_TOOLS,
    RAG_SOURCES,
    EventRegistrar,
    ExtensionRegistry,
    FeatureFlagSpec,
    ModuleHealth,
    ModulePlugin,
    ModuleSettings,
    PermissionRegistrar,
    RegistrationContext,
    RuntimeContext,
    TaskRegistrar,
    hook,
    point_sink,
)
from app.core.security.principal import PermissionRegistry

log = structlog.get_logger("app.modules")
ChangeListener = Callable[[str, bool], Awaitable[None]]


@dataclass
class _Registered:
    plugin: ModulePlugin
    ctx: RegistrationContext
    routes: list[BaseRoute] = field(default_factory=list)
    started: bool = False


class _FeatureCollector:
    def __init__(self) -> None:
        self.items: list[FeatureFlagSpec] = []

    def add(self, item: FeatureFlagSpec) -> None:
        self.items.append(item)


class ModuleRuntime:
    def __init__(
        self,
        app: FastAPI,
        *,
        installed: Sequence[ModulePlugin],
        settings: Settings,
        container: Container,
        extensions: ExtensionRegistry,
        repositories: RepositoryRegistry,
        tasks: TaskRegistry,
        bus: EventBus,
        permissions: PermissionRegistry,
        api_prefix: str,
        route_dependencies: Sequence[Any] = (),
    ) -> None:
        self._app = app
        self._installed = {plugin.info.id: plugin for plugin in installed}
        self._boot_settings = settings
        self._container = container
        self._extensions = extensions
        self._repositories = repositories
        self._tasks = tasks
        self._bus = bus
        self._permissions = permissions
        self._api_prefix = api_prefix
        self._route_dependencies = list(route_dependencies)
        self._registered: dict[str, _Registered] = {}
        self._settings: dict[str, ModuleSettings] = {}
        self._listeners: list[ChangeListener] = []
        problems: list[str] = []
        self._order = [p.info.id for p in topological_order(self._installed, problems)]
        self.features: dict[str, tuple[FeatureFlagSpec, ...]] = {}
        for module_id, plugin in self._installed.items():
            collector = _FeatureCollector()
            register_flags = hook(plugin, "register_feature_flags")
            if register_flags is not None:
                register_flags(collector)
            self.features[module_id] = tuple(collector.items)
        self.context = RuntimeContext(settings=settings, container=container, extensions=extensions)

    # queries -----------------------------------------------------------------------------

    def installed(self) -> list[ModulePlugin]:
        return [self._installed[module_id] for module_id in sorted(self._installed)]

    def get(self, module_id: str) -> ModulePlugin | None:
        return self._installed.get(module_id)

    def is_active(self, module_id: str) -> bool:
        return module_id in self._registered

    def active(self) -> list[ModulePlugin]:
        return [self._installed[m] for m in self._order if m in self._registered]

    def current_settings(self, module_id: str) -> ModuleSettings:
        return self._settings[module_id]

    def dependents(self, module_id: str) -> list[str]:
        return sorted(
            other for other in self._registered if module_id in self._installed[other].info.requires
        )

    def on_change(self, listener: ChangeListener) -> None:
        self._listeners.append(listener)

    # registration --------------------------------------------------------------------------

    def register(self, plugin: ModulePlugin, settings: ModuleSettings) -> None:
        module_id = plugin.info.id
        if module_id in self._registered:
            return
        known = {spec.name for spec in self.features.get(module_id, ())}
        unknown = sorted(set(settings.features) - known)
        if unknown:
            raise ModuleGraphError(
                [f"modules.{module_id}.features: unknown feature(s) {', '.join(unknown)}"]
            )
        self._settings[module_id] = settings
        ctx = RegistrationContext(
            plugin.info,
            settings,
            self._container,
            self._extensions,
            current_settings=lambda: self._settings[module_id],
            repositories=self._repositories,
        )
        plugin.register(ctx)
        hooks: list[tuple[str, Any]] = [
            ("register_routes", ctx),
            ("register_permissions", PermissionRegistrar(self._permissions, module_id)),
            ("register_tasks", TaskRegistrar(self._tasks, module_id)),
            ("register_event_handlers", EventRegistrar(self._bus, module_id)),
            ("register_ai_tasks", point_sink(self._extensions, AI_TASKS, module_id)),
            ("register_rag_sources", point_sink(self._extensions, RAG_SOURCES, module_id)),
            ("register_chat_tools", point_sink(self._extensions, CHAT_TOOLS, module_id)),
        ]
        for name, argument in hooks:
            function = hook(plugin, name)
            if function is not None:
                function(argument)
        registered = _Registered(plugin, ctx)
        self._registered[module_id] = registered
        self._mount(registered)

    def _gate(self, module_id: str) -> Callable[[], Awaitable[None]]:
        async def module_gate() -> None:
            if module_id not in self._registered:
                raise not_found()

        return module_gate

    def _mount(self, registered: _Registered) -> None:
        before = {id(route) for route in self._app.router.routes}
        for router, prefix in registered.ctx.routers:
            self._app.include_router(
                router,
                prefix=f"{self._api_prefix}/{prefix}",
                dependencies=[
                    Depends(self._gate(registered.plugin.info.id)),
                    *self._route_dependencies,
                ],
            )
        registered.routes = [r for r in self._app.router.routes if id(r) not in before]
        self._app.openapi_schema = None

    def drop(self, module_id: str) -> None:
        """Unregisters a module that has not started yet (boot-time overrides)."""
        registered = self._registered.get(module_id)
        if registered is not None and not registered.started:
            self._unregister(module_id)

    def _unregister(self, module_id: str) -> None:
        registered = self._registered.pop(module_id)
        removed = {id(route) for route in registered.routes}
        self._app.router.routes[:] = [r for r in self._app.router.routes if id(r) not in removed]
        self._app.openapi_schema = None
        for key in registered.ctx.provided:
            self._container.remove(key)
        self._repositories.unregister_owner(module_id)
        self._tasks.remove_owner(module_id)
        self._bus.unsubscribe_owner(module_id)
        self._extensions.remove_owner(module_id)

    # lifecycle -----------------------------------------------------------------------------

    async def _start(self, module_id: str) -> None:
        registered = self._registered[module_id]
        if registered.started:
            return
        await registered.plugin.start(self.context)
        on_enable = hook(registered.plugin, "on_enable")
        if on_enable is not None:
            await on_enable(self.context)  # type: ignore[misc]
        registered.started = True

    async def start_all(self) -> None:
        for module_id in self._order:
            if module_id in self._registered:
                await self._start(module_id)

    async def stop_all(self) -> None:
        for module_id in reversed(self._order):
            registered = self._registered.get(module_id)
            if registered is not None and registered.started:
                try:
                    await registered.plugin.stop(self.context)
                finally:
                    registered.started = False

    async def enable(self, module_id: str, settings: ModuleSettings) -> None:
        plugin = self._installed.get(module_id)
        if plugin is None:
            raise ModuleGraphError([f"module {module_id!r} is not installed"])
        missing = [dep for dep in plugin.info.requires if dep not in self._registered]
        if missing:
            raise ModuleGraphError([f"module {module_id} needs {', '.join(missing)} enabled first"])
        self.register(plugin, settings)
        try:
            await self._start(module_id)
        except Exception:
            self._unregister(module_id)
            raise
        log.info("module_enabled", module=module_id)
        for listener in self._listeners:
            await listener(module_id, True)

    async def disable(self, module_id: str) -> None:
        plugin = self._installed.get(module_id)
        if plugin is None or module_id not in self._registered:
            return
        if plugin.info.core:
            raise ModuleGraphError([f"module {module_id} is part of the platform core"])
        dependents = self.dependents(module_id)
        if dependents:
            raise ModuleGraphError(
                [f"disable {', '.join(dependents)} first; they require {module_id}"]
            )
        registered = self._registered[module_id]
        if registered.started:
            on_disable = hook(plugin, "on_disable")
            try:
                if on_disable is not None:
                    await on_disable(self.context)  # type: ignore[misc]
                await plugin.stop(self.context)
            finally:
                registered.started = False
        self._unregister(module_id)
        log.info("module_disabled", module=module_id)
        for listener in self._listeners:
            await listener(module_id, False)

    def update_settings(self, module_id: str, settings: ModuleSettings) -> None:
        if module_id in self._settings:
            self._settings[module_id] = settings

    async def health(self, module_id: str) -> ModuleHealth:
        registered = self._registered.get(module_id)
        if registered is None:
            return ModuleHealth(status="down", detail="disabled")
        check = hook(registered.plugin, "health")
        if check is None:
            return ModuleHealth()
        try:
            result = await check(self.context)  # type: ignore[misc]
        except Exception:
            log.exception("module_health_failed", module=module_id)
            return ModuleHealth(status="down", detail="health check failed")
        return result if isinstance(result, ModuleHealth) else ModuleHealth()
