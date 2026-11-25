"""Application factory. Run with `uvicorn app.main:create_app --factory`."""

from __future__ import annotations

import asyncio
import contextlib
from collections.abc import AsyncIterator, Sequence
from contextlib import asynccontextmanager

import structlog
from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import __version__
from app.core.config import (
    ConfigFileError,
    Settings,
    deployment_problems,
    load_settings,
    with_local_defaults,
)
from app.core.container import Container
from app.core.db import Database, RepositoryRegistry, SqlUnitOfWork
from app.core.db.migrations import create_all, upgrade
from app.core.events import EventBus, MemoryRealtimeBroker, RealtimeBroker, RedisRealtimeBroker
from app.core.events.outbox import OutboxDispatcher
from app.core.http.access import enforce_route_policy
from app.core.http.idempotency import IdempotencyMiddleware
from app.core.http.middleware import (
    BodyLimitMiddleware,
    RequestContextMiddleware,
    SecurityHeadersMiddleware,
)
from app.core.http.openapi import install_openapi
from app.core.http.problems import install_problem_handlers
from app.core.jobs import ArqQueue, InProcessQueue, JobQueue, TaskRegistry
from app.core.logging import configure_logging
from app.core.mail import build_mailer
from app.core.observability import Metrics, metrics_router
from app.core.plugins import ExtensionRegistry, ModulePlugin, discover_modules, plan_modules
from app.core.plugins.module import hook
from app.core.plugins.runtime import ModuleRuntime
from app.core.query.cursor import CursorCodec
from app.core.runtime.config import RuntimeConfigStore, RuntimeControl
from app.core.security import (
    KeyRing,
    MemoryRateLimiter,
    Passwords,
    PermissionRegistry,
    RateLimiter,
    RedisRateLimiter,
    SafeHttpClient,
    SecretScanner,
    TokenHasher,
)
from app.core.services import (
    CURSORS,
    DATABASE,
    EVENT_BUS,
    EXTENSIONS,
    JOBS,
    KEYRING,
    MAILER,
    METRICS,
    MODULE_PLAN,
    MODULES,
    OUTBOX,
    PASSWORDS,
    PERMISSIONS,
    RATE_LIMITER,
    REALTIME,
    REPOSITORIES,
    RUNTIME,
    SAFE_HTTP,
    SCANNER,
    SETTINGS,
    TASKS,
    TOKEN_HASHER,
    UOW,
)

API_PREFIX = "/api/v1"
log = structlog.get_logger("app")


def _secret(value: object) -> str:
    getter = getattr(value, "get_secret_value", None)
    if getter is None:
        raise ConfigFileError("a required secret is missing")
    return str(getter())


def _known_secrets(settings: Settings) -> list[str]:
    candidates = [
        settings.security.jwt_secret,
        settings.security.cursor_secret,
        settings.security.token_pepper,
        settings.mail.api_key,
        settings.mail.smtp_password,
        settings.observability.metrics_token,
    ]
    values = [c.get_secret_value() for c in candidates if c is not None]
    if settings.security.encryption_keys is not None:
        for entry in settings.security.encryption_keys.get_secret_value().split(","):
            values.append(entry.partition(":")[2])
    return [value for value in values if value]


def _register_core_tasks(tasks: TaskRegistry, db: Database) -> None:
    from datetime import timedelta

    from app.core.events.outbox import purge_dispatched
    from app.core.http.idempotency import purge_expired_keys
    from app.core.jobs import Schedule, TaskSpec

    async def purge_idempotency(_: object) -> None:
        await purge_expired_keys(db)

    async def purge_outbox(_: object) -> None:
        await purge_dispatched(db, older_than=timedelta(days=7))

    tasks.add(
        TaskSpec(
            "core.purge_idempotency_keys",
            purge_idempotency,
            owner="core",
            schedule=Schedule(every=timedelta(hours=1), jitter_s=60),
            max_attempts=2,
        )
    )
    tasks.add(
        TaskSpec(
            "core.purge_outbox",
            purge_outbox,
            owner="core",
            schedule=Schedule(cron="17 3 * * *"),
            max_attempts=2,
        )
    )


def create_app(
    settings: Settings | None = None,
    modules: Sequence[ModulePlugin] | None = None,
    *,
    worker: bool = False,
) -> FastAPI:
    """`worker=True` builds the same container for `python -m app.worker`, which dispatches the
    outbox and runs schedules even though the API process must not."""
    settings = with_local_defaults(settings or load_settings())
    problems = [
        problem
        for problem in deployment_problems(settings)
        if not (worker and problem.startswith("queue.run_in_api"))
    ]
    if problems:
        raise ConfigFileError("configuration is not deployable:\n  - " + "\n  - ".join(problems))

    installed = list(modules) if modules is not None else discover_modules()
    for plugin in installed:
        register_models = hook(plugin, "register_models")
        if register_models is not None:
            register_models()
    plan = plan_modules(installed, settings)

    scanner = SecretScanner(exact=_known_secrets(settings))
    configure_logging(settings, scanner)

    container = Container()
    extensions = ExtensionRegistry()
    db = Database(_secret(settings.database.url), settings.database)
    repositories = RepositoryRegistry()
    metrics = Metrics()
    permissions = PermissionRegistry()

    realtime: RealtimeBroker
    jobs: JobQueue
    redis_url = settings.queue.redis_url.get_secret_value() if settings.queue.redis_url else None
    realtime = (
        RedisRealtimeBroker(redis_url)
        if settings.queue.backend == "arq" and redis_url
        else MemoryRealtimeBroker()
    )
    limiter: RateLimiter = (
        RedisRateLimiter(settings.rate_limit.redis_url.get_secret_value())
        if settings.rate_limit.backend == "redis" and settings.rate_limit.redis_url
        else MemoryRateLimiter()
    )

    docs = settings.http.docs_enabled
    app = FastAPI(
        title="Browser Toolbox API",
        version=__version__,
        openapi_url=f"{API_PREFIX}/openapi.json" if docs else None,
        docs_url=f"{API_PREFIX}/docs" if docs else None,
        redoc_url=None,
    )

    module_runtime: ModuleRuntime | None = None

    def is_active(owner: str) -> bool:
        return owner == "core" or module_runtime is None or module_runtime.is_active(owner)

    bus = EventBus(is_active=is_active)
    tasks = TaskRegistry(is_active=is_active)
    _register_core_tasks(tasks, db)
    outbox = OutboxDispatcher(db, bus)
    jobs = (
        ArqQueue(redis_url, registry=tasks, schedules=settings.queue.run_in_api)
        if settings.queue.backend == "arq" and redis_url
        else InProcessQueue(
            tasks,
            db,
            concurrency=settings.queue.max_concurrency,
            schedules=settings.queue.run_in_api,
        )
    )

    container.provide_value(SETTINGS, settings)
    container.provide_value(MODULE_PLAN, plan)
    container.provide_value(EXTENSIONS, extensions)
    container.provide_value(DATABASE, db)
    container.provide_value(REPOSITORIES, repositories)
    container.provide_value(
        UOW, lambda: SqlUnitOfWork(db, repositories, on_events_committed=outbox.kick)
    )
    container.provide_value(EVENT_BUS, bus)
    container.provide_value(OUTBOX, outbox)
    container.provide_value(REALTIME, realtime)
    container.provide_value(KEYRING, KeyRing.parse(_secret(settings.security.encryption_keys)))
    container.provide_value(TOKEN_HASHER, TokenHasher(_secret(settings.security.token_pepper)))
    container.provide_value(PASSWORDS, Passwords(fast=settings.app.env == "test"))
    container.provide_value(SCANNER, scanner)
    container.provide_value(MAILER, build_mailer(settings.mail))
    container.provide_value(TASKS, tasks)
    container.provide_value(JOBS, jobs)
    container.provide_value(
        CURSORS,
        CursorCodec(_secret(settings.security.cursor_secret), ttl_s=settings.security.cursor_ttl_s),
    )
    container.provide_value(METRICS, metrics)
    container.provide_value(PERMISSIONS, permissions)
    container.provide_value(RATE_LIMITER, limiter)
    container.provide(SAFE_HTTP, lambda _: SafeHttpClient())

    module_runtime = ModuleRuntime(
        app,
        installed=installed,
        settings=settings,
        container=container,
        extensions=extensions,
        repositories=repositories,
        tasks=tasks,
        bus=bus,
        permissions=permissions,
        api_prefix=API_PREFIX,
        route_dependencies=[Depends(enforce_route_policy)],
    )
    runtime = RuntimeControl(
        RuntimeConfigStore(db),
        module_runtime,
        settings,
        publish=lambda type_, data: realtime.publish(type_, data),
    )
    container.provide_value(MODULES, module_runtime)
    container.provide_value(RUNTIME, runtime)

    for plugin in plan.enabled:
        module_runtime.register(plugin, plan.settings[plugin.info.id])

    async def on_module_change(module_id: str, enabled: bool) -> None:
        metrics.active_modules.set(len(module_runtime.active()))
        if isinstance(jobs, InProcessQueue | ArqQueue):
            jobs.reschedule()

    module_runtime.on_change(on_module_change)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        if settings.database.auto_schema == "create_all":
            await create_all(db)
        elif settings.database.auto_schema == "migrate":
            await upgrade(db)
        await runtime.load()
        runtime.apply_boot_overrides()
        await realtime.start()
        stop = asyncio.Event()
        dispatcher: asyncio.Task[None] | None = None
        try:
            await module_runtime.start_all()
            metrics.active_modules.set(len(module_runtime.active()))
            await jobs.start()
            if settings.queue.run_in_api:
                dispatcher = asyncio.create_task(
                    outbox.run_forever(stop, settings.queue.outbox_poll_s), name="outbox"
                )
            runtime.start_polling(settings.runtime.poll_interval_s)
            yield
        finally:
            stop.set()
            await runtime.stop_polling()
            if dispatcher is not None:
                dispatcher.cancel()
                with contextlib.suppress(asyncio.CancelledError):
                    await dispatcher
            await jobs.stop()
            await module_runtime.stop_all()
            await realtime.stop()
            if container.has(SAFE_HTTP):
                with contextlib.suppress(Exception):
                    await container.resolve(SAFE_HTTP).aclose()
            await db.dispose()

    app.router.lifespan_context = lifespan
    app.state.settings = settings
    app.state.container = container
    app.state.module_plan = plan
    app.state.modules = module_runtime

    install_problem_handlers(app)
    install_openapi(app)
    if settings.observability.metrics_enabled:
        token = settings.observability.metrics_token
        app.include_router(metrics_router(metrics, token.get_secret_value() if token else None))

    app.add_middleware(IdempotencyMiddleware, container=lambda: container)
    app.add_middleware(
        BodyLimitMiddleware,
        max_bytes=settings.security.max_body_bytes,
        upload_max_bytes=settings.security.max_upload_bytes,
        upload_prefixes=(f"{API_PREFIX}/files", f"{API_PREFIX}/ja/resumes"),
    )
    app.add_middleware(SecurityHeadersMiddleware, hsts=settings.security.hsts)
    app.add_middleware(RequestContextMiddleware, observe=metrics.observe_http)
    if settings.http.cors_origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=settings.http.cors_origins,
            allow_credentials=False,
            allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
            allow_headers=[
                "Authorization",
                "Content-Type",
                "Idempotency-Key",
                "If-Match",
                "If-None-Match",
                "Last-Event-ID",
                "X-Request-Id",
                "X-Step-Up",
            ],
            expose_headers=["ETag", "X-Request-Id", "Retry-After", "Idempotent-Replayed"],
        )
    return app
