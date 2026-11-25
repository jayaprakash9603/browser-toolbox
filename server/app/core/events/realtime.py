"""Server-sent event fan-out. Events carry ids and small facts; clients refetch what changed.

The in-memory broker serves one process (local mode). Cloud deployments with several API
processes use the Redis broker so an event published anywhere reaches every subscriber."""

from __future__ import annotations

import asyncio
import contextlib
import json
from collections import deque
from collections.abc import AsyncIterator, Mapping
from dataclasses import dataclass, field
from typing import Any, Protocol

import structlog

log = structlog.get_logger("app.realtime")


@dataclass(frozen=True, slots=True)
class RealtimeEvent:
    id: int
    type: str
    data: Mapping[str, Any]
    # None means broadcast (capabilities.changed, flags.changed).
    user_id: str | None = None

    def visible_to(self, user_id: str | None) -> bool:
        return self.user_id is None or self.user_id == user_id


@dataclass(eq=False)
class _Subscriber:
    user_id: str | None
    queue: asyncio.Queue[RealtimeEvent] = field(default_factory=lambda: asyncio.Queue(256))
    overflowed: bool = False


class RealtimeBroker(Protocol):
    async def publish(
        self, type_: str, data: Mapping[str, Any], *, user_id: str | None = None
    ) -> None: ...

    def stream(
        self, user_id: str | None, last_event_id: int | None
    ) -> AsyncIterator[RealtimeEvent]: ...

    async def start(self) -> None: ...

    async def stop(self) -> None: ...


class MemoryRealtimeBroker:
    def __init__(self, replay_size: int = 1000) -> None:
        self._next_id = 0
        self._history: deque[RealtimeEvent] = deque(maxlen=replay_size)
        self._subscribers: set[_Subscriber] = set()

    @property
    def subscriber_count(self) -> int:
        return len(self._subscribers)

    def _deliver(self, event: RealtimeEvent) -> None:
        self._history.append(event)
        for subscriber in list(self._subscribers):
            if not event.visible_to(subscriber.user_id):
                continue
            try:
                subscriber.queue.put_nowait(event)
            except asyncio.QueueFull:
                # A stalled client loses its place; it reconnects and resyncs via Last-Event-ID.
                subscriber.overflowed = True

    async def publish(
        self, type_: str, data: Mapping[str, Any], *, user_id: str | None = None
    ) -> None:
        self._next_id += 1
        self._deliver(RealtimeEvent(self._next_id, type_, dict(data), user_id))

    async def start(self) -> None:
        return None

    async def stop(self) -> None:
        self._subscribers.clear()

    async def stream(
        self, user_id: str | None, last_event_id: int | None
    ) -> AsyncIterator[RealtimeEvent]:
        subscriber = _Subscriber(user_id)
        self._subscribers.add(subscriber)
        try:
            if last_event_id is not None:
                for event in list(self._history):
                    if event.id > last_event_id and event.visible_to(user_id):
                        yield event
            while not subscriber.overflowed:
                yield await subscriber.queue.get()
        finally:
            self._subscribers.discard(subscriber)


class RedisRealtimeBroker(MemoryRealtimeBroker):
    """Publishes through a Redis channel; every process relays channel messages locally."""

    CHANNEL = "bt:realtime"

    def __init__(self, redis_url: str, replay_size: int = 1000) -> None:
        super().__init__(replay_size)
        self._url = redis_url
        self._redis: Any = None
        self._listener: asyncio.Task[None] | None = None

    async def start(self) -> None:
        from redis import asyncio as redis_asyncio

        self._redis = redis_asyncio.from_url(  # type: ignore[no-untyped-call]
            self._url
        )
        self._listener = asyncio.create_task(self._listen())

    async def stop(self) -> None:
        if self._listener is not None:
            self._listener.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._listener
        if self._redis is not None:
            await self._redis.aclose()
        await super().stop()

    async def publish(
        self, type_: str, data: Mapping[str, Any], *, user_id: str | None = None
    ) -> None:
        message = json.dumps({"type": type_, "data": dict(data), "user_id": user_id})
        sequence = await self._redis.incr(f"{self.CHANNEL}:seq")
        await self._redis.publish(self.CHANNEL, f"{sequence}|{message}")

    async def _listen(self) -> None:
        pubsub = self._redis.pubsub()
        await pubsub.subscribe(self.CHANNEL)
        async for message in pubsub.listen():
            if message.get("type") != "message":
                continue
            try:
                raw = message["data"].decode() if isinstance(message["data"], bytes) else ""
                sequence, body = raw.split("|", 1)
                decoded = json.loads(body)
                self._deliver(
                    RealtimeEvent(
                        int(sequence), decoded["type"], decoded["data"], decoded["user_id"]
                    )
                )
            except (ValueError, KeyError):
                log.warning("realtime_message_invalid")
