"""Public contract: task specs, service keys and capability keys."""

from __future__ import annotations

from app.core.container import ServiceKey
from app.modules.ai.application.executor import AIExecutor
from app.modules.ai.application.ports import EmbeddingPort, LLMPort, StreamPort, VectorStorePort
from app.modules.ai.application.router import ProviderRouter
from app.modules.ai.application.tasks import AITaskSpec, ConsentMode
from app.modules.ai.domain.errors import (
    ConsentRequired,
    LimitExceeded,
    SchemaValidationFailed,
    UnknownTask,
)

FEATURE_KEYS = ("tasks", "cache", "vector")

CAPABILITIES = ("ai.execute", "ai.health")

AI_EXECUTOR = ServiceKey[AIExecutor]("ai.executor")
AI_ROUTER = ServiceKey[ProviderRouter]("ai.router")
AI_LLM = ServiceKey[LLMPort]("ai.llm")
AI_EMBEDDINGS = ServiceKey[EmbeddingPort]("ai.embeddings")
AI_STREAM = ServiceKey[StreamPort]("ai.stream")
AI_VECTOR_STORE = ServiceKey[VectorStorePort]("ai.vector_store")

__all__ = [
    "AI_EMBEDDINGS",
    "AI_EXECUTOR",
    "AI_LLM",
    "AI_ROUTER",
    "AI_STREAM",
    "AI_VECTOR_STORE",
    "CAPABILITIES",
    "FEATURE_KEYS",
    "AIExecutor",
    "AITaskSpec",
    "ConsentMode",
    "ConsentRequired",
    "LimitExceeded",
    "SchemaValidationFailed",
    "UnknownTask",
]
