from __future__ import annotations

from dataclasses import dataclass
from typing import Protocol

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


class EmbedderPort(Protocol):
    async def embed(self, texts: list[str]) -> list[list[float]]: ...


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


RAG_REPO = RepoKey[RagRepository]("rag.repository")
