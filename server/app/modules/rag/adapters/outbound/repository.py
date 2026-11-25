from __future__ import annotations

import math

from sqlalchemy import case, delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import utcnow
from app.core.ids import new_id
from app.modules.rag.adapters.outbound.models import RagChunkRow
from app.modules.rag.application.ports import ChunkRecord, IndexStatus, SearchHit


def _cosine(left: list[float], right: list[float]) -> float:
    if len(left) != len(right) or not left:
        return 0.0
    dot = sum(a * b for a, b in zip(left, right, strict=True))
    left_norm = math.sqrt(sum(value * value for value in left))
    right_norm = math.sqrt(sum(value * value for value in right))
    if not left_norm or not right_norm:
        return 0.0
    return dot / (left_norm * right_norm)


class SqlRagRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def upsert_chunks(
        self,
        user_id: str,
        source_id: str,
        document_id: str,
        chunks: list[str],
    ) -> int:
        await self._session.execute(
            delete(RagChunkRow).where(
                RagChunkRow.user_id == user_id,
                RagChunkRow.source_id == source_id,
                RagChunkRow.document_id == document_id,
            )
        )
        now = utcnow()
        for position, text in enumerate(chunks):
            self._session.add(
                RagChunkRow(
                    id=new_id(),
                    user_id=user_id,
                    source_id=source_id,
                    document_id=document_id,
                    position=position,
                    text=text,
                    created_at=now,
                    updated_at=now,
                )
            )
        await self._session.flush()
        return len(chunks)

    async def chunks_missing_embedding(
        self, user_id: str, source_id: str, document_id: str
    ) -> list[ChunkRecord]:
        stmt = select(RagChunkRow).where(
            RagChunkRow.user_id == user_id,
            RagChunkRow.source_id == source_id,
            RagChunkRow.document_id == document_id,
            RagChunkRow.embedding.is_(None),
        )
        rows = (await self._session.scalars(stmt)).all()
        return [_chunk(row) for row in rows]

    async def pending_embeddings(self, *, limit: int) -> list[ChunkRecord]:
        stmt = (
            select(RagChunkRow)
            .where(RagChunkRow.embedding.is_(None))
            .order_by(RagChunkRow.created_at)
            .limit(limit)
        )
        rows = (await self._session.scalars(stmt)).all()
        return [_chunk(row) for row in rows]

    async def save_embeddings(self, user_id: str, updates: list[tuple[str, list[float]]]) -> int:
        if not updates:
            return 0
        ids = [chunk_id for chunk_id, _ in updates]
        stmt = select(RagChunkRow).where(RagChunkRow.user_id == user_id, RagChunkRow.id.in_(ids))
        rows = {row.id: row for row in (await self._session.scalars(stmt)).all()}
        count = 0
        for chunk_id, vector in updates:
            row = rows.get(chunk_id)
            if row is None:
                continue
            row.embedding = list(vector)
            row.updated_at = utcnow()
            count += 1
        await self._session.flush()
        return count

    async def status(self, user_id: str) -> list[IndexStatus]:
        stmt = (
            select(
                RagChunkRow.source_id,
                func.count(RagChunkRow.id),
                func.sum(case((RagChunkRow.embedding.is_(None), 1), else_=0)),
            )
            .where(RagChunkRow.user_id == user_id)
            .group_by(RagChunkRow.source_id)
        )
        out: list[IndexStatus] = []
        for source_id, total, pending in await self._session.execute(stmt):
            pending_count = int(pending or 0)
            out.append(
                IndexStatus(
                    source_id=str(source_id),
                    chunks_total=int(total),
                    chunks_pending_embed=pending_count,
                )
            )
        return out

    async def search(
        self, user_id: str, query_vector: list[float], *, limit: int, query_text: str = ""
    ) -> list[SearchHit]:
        stmt = select(RagChunkRow).where(RagChunkRow.user_id == user_id)
        rows = (await self._session.scalars(stmt)).all()
        scored: list[SearchHit] = []
        query_lower = query_text.lower()
        for row in rows:
            if row.deleted_at is not None:
                continue
            embedding = _embedding_vector(row.embedding)
            score = 0.0
            if embedding:
                score = _cosine(query_vector, embedding)
            elif query_lower and query_lower in row.text.lower():
                score = 0.5
            elif not embedding:
                continue
            scored.append(
                SearchHit(
                    chunk_id=row.id,
                    source_id=row.source_id,
                    document_id=row.document_id,
                    text=row.text,
                    score=score,
                )
            )
        scored.sort(key=lambda hit: hit.score, reverse=True)
        return scored[:limit]


def _embedding_vector(raw: object) -> list[float] | None:
    if raw is None:
        return None
    if isinstance(raw, (list, tuple)):
        return [float(value) for value in raw]
    return None


def _chunk(row: RagChunkRow) -> ChunkRecord:
    vector = _embedding_vector(row.embedding)
    return ChunkRecord(
        id=row.id,
        user_id=row.user_id,
        source_id=row.source_id,
        document_id=row.document_id,
        position=row.position,
        text=row.text,
        embedding=vector,
    )
