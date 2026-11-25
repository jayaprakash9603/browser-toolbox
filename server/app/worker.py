"""Background worker: `python -m app.worker`.

Runs the outbox dispatcher and scheduled tasks outside the API process. With
`queue.backend: inprocess` it executes queued tasks itself; with `queue.backend: arq` start
`arq app.worker.WorkerSettings` as well, which executes tasks enqueued by the API."""

from __future__ import annotations

import asyncio
import contextlib
import signal
from typing import Any, ClassVar

import structlog

from app.core.config import Settings, load_settings, with_local_defaults

log = structlog.get_logger("app.worker")


def worker_settings(settings: Settings) -> Settings:
    """The worker always dispatches the outbox and runs schedules."""
    queue = settings.queue.model_copy(update={"run_in_api": True})
    updated = settings.model_copy(update={"queue": queue})
    updated._file_data = dict(settings.file_data)
    return updated


async def run(settings: Settings | None = None, stop: asyncio.Event | None = None) -> None:
    from app.main import create_app

    base = with_local_defaults(settings or load_settings())
    app = create_app(worker_settings(base), worker=True)
    stop = stop or asyncio.Event()
    loop = asyncio.get_running_loop()
    for sig in (signal.SIGINT, signal.SIGTERM):
        with contextlib.suppress(NotImplementedError, RuntimeError):
            loop.add_signal_handler(sig, stop.set)
    async with app.router.lifespan_context(app):
        log.info("worker_started", queue=base.queue.backend)
        await stop.wait()
    log.info("worker_stopped")


async def run_task(ctx: dict[str, Any], name: str, payload: dict[str, Any]) -> None:
    """arq entry point for tasks enqueued by `ArqQueue`."""
    from app.core.jobs import run_with_retries
    from app.core.services import DATABASE, TASKS

    container = ctx["app"].state.container
    spec = container.resolve(TASKS).get(name)
    if spec is None:
        log.warning("task_unknown_or_disabled", task=name)
        return
    await run_with_retries(spec, payload, container.resolve(DATABASE))


async def _startup(ctx: dict[str, Any]) -> None:
    from app.main import create_app

    app = create_app(worker_settings(with_local_defaults(load_settings())), worker=True)
    lifespan = app.router.lifespan_context(app)
    await lifespan.__aenter__()
    ctx["app"] = app
    ctx["lifespan"] = lifespan


async def _shutdown(ctx: dict[str, Any]) -> None:
    lifespan = ctx.get("lifespan")
    if lifespan is not None:
        await lifespan.__aexit__(None, None, None)


class WorkerSettings:
    """`arq app.worker.WorkerSettings` (queue.backend: arq)."""

    functions: ClassVar[list[Any]] = [run_task]
    on_startup = _startup
    on_shutdown = _shutdown
    max_jobs = 8
    job_timeout = 900

    @staticmethod
    def redis_settings() -> Any:
        from arq.connections import RedisSettings

        settings = load_settings()
        url = settings.queue.redis_url.get_secret_value() if settings.queue.redis_url else ""
        return RedisSettings.from_dsn(url)


def main() -> None:
    asyncio.run(run())


if __name__ == "__main__":
    main()
