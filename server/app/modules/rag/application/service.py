from __future__ import annotations

from app.core.ports import UowFactory
from app.modules.rag.application.ports import (
    RAG_REPO,
    EmbedderPort,
    IndexStatus,
    SearchHit,
)
from app.modules.rag.application.registry import RagSourceRegistry
from app.modules.rag.application.sources import RagSourceSpec
from app.modules.rag.domain.errors import UnknownRagSource


class RagService:
    def __init__(
        self,
        uow: UowFactory,
        embedder: EmbedderPort,
        sources: RagSourceRegistry,
    ) -> None:
        self._uow = uow
        self._embedder = embedder
        self._sources = sources

    def list_sources(self) -> list[tuple[str, RagSourceSpec]]:
        return self._sources.list()

    async def index_document(
        self, user_id: str, source_id: str, document_id: str, chunks: list[str]
    ) -> int:
        if self._sources.get(source_id) is None:
            raise UnknownRagSource(source_id)
        async with self._uow() as work:
            repo = work.repo(RAG_REPO)
            count = await repo.upsert_chunks(user_id, source_id, document_id, chunks)
            pending = await repo.chunks_missing_embedding(user_id, source_id, document_id)
            if pending:
                vectors = await self._embedder.embed([item.text for item in pending])
                await repo.save_embeddings(
                    user_id,
                    [(item.id, vector) for item, vector in zip(pending, vectors, strict=True)],
                )
            await work.commit()
            return count

    async def status(self, user_id: str) -> list[IndexStatus]:
        async with self._uow() as work:
            rows = await work.repo(RAG_REPO).status(user_id)
            await work.commit()
            return rows

    async def search(self, user_id: str, query: str, *, limit: int = 8) -> list[SearchHit]:
        vectors = await self._embedder.embed([query])
        vector = vectors[0]
        async with self._uow() as work:
            hits = await work.repo(RAG_REPO).search(user_id, vector, limit=limit, query_text=query)
            await work.commit()
            return hits

    async def embed_pending_batch(self, *, batch_size: int = 32) -> int:
        async with self._uow() as work:
            repo = work.repo(RAG_REPO)
            pending = await repo.pending_embeddings(limit=batch_size)
            if not pending:
                return 0
            by_user: dict[str, list[tuple[str, str]]] = {}
            for item in pending:
                by_user.setdefault(item.user_id, []).append((item.id, item.text))
            total = 0
            for user_id, rows in by_user.items():
                ids = [row[0] for row in rows]
                texts = [row[1] for row in rows]
                vectors = await self._embedder.embed(texts)
                updates = list(zip(ids, vectors, strict=True))
                total += await repo.save_embeddings(user_id, updates)
            await work.commit()
            return total
