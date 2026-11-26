from __future__ import annotations

import structlog

from app.modules.ai.api import EmbeddingPort, EmbeddingRequest
from app.modules.rag.adapters.outbound.fake_embedder import FakeEmbedder

log = structlog.get_logger("app.rag.embedder")


class AiBackedEmbedder:
    """Uses the configured AI embedding provider (Ollama/OpenAI) with optional fallback."""

    def __init__(self, embeddings: EmbeddingPort | None) -> None:
        self._embeddings = embeddings
        self._fallback = FakeEmbedder()
        self.last_backend: str = "fake_fallback"

    async def embed(self, texts: list[str], *, strict: bool = False) -> list[list[float]]:
        if not texts:
            return []
        if self._embeddings is None:
            if strict:
                raise RuntimeError(
                    "Real embeddings required, but the AI embedding provider is not enabled. "
                    "Enable modules.ai (provider: ollama) and pull nomic-embed-text."
                )
            self.last_backend = "fake_fallback"
            return await self._fallback.embed(texts)
        try:
            response = await self._embeddings.embed(EmbeddingRequest(texts=tuple(texts)))
            if len(response.vectors) == len(texts) and all(len(v) > 0 for v in response.vectors):
                self.last_backend = f"ai:{response.model}"
                return [list(v) for v in response.vectors]
            if strict:
                raise RuntimeError("Embedding provider returned empty vectors.")
        except Exception as error:
            if strict:
                raise RuntimeError(
                    f"Real embeddings failed ({type(error).__name__}: {error}). "
                    "Ensure Ollama is running and `ollama pull nomic-embed-text` is installed."
                ) from error
            log.debug("rag.embedder.fallback", error=type(error).__name__)
        self.last_backend = "fake_fallback"
        return await self._fallback.embed(texts)
