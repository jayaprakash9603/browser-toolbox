from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Any, Protocol

from app.core.ports import RepoKey


@dataclass(frozen=True, slots=True)
class ChunkRecord:
    id: str
    user_id: str
    source_id: str
    document_id: str
    position: int
    text: str
    embedding: list[float] | None


@dataclass(frozen=True, slots=True)
class IndexStatus:
    source_id: str
    chunks_total: int
    chunks_pending_embed: int


@dataclass(frozen=True, slots=True)
class SearchHit:
    chunk_id: str
    source_id: str
    document_id: str
    text: str
    score: float
    scope: str = "user"
    section_title: str = ""
    metadata: dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True, slots=True)
class ProductChunkInput:
    position: int
    section_title: str
    text: str
    metadata: dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True, slots=True)
class ProductChunkRecord:
    id: str
    source_id: str
    document_id: str
    position: int
    section_title: str
    text: str
    metadata: dict[str, Any]
    content_hash: str
    embedding: list[float] | None


@dataclass(frozen=True, slots=True)
class ProductSearchHit:
    chunk_id: str
    source_id: str
    document_id: str
    section_title: str
    text: str
    score: float
    metadata: dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True, slots=True)
class ProductIndexStatus:
    source_id: str
    documents_total: int
    chunks_total: int
    chunks_pending_embed: int


@dataclass(frozen=True, slots=True)
class IngestSummary:
    docs_scanned: int
    docs_indexed: int
    docs_skipped: int
    docs_deleted: int
    chunks_written: int
    embedder_backend: str
    vector_namespace: str


@dataclass(frozen=True, slots=True)
class ProductVectorItem:
    id: str
    vector: tuple[float, ...]
    metadata: dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True, slots=True)
class ProductVectorMatch:
    id: str
    score: float
    metadata: dict[str, Any] = field(default_factory=dict)


class EmbedderPort(Protocol):
    async def embed(self, texts: list[str]) -> list[list[float]]: ...


class ProductVectorStorePort(Protocol):
    async def upsert(self, namespace: str, items: Sequence[ProductVectorItem]) -> None: ...

    async def search(
        self, namespace: str, vector: Sequence[float], *, limit: int = 16
    ) -> Sequence[ProductVectorMatch]: ...

    async def delete(self, namespace: str, ids: Sequence[str]) -> None: ...


class RagRepository(Protocol):
    async def upsert_chunks(
        self,
        user_id: str,
        source_id: str,
        document_id: str,
        chunks: list[str],
    ) -> int: ...

    async def chunks_missing_embedding(
        self, user_id: str, source_id: str, document_id: str
    ) -> list[ChunkRecord]: ...

    async def pending_embeddings(self, *, limit: int) -> list[ChunkRecord]: ...

    async def save_embeddings(
        self, user_id: str, updates: list[tuple[str, list[float]]]
    ) -> int: ...

    async def status(self, user_id: str) -> list[IndexStatus]: ...

    async def search(
        self, user_id: str, query_vector: list[float], *, limit: int, query_text: str = ""
    ) -> list[SearchHit]: ...

    # Shared product knowledge store (no user_id) -------------------------------------------------

    async def product_document_hashes(self) -> dict[str, str]: ...

    async def upsert_product_chunks(
        self,
        source_id: str,
        document_id: str,
        content_hash: str,
        chunks: list[ProductChunkInput],
    ) -> tuple[list[str], list[ProductChunkRecord]]: ...

    async def delete_product_documents(self, document_ids: list[str]) -> list[str]: ...

    async def save_product_embeddings(self, updates: list[tuple[str, list[float]]]) -> int: ...

    async def product_status(self) -> list[ProductIndexStatus]: ...

    async def search_product(
        self,
        query_vector: list[float],
        *,
        limit: int,
        query_text: str = "",
        vector_scores: dict[str, float] | None = None,
        document_type: str | None = None,
        tool: str | None = None,
    ) -> list[ProductSearchHit]: ...


RAG_REPO = RepoKey[RagRepository]("rag.repository")
