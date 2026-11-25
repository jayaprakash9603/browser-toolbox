from __future__ import annotations

from collections.abc import Mapping
from datetime import timedelta
from typing import Any

from sqlalchemy import delete, func, select

from app.core.clock import utcnow
from app.core.db import Database
from app.core.ids import new_id
from app.modules.ai.adapters.outbound.models import AiCacheRow, AiRunRow
from app.modules.ai.application.ports import AiCachePort, AiRunStore


class SqlAiRunStore(AiRunStore):
    def __init__(self, db: Database) -> None:
        self._db = db

    async def record(
        self,
        *,
        user_id: str | None,
        task: str,
        provider: str,
        model: str,
        status: str,
        prompt_tokens: int,
        completion_tokens: int,
        cached: bool,
        meta: Mapping[str, Any],
    ) -> str:
        run_id = new_id()
        async with self._db.transaction() as session:
            session.add(
                AiRunRow(
                    id=run_id,
                    user_id=user_id,
                    task=task,
                    provider=provider,
                    model=model,
                    status=status,
                    prompt_tokens=prompt_tokens,
                    completion_tokens=completion_tokens,
                    cached=cached,
                    meta=dict(meta),
                )
            )
        return run_id

    async def count_user_runs_today(self, user_id: str) -> int:
        start = utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
        async with self._db.session() as session:
            total = await session.scalar(
                select(func.count())
                .select_from(AiRunRow)
                .where(AiRunRow.user_id == user_id, AiRunRow.created_at >= start)
            )
        return int(total or 0)


class SqlAiCache(AiCachePort):
    def __init__(self, db: Database) -> None:
        self._db = db

    async def get(self, cache_key: str) -> Mapping[str, Any] | None:
        now = utcnow()
        async with self._db.session() as session:
            row = await session.scalar(
                select(AiCacheRow).where(
                    AiCacheRow.cache_key == cache_key, AiCacheRow.expires_at > now
                )
            )
        return dict(row.payload) if row is not None else None

    async def put(self, cache_key: str, payload: Mapping[str, Any], *, ttl_s: int) -> None:
        expires = utcnow() + timedelta(seconds=ttl_s)
        async with self._db.transaction() as session:
            row = await session.get(AiCacheRow, cache_key)
            if row is None:
                session.add(
                    AiCacheRow(cache_key=cache_key, payload=dict(payload), expires_at=expires)
                )
            else:
                row.payload = dict(payload)
                row.expires_at = expires

    async def purge_expired(self) -> int:
        now = utcnow()
        async with self._db.transaction() as session:
            result = await session.execute(delete(AiCacheRow).where(AiCacheRow.expires_at <= now))
            rowcount = getattr(result, "rowcount", 0) or 0
            return int(rowcount)
