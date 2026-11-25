from __future__ import annotations

from collections.abc import AsyncIterator, Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any, Protocol

from app.modules.ai.domain.messages import ChatMessage


@dataclass(frozen=True, slots=True)
class LLMRequest:
    messages: Sequence[ChatMessage]
    max_tokens: int = 1024
    temperature: float = 0.2
    model: str | None = None
    format_json: bool = False


@dataclass(frozen=True, slots=True)
class LLMResponse:
    content: str
    model: str
    prompt_tokens: int = 0
    completion_tokens: int = 0


@dataclass(frozen=True, slots=True)
class EmbeddingRequest:
    texts: Sequence[str]
    model: str | None = None


@dataclass(frozen=True, slots=True)
class EmbeddingResponse:
    vectors: tuple[tuple[float, ...], ...]
    model: str
    dimensions: int


@dataclass(frozen=True, slots=True)
class VectorUpsert:
    id: str
    vector: Sequence[float]
    metadata: Mapping[str, Any] = field(default_factory=dict)


@dataclass(frozen=True, slots=True)
class VectorMatch:
    id: str
    score: float
    metadata: Mapping[str, Any]


class LLMPort(Protocol):
    async def complete(self, request: LLMRequest) -> LLMResponse: ...


class EmbeddingPort(Protocol):
    async def embed(self, request: EmbeddingRequest) -> EmbeddingResponse: ...


class StreamPort(Protocol):
    def stream(self, request: LLMRequest) -> AsyncIterator[str]: ...


class VectorStorePort(Protocol):
    async def upsert(self, namespace: str, items: Sequence[VectorUpsert]) -> None: ...

    async def search(
        self, namespace: str, vector: Sequence[float], *, limit: int = 10
    ) -> Sequence[VectorMatch]: ...

    async def delete(self, namespace: str, ids: Sequence[str]) -> None: ...


class AiRunStore(Protocol):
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
    ) -> str: ...

    async def count_user_runs_today(self, user_id: str) -> int: ...


class AiCachePort(Protocol):
    async def get(self, cache_key: str) -> Mapping[str, Any] | None: ...

    async def put(self, cache_key: str, payload: Mapping[str, Any], *, ttl_s: int) -> None: ...
