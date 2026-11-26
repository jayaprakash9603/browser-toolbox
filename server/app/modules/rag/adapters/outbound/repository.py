from __future__ import annotations

import math
import re
from typing import Any

from rank_bm25 import BM25Okapi
from sqlalchemy import case, delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import utcnow
from app.core.ids import new_id
from app.modules.rag.adapters.outbound.models import RagChunkRow, RagProductChunkRow
from app.modules.rag.application.ports import (
    ChunkRecord,
    IndexStatus,
    ProductChunkInput,
    ProductChunkRecord,
    ProductIndexStatus,
    ProductSearchHit,
    SearchHit,
)

_TOKEN_RE = re.compile(r"[a-z0-9]+")
_GUIDE_HINTS = frozenset(
    {
        "how",
        "use",
        "find",
        "where",
        "open",
        "navigate",
        "navigation",
        "guide",
        "steps",
        "shortcut",
        "route",
        "tab",
        "menu",
        "launch",
        "access",
    }
)


def _tokenize(text: str) -> list[str]:
    return _TOKEN_RE.findall(text.lower())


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

    # User-owned chunks ----------------------------------------------------------------------------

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
        rows = [row for row in (await self._session.scalars(stmt)).all() if row.deleted_at is None]
        if not rows:
            return []

        bm25_scores: list[float] = [0.0] * len(rows)
        query_tokens = _tokenize(query_text)
        if query_tokens:
            corpus = [_tokenize(row.text) for row in rows]
            if any(corpus):
                bm25 = BM25Okapi(corpus)
                raw_scores = [float(s) for s in bm25.get_scores(query_tokens)]
                max_bm25 = max(raw_scores) if raw_scores else 0.0
                if max_bm25 > 0.0:
                    bm25_scores = [s / max_bm25 for s in raw_scores]

        scored: list[SearchHit] = []
        query_lower = query_text.lower()
        for idx, row in enumerate(rows):
            embedding = _embedding_vector(row.embedding)
            vec_score = _cosine(query_vector, embedding) if embedding else 0.0
            lex_score = bm25_scores[idx]
            if lex_score == 0.0 and query_lower and query_lower in row.text.lower():
                lex_score = 0.5
            if embedding and query_tokens:
                score = (vec_score * 0.65) + (lex_score * 0.35)
            elif embedding:
                score = vec_score
            elif lex_score > 0.0:
                score = lex_score
            else:
                continue
            scored.append(
                SearchHit(
                    chunk_id=row.id,
                    source_id=row.source_id,
                    document_id=row.document_id,
                    text=row.text,
                    score=score,
                    scope="user",
                )
            )
        scored.sort(key=lambda hit: hit.score, reverse=True)
        return scored[:limit]

    # Shared product knowledge chunks (no user_id) -------------------------------------------------

    async def product_document_hashes(self) -> dict[str, str]:
        stmt = (
            select(
                RagProductChunkRow.document_id,
                RagProductChunkRow.content_hash,
                func.sum(case((RagProductChunkRow.embedding.is_(None), 1), else_=0)),
            )
            .where(RagProductChunkRow.deleted_at.is_(None))
            .group_by(RagProductChunkRow.document_id, RagProductChunkRow.content_hash)
        )
        rows = await self._session.execute(stmt)
        return {
            str(doc_id): str(content_hash)
            for doc_id, content_hash, pending in rows
            if int(pending or 0) == 0
        }

    async def upsert_product_chunks(
        self,
        source_id: str,
        document_id: str,
        content_hash: str,
        chunks: list[ProductChunkInput],
    ) -> tuple[list[str], list[ProductChunkRecord]]:
        old_ids = list(
            (
                await self._session.scalars(
                    select(RagProductChunkRow.id).where(
                        RagProductChunkRow.document_id == document_id
                    )
                )
            ).all()
        )
        if old_ids:
            await self._session.execute(
                delete(RagProductChunkRow).where(RagProductChunkRow.document_id == document_id)
            )

        now = utcnow()
        created: list[RagProductChunkRow] = []
        for item in chunks:
            row = RagProductChunkRow(
                id=new_id(),
                source_id=source_id,
                document_id=document_id,
                position=item.position,
                section_title=item.section_title[:200],
                text=item.text,
                metadata_json=dict(item.metadata),
                content_hash=content_hash,
                created_at=now,
                updated_at=now,
            )
            self._session.add(row)
            created.append(row)
        await self._session.flush()
        return [str(cid) for cid in old_ids], [_product_chunk(r) for r in created]

    async def delete_product_documents(self, document_ids: list[str]) -> list[str]:
        if not document_ids:
            return []
        old_ids = list(
            (
                await self._session.scalars(
                    select(RagProductChunkRow.id).where(
                        RagProductChunkRow.document_id.in_(document_ids)
                    )
                )
            ).all()
        )
        if old_ids:
            await self._session.execute(
                delete(RagProductChunkRow).where(RagProductChunkRow.document_id.in_(document_ids))
            )
            await self._session.flush()
        return [str(cid) for cid in old_ids]

    async def save_product_embeddings(self, updates: list[tuple[str, list[float]]]) -> int:
        if not updates:
            return 0
        ids = [chunk_id for chunk_id, _ in updates]
        stmt = select(RagProductChunkRow).where(RagProductChunkRow.id.in_(ids))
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

    async def product_status(self) -> list[ProductIndexStatus]:
        stmt = (
            select(
                RagProductChunkRow.source_id,
                func.count(func.distinct(RagProductChunkRow.document_id)),
                func.count(RagProductChunkRow.id),
                func.sum(case((RagProductChunkRow.embedding.is_(None), 1), else_=0)),
            )
            .where(RagProductChunkRow.deleted_at.is_(None))
            .group_by(RagProductChunkRow.source_id)
            .order_by(RagProductChunkRow.source_id)
        )
        out: list[ProductIndexStatus] = []
        for source_id, docs_total, total, pending in await self._session.execute(stmt):
            out.append(
                ProductIndexStatus(
                    source_id=str(source_id),
                    documents_total=int(docs_total or 0),
                    chunks_total=int(total or 0),
                    chunks_pending_embed=int(pending or 0),
                )
            )
        return out

    async def search_product(
        self,
        query_vector: list[float],
        *,
        limit: int,
        query_text: str = "",
        vector_scores: dict[str, float] | None = None,
        document_type: str | None = None,
        tool: str | None = None,
    ) -> list[ProductSearchHit]:
        stmt = select(RagProductChunkRow).where(RagProductChunkRow.deleted_at.is_(None))
        rows = list((await self._session.scalars(stmt)).all())
        if not rows:
            return []

        filtered: list[RagProductChunkRow] = []
        for row in rows:
            meta = _metadata_dict(row.metadata_json)
            if document_type and meta.get("document_type") != document_type:
                continue
            if tool and meta.get("tool") != tool:
                continue
            filtered.append(row)
        if not filtered:
            return []

        query_tokens = _tokenize(query_text)
        query_token_set = set(query_tokens)
        wants_guide = bool(query_token_set & _GUIDE_HINTS)

        bm25_scores: list[float] = [0.0] * len(filtered)
        if query_tokens:
            corpus = [_tokenize(row.text) for row in filtered]
            if any(corpus):
                bm25 = BM25Okapi(corpus)
                raw_scores = [float(s) for s in bm25.get_scores(query_tokens)]
                max_bm25 = max(raw_scores) if raw_scores else 0.0
                if max_bm25 > 0.0:
                    bm25_scores = [s / max_bm25 for s in raw_scores]

        scored: list[ProductSearchHit] = []
        query_lower = query_text.lower()
        precomputed = vector_scores or {}

        for idx, row in enumerate(filtered):
            meta = _metadata_dict(row.metadata_json)
            if row.id in precomputed:
                vec_score = max(0.0, float(precomputed[row.id]))
                has_vec = True
            else:
                embedding = _embedding_vector(row.embedding)
                has_vec = embedding is not None and len(embedding) > 0
                vec_score = max(0.0, _cosine(query_vector, embedding)) if embedding else 0.0

            lex_score = bm25_scores[idx]
            if lex_score == 0.0 and query_lower and query_lower in row.text.lower():
                lex_score = 0.45

            boost = _metadata_boost(query_lower, query_token_set, wants_guide, row, meta)

            if has_vec and query_tokens:
                base = (vec_score * 0.55) + (lex_score * 0.45)
            elif has_vec:
                base = vec_score
            elif lex_score > 0.0:
                base = lex_score
            else:
                continue

            total_score = base + boost
            if total_score <= 0.0:
                continue
            scored.append(
                ProductSearchHit(
                    chunk_id=row.id,
                    source_id=row.source_id,
                    document_id=row.document_id,
                    section_title=row.section_title,
                    text=row.text,
                    score=round(total_score, 6),
                    metadata=meta,
                )
            )

        scored.sort(key=lambda hit: hit.score, reverse=True)
        return scored[:limit]


def _metadata_boost(
    query_lower: str,
    query_tokens: set[str],
    wants_guide: bool,
    row: RagProductChunkRow,
    meta: dict[str, Any],
) -> float:
    boost = 0.0
    tool_name = str(meta.get("tool_name") or "").lower()
    tool_id = str(meta.get("tool") or "").lower()
    route = str(meta.get("route") or "").lower()
    section_lower = row.section_title.lower()

    if (tool_name and len(tool_name) >= 3 and tool_name in query_lower) or (
        tool_id and tool_id in query_lower
    ):
        boost += 0.35
    elif tool_name:
        name_tokens = set(_tokenize(tool_name))
        if name_tokens and name_tokens.issubset(query_tokens):
            boost += 0.25

    if route and len(route) > 2 and route in query_lower:
        boost += 0.20

    if wants_guide and (
        "how to use" in section_lower
        or "where to find" in section_lower
        or "navigation" in section_lower
        or meta.get("document_type") == "navigation_guide"
    ):
        boost += 0.12

    return boost


def _metadata_dict(raw: object) -> dict[str, Any]:
    if isinstance(raw, dict):
        return {str(k): v for k, v in raw.items()}
    return {}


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


def _product_chunk(row: RagProductChunkRow) -> ProductChunkRecord:
    return ProductChunkRecord(
        id=row.id,
        source_id=row.source_id,
        document_id=row.document_id,
        position=row.position,
        section_title=row.section_title,
        text=row.text,
        metadata=_metadata_dict(row.metadata_json),
        content_hash=row.content_hash,
        embedding=_embedding_vector(row.embedding),
    )
