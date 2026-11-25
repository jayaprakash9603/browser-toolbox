from __future__ import annotations

import asyncio
import math
import time
from collections import deque
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any, Protocol


@dataclass(frozen=True, slots=True)
class RateDecision:
    allowed: bool
    remaining: int
    retry_after_s: int


class RateLimiter(Protocol):
    async def hit(self, key: str, *, limit: int, window_s: int) -> RateDecision: ...

    async def reset(self, key: str) -> None: ...


class MemoryRateLimiter:
    """Sliding-log limiter for one process. Keys are already pseudonymous fingerprints."""

    def __init__(
        self, clock: Callable[[], float] = time.monotonic, max_keys: int = 100_000
    ) -> None:
        self._clock = clock
        self._max_keys = max_keys
        self._hits: dict[str, deque[float]] = {}
        self._lock = asyncio.Lock()

    async def hit(self, key: str, *, limit: int, window_s: int) -> RateDecision:
        async with self._lock:
            now = self._clock()
            log = self._hits.get(key)
            if log is None:
                if len(self._hits) >= self._max_keys:
                    self._hits.pop(next(iter(self._hits)))
                log = self._hits[key] = deque()
            while log and log[0] <= now - window_s:
                log.popleft()
            if len(log) >= limit:
                retry = math.ceil(log[0] + window_s - now)
                return RateDecision(False, 0, max(retry, 1))
            log.append(now)
            return RateDecision(True, limit - len(log), 0)

    async def reset(self, key: str) -> None:
        async with self._lock:
            self._hits.pop(key, None)


class RedisRateLimiter:
    """Fixed-window counter shared by every API process."""

    def __init__(self, redis_url: str) -> None:
        from redis import asyncio as redis_asyncio

        self._redis: Any = redis_asyncio.from_url(  # type: ignore[no-untyped-call]
            redis_url
        )

    async def hit(self, key: str, *, limit: int, window_s: int) -> RateDecision:
        bucket = f"bt:rl:{key}:{int(time.time()) // window_s}"
        count = int(await self._redis.incr(bucket))
        if count == 1:
            await self._redis.expire(bucket, window_s)
        if count > limit:
            ttl = int(await self._redis.ttl(bucket))
            return RateDecision(False, 0, max(ttl, 1))
        return RateDecision(True, limit - count, 0)

    async def reset(self, key: str) -> None:
        async for name in self._redis.scan_iter(f"bt:rl:{key}:*"):
            await self._redis.delete(name)
