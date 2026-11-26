from __future__ import annotations

from pathlib import Path
from typing import Any

from app.core.ports import UowFactory
from app.modules.rag.application.ingestion import (
    chunk_markdown_document,
    discover_markdown_files,
    parse_markdown_document,
)
from app.modules.rag.application.ports import (
    RAG_REPO,
    EmbedderPort,
    IndexStatus,
    IngestSummary,
    ProductIndexStatus,
    ProductSearchHit,
    ProductVectorItem,
    ProductVectorStorePort,
    SearchHit,
)
from app.modules.rag.application.registry import RagSourceRegistry
from app.modules.rag.application.sources import RagSourceSpec
from app.modules.rag.domain.errors import UnknownRagSource

PRODUCT_VECTOR_NAMESPACE = "rag_product"


class RagService:
    def __init__(
        self,
        uow: UowFactory,
        embedder: EmbedderPort,
        sources: RagSourceRegistry,
        *,
        vector_store: ProductVectorStorePort | None = None,
    ) -> None:
        self._uow = uow
        self._embedder = embedder
        self._sources = sources
        self._vector_store = vector_store

    def list_sources(self) -> list[tuple[str, RagSourceSpec]]:
        return self._sources.list()

    async def _embed(self, texts: list[str], *, strict: bool = False) -> list[list[float]]:
        if strict:
            fn: Any = self._embedder.embed
            try:
                result: list[list[float]] = await fn(texts, strict=True)
                return result
            except TypeError:
                pass
        return await self._embedder.embed(texts)

    def _embedder_backend(self) -> str:
        backend = getattr(self._embedder, "last_backend", None)
        return str(backend) if backend else type(self._embedder).__name__

    # User-owned RAG -------------------------------------------------------------------------------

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
                vectors = await self._embed([item.text for item in pending])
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

    async def search(
        self,
        user_id: str,
        query: str,
        *,
        limit: int = 8,
        scope: str = "user",
        document_type: str | None = None,
        tool: str | None = None,
    ) -> list[SearchHit]:
        vectors = await self._embed([query])
        vector = vectors[0]

        combined: list[SearchHit] = []
        if scope in ("user", "all"):
            async with self._uow() as work:
                user_hits = await work.repo(RAG_REPO).search(
                    user_id, vector, limit=limit, query_text=query
                )
                await work.commit()
            combined.extend(user_hits)

        if scope in ("product", "all"):
            product_hits = await self.search_product(
                query,
                limit=limit,
                document_type=document_type,
                tool=tool,
                _query_vector=vector,
            )
            combined.extend(
                SearchHit(
                    chunk_id=hit.chunk_id,
                    source_id=hit.source_id,
                    document_id=hit.document_id,
                    text=hit.text,
                    score=hit.score,
                    scope="product",
                    section_title=hit.section_title,
                    metadata=hit.metadata,
                )
                for hit in product_hits
            )

        combined.sort(key=lambda hit: hit.score, reverse=True)
        return combined[:limit]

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
                vectors = await self._embed(texts)
                updates = list(zip(ids, vectors, strict=True))
                total += await repo.save_embeddings(user_id, updates)
            await work.commit()
            return total

    # Shared Product Knowledge RAG -----------------------------------------------------------------

    async def ingest_product_directory(
        self,
        root_dir: Path,
        *,
        force: bool = False,
        batch_size: int = 32,
        dry_run: bool = False,
        require_real_embeddings: bool = False,
    ) -> IngestSummary:
        files = discover_markdown_files(root_dir)
        parsed_docs = [parse_markdown_document(path, root_dir) for path in files]
        seen_doc_ids = {doc.document_id for doc in parsed_docs}

        async with self._uow() as work:
            existing_hashes = await work.repo(RAG_REPO).product_document_hashes()
            await work.commit()

        to_delete = sorted(set(existing_hashes) - seen_doc_ids)
        to_index = [
            doc
            for doc in parsed_docs
            if force or existing_hashes.get(doc.document_id) != doc.content_hash
        ]
        skipped = len(parsed_docs) - len(to_index)

        if dry_run:
            planned_chunks = sum(len(chunk_markdown_document(doc)) for doc in to_index)
            return IngestSummary(
                docs_scanned=len(parsed_docs),
                docs_indexed=len(to_index),
                docs_skipped=skipped,
                docs_deleted=len(to_delete),
                chunks_written=planned_chunks,
                embedder_backend="dry_run",
                vector_namespace=PRODUCT_VECTOR_NAMESPACE,
            )

        deleted_chunk_ids: list[str] = []
        created_chunks: list[tuple[str, str, dict[str, Any]]] = []

        async with self._uow() as work:
            repo = work.repo(RAG_REPO)
            if to_delete:
                deleted_chunk_ids.extend(await repo.delete_product_documents(to_delete))
            for doc in to_index:
                chunks = chunk_markdown_document(doc)
                old_ids, saved_rows = await repo.upsert_product_chunks(
                    doc.source_id, doc.document_id, doc.content_hash, chunks
                )
                deleted_chunk_ids.extend(old_ids)
                for row in saved_rows:
                    created_chunks.append((row.id, row.text, row.metadata))
            await work.commit()

        if self._vector_store is not None and deleted_chunk_ids:
            await self._vector_store.delete(PRODUCT_VECTOR_NAMESPACE, deleted_chunk_ids)

        vector_items: list[ProductVectorItem] = []
        step = max(batch_size, 1)
        for offset in range(0, len(created_chunks), step):
            batch = created_chunks[offset : offset + step]
            texts = [item[1] for item in batch]
            vectors = await self._embed(texts, strict=require_real_embeddings)
            updates = [(item[0], vec) for item, vec in zip(batch, vectors, strict=True)]
            async with self._uow() as work:
                await work.repo(RAG_REPO).save_product_embeddings(updates)
                await work.commit()
            for (chunk_id, _, meta), vec in zip(batch, vectors, strict=True):
                vector_items.append(
                    ProductVectorItem(id=chunk_id, vector=tuple(vec), metadata=meta)
                )

        if self._vector_store is not None and vector_items:
            await self._vector_store.upsert(PRODUCT_VECTOR_NAMESPACE, vector_items)

        return IngestSummary(
            docs_scanned=len(parsed_docs),
            docs_indexed=len(to_index),
            docs_skipped=skipped,
            docs_deleted=len(to_delete),
            chunks_written=len(created_chunks),
            embedder_backend=self._embedder_backend(),
            vector_namespace=PRODUCT_VECTOR_NAMESPACE,
        )

    async def product_status(self) -> list[ProductIndexStatus]:
        async with self._uow() as work:
            rows = await work.repo(RAG_REPO).product_status()
            await work.commit()
            return rows

    async def search_product(
        self,
        query: str,
        *,
        limit: int = 8,
        document_type: str | None = None,
        tool: str | None = None,
        _query_vector: list[float] | None = None,
    ) -> list[ProductSearchHit]:
        query_vector = (
            _query_vector if _query_vector is not None else (await self._embed([query]))[0]
        )
        vector_scores: dict[str, float] | None = None
        if self._vector_store is not None:
            matches = await self._vector_store.search(
                PRODUCT_VECTOR_NAMESPACE, query_vector, limit=max(limit * 6, 32)
            )
            if matches:
                vector_scores = {match.id: match.score for match in matches}
        async with self._uow() as work:
            hits = await work.repo(RAG_REPO).search_product(
                query_vector,
                limit=limit,
                query_text=query,
                vector_scores=vector_scores,
                document_type=document_type,
                tool=tool,
            )
            await work.commit()
            return hits
