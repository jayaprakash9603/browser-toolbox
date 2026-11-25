"""Application factory. Run with `uvicorn app.main:create_app --factory`."""

from __future__ import annotations

from collections.abc import AsyncIterator, Sequence
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import __version__
from app.core.config import Settings, load_settings
from app.core.container import Container, ServiceKey
from app.core.plugins import (
    ExtensionRegistry,
    ModulePlan,
    ModulePlugin,
    RegistrationContext,
    RuntimeContext,
    discover_modules,
    plan_modules,
)

API_PREFIX = "/api/v1"

SETTINGS = ServiceKey[Settings]("core.settings")
MODULE_PLAN = ServiceKey[ModulePlan]("core.module_plan")
EXTENSIONS = ServiceKey[ExtensionRegistry]("core.extensions")


def create_app(
    settings: Settings | None = None,
    modules: Sequence[ModulePlugin] | None = None,
) -> FastAPI:
    settings = settings or load_settings()
    plan = plan_modules(modules if modules is not None else discover_modules(), settings)

    container = Container()
    extensions = ExtensionRegistry()
    container.provide_value(SETTINGS, settings)
    container.provide_value(MODULE_PLAN, plan)
    container.provide_value(EXTENSIONS, extensions)

    registrations: list[RegistrationContext] = []
    for plugin in plan.enabled:
        ctx = RegistrationContext(plugin.info, plan.settings[plugin.info.id], container, extensions)
        plugin.register(ctx)
        registrations.append(ctx)

    runtime = RuntimeContext(settings=settings, container=container, extensions=extensions)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        started: list[ModulePlugin] = []
        try:
            for plugin in plan.enabled:
                await plugin.start(runtime)
                started.append(plugin)
            yield
        finally:
            for plugin in reversed(started):
                await plugin.stop(runtime)

    docs = settings.http.docs_enabled
    app = FastAPI(
        title="Browser Toolbox API",
        version=__version__,
        lifespan=lifespan,
        openapi_url=f"{API_PREFIX}/openapi.json" if docs else None,
        docs_url=f"{API_PREFIX}/docs" if docs else None,
        redoc_url=None,
    )
    app.state.settings = settings
    app.state.container = container
    app.state.module_plan = plan

    if settings.http.cors_origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=settings.http.cors_origins,
            allow_credentials=False,
            allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
            allow_headers=["Authorization", "Content-Type", "Idempotency-Key", "X-Request-Id"],
        )

    for ctx in registrations:
        for router in ctx.routers:
            app.include_router(router, prefix=f"{API_PREFIX}/{ctx.info.api_prefix}")

    return app
