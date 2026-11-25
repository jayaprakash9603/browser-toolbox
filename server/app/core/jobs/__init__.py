"""Background work: module tasks, schedules, retries and the dead-letter log.

Locally the in-process queue runs jobs on asyncio and schedules with APScheduler (inside the API
when `queue.run_in_api` is true, otherwise in `python -m app.worker`). Cloud deployments use
arq on Redis; the same registered tasks run unchanged."""

from __future__ import annotations

import asyncio
import contextlib
import json
from collections.abc import Awaitable, Callable, Mapping
from dataclasses import dataclass, field
from datetime import timedelta
from typing import Any, Protocol

import structlog

from app.core.db.engine import Database
from app.core.db.tables import DeadLetterRow

log = structlog.get_logger("app.jobs")
TaskHandler = Callable[[Mapping[str, Any]], Awaitable[None]]


@dataclass(frozen=True, slots=True)
class Schedule:
    """Either a fixed interval or a cron expression (`minute hour day month day_of_week`)."""

    every: timedelta | None = None
    cron: str | None = None
    jitter_s: int = 0

    def __post_init__(self) -> None:
        if (self.every is None) == (self.cron is None):
            raise ValueError("a schedule needs exactly one of every= or cron=")


@dataclass(frozen=True, slots=True)
class TaskSpec:
    name: str
    handler: TaskHandler
    owner: str
    schedule: Schedule | None = None
    max_attempts: int = 5
    timeout_s: float = 300
    # Low-priority work (indexing, digests) yields to interactive work under load.
    priority: str = "normal"
    payload: Mapping[str, Any] = field(default_factory=dict)


class TaskRegistry:
    def __init__(self, is_active: Callable[[str], bool] | None = None) -> None:
        self._tasks: dict[str, TaskSpec] = {}
        self._is_active = is_active or (lambda _: True)

    def add(self, spec: TaskSpec) -> None:
        existing = self._tasks.get(spec.name)
        if existing is not None and existing.owner != spec.owner:
            raise ValueError(f"task {spec.name} already registered by {existing.owner}")
        self._tasks[spec.name] = spec

    def remove_owner(self, owner: str) -> None:
        for name in [name for name, spec in self._tasks.items() if spec.owner == owner]:
            del self._tasks[name]

    def get(self, name: str) -> TaskSpec | None:
        spec = self._tasks.get(name)
        return spec if spec is not None and self._is_active(spec.owner) else None

    def all(self) -> list[TaskSpec]:
        return [spec for spec in self._tasks.values() if self._is_active(spec.owner)]

    def scheduled(self) -> list[TaskSpec]:
        return [spec for spec in self.all() if spec.schedule is not None]


class JobQueue(Protocol):
    async def enqueue(
        self,
        name: str,
        payload: Mapping[str, Any] | None = None,
        *,
        dedupe_key: str | None = None,
        delay_s: float = 0,
    ) -> bool: ...

    async def start(self) -> None: ...

    async def stop(self) -> None: ...


def _retry_delay(attempt: int) -> float:
    return float(min(2**attempt, 300))


Enqueue = Callable[..., Awaitable[bool]]


def start_scheduler(registry: TaskRegistry, enqueue: Enqueue) -> Any:
    """APScheduler jobs that enqueue every scheduled task of the active modules."""
    from apscheduler.schedulers.asyncio import AsyncIOScheduler
    from apscheduler.triggers.cron import CronTrigger
    from apscheduler.triggers.interval import IntervalTrigger

    scheduler = AsyncIOScheduler(timezone="UTC")
    for spec in registry.scheduled():
        schedule = spec.schedule
        if schedule is None:
            continue
        trigger: Any = (
            IntervalTrigger(
                seconds=schedule.every.total_seconds(), jitter=schedule.jitter_s or None
            )
            if schedule.every is not None
            else CronTrigger.from_crontab(schedule.cron or "", timezone="UTC")
        )
        scheduler.add_job(
            enqueue,
            trigger,
            args=[spec.name],
            kwargs={"dedupe_key": "scheduled"},
            id=spec.name,
            coalesce=True,
            max_instances=1,
            replace_existing=True,
        )
    scheduler.start()
    return scheduler


async def run_with_retries(spec: TaskSpec, payload: Mapping[str, Any], db: Database | None) -> bool:
    for attempt in range(1, spec.max_attempts + 1):
        try:
            await asyncio.wait_for(spec.handler(payload), timeout=spec.timeout_s)
            return True
        except asyncio.CancelledError:
            raise
        except Exception as error:
            log.warning("task_failed", task=spec.name, attempt=attempt, error=type(error).__name__)
            if attempt == spec.max_attempts:
                if db is not None:
                    async with db.transaction() as session:
                        session.add(
                            DeadLetterRow(
                                kind="task",
                                name=spec.name,
                                payload=json.loads(json.dumps(dict(payload), default=str)),
                                error=f"{type(error).__name__}: {error}"[:2000],
                                attempts=attempt,
                            )
                        )
                log.error("task_dead_lettered", task=spec.name)
                return False
            await asyncio.sleep(_retry_delay(attempt))
    return False


class InProcessQueue:
    """asyncio workers plus APScheduler for schedules. Good for one process on one machine."""

    def __init__(
        self, registry: TaskRegistry, db: Database | None, *, concurrency: int = 4, schedules: bool
    ) -> None:
        self._registry = registry
        self._db = db
        self._semaphore = asyncio.Semaphore(concurrency)
        self._running: set[asyncio.Task[None]] = set()
        self._inflight: set[str] = set()
        self._with_schedules = schedules
        self._scheduler: Any = None

    async def enqueue(
        self,
        name: str,
        payload: Mapping[str, Any] | None = None,
        *,
        dedupe_key: str | None = None,
        delay_s: float = 0,
    ) -> bool:
        spec = self._registry.get(name)
        if spec is None:
            log.warning("task_unknown_or_inactive", task=name)
            return False
        marker = f"{name}:{dedupe_key}" if dedupe_key else None
        if marker is not None and marker in self._inflight:
            return False
        if marker is not None:
            self._inflight.add(marker)

        async def runner() -> None:
            try:
                if delay_s:
                    await asyncio.sleep(delay_s)
                async with self._semaphore:
                    await run_with_retries(spec, payload or spec.payload, self._db)
            finally:
                if marker is not None:
                    self._inflight.discard(marker)

        task = asyncio.create_task(runner(), name=f"job:{name}")
        self._running.add(task)
        task.add_done_callback(self._running.discard)
        return True

    async def start(self) -> None:
        if self._with_schedules:
            self._scheduler = start_scheduler(self._registry, self.enqueue)

    def reschedule(self) -> None:
        """Called after modules are enabled or disabled at runtime."""
        if self._scheduler is None:
            return
        self._scheduler.shutdown(wait=False)
        self._scheduler = start_scheduler(self._registry, self.enqueue)

    async def stop(self) -> None:
        if self._scheduler is not None:
            self._scheduler.shutdown(wait=False)
            self._scheduler = None
        for task in list(self._running):
            task.cancel()
        for task in list(self._running):
            with contextlib.suppress(asyncio.CancelledError):
                await task


class ArqQueue:
    """Producer side of arq. `python -m app.worker` runs the consumer with the same registry."""

    def __init__(
        self, redis_url: str, *, registry: TaskRegistry | None = None, schedules: bool = False
    ) -> None:
        self._url = redis_url
        self._pool: Any = None
        self._registry = registry
        self._with_schedules = schedules and registry is not None
        self._scheduler: Any = None

    async def start(self) -> None:
        from arq import create_pool
        from arq.connections import RedisSettings

        self._pool = await create_pool(RedisSettings.from_dsn(self._url))
        if self._with_schedules and self._registry is not None:
            self._scheduler = start_scheduler(self._registry, self.enqueue)

    def reschedule(self) -> None:
        if self._scheduler is None or self._registry is None:
            return
        self._scheduler.shutdown(wait=False)
        self._scheduler = start_scheduler(self._registry, self.enqueue)

    async def stop(self) -> None:
        if self._scheduler is not None:
            self._scheduler.shutdown(wait=False)
            self._scheduler = None
        if self._pool is not None:
            await self._pool.aclose()

    async def enqueue(
        self,
        name: str,
        payload: Mapping[str, Any] | None = None,
        *,
        dedupe_key: str | None = None,
        delay_s: float = 0,
    ) -> bool:
        job = await self._pool.enqueue_job(
            "run_task",
            name,
            dict(payload or {}),
            _job_id=f"{name}:{dedupe_key}" if dedupe_key else None,
            _defer_by=delay_s or None,
        )
        return job is not None


__all__ = [
    "ArqQueue",
    "InProcessQueue",
    "JobQueue",
    "Schedule",
    "TaskHandler",
    "TaskRegistry",
    "TaskSpec",
    "run_with_retries",
]
