"""Public contract: RAG source specs, service keys, DTOs and capability keys."""

from __future__ import annotations

from app.core.container import ServiceKey
from app.core.plugins.module import RAG_SOURCES
from app.modules.rag.application.ports import (
    RAG_REPO,
    IngestSummary,
    ProductIndexStatus,
    ProductSearchHit,
    SearchHit,
)
from app.modules.rag.application.registry import RagSourceRegistry
from app.modules.rag.application.service import PRODUCT_VECTOR_NAMESPACE, RagService
from app.modules.rag.application.sources import RagSourceSpec

FEATURE_KEYS = ("indexing", "search")

CAPABILITIES = ("rag.index", "rag.search", "rag.status")

RAG_SERVICE = ServiceKey[RagService]("rag.service")
RAG_SOURCES_REG = ServiceKey[RagSourceRegistry]("rag.sources_registry")

__all__ = [
    "CAPABILITIES",
    "FEATURE_KEYS",
    "PRODUCT_VECTOR_NAMESPACE",
    "RAG_REPO",
    "RAG_SERVICE",
    "RAG_SOURCES",
    "RAG_SOURCES_REG",
    "IngestSummary",
    "ProductIndexStatus",
    "ProductSearchHit",
    "RagService",
    "RagSourceRegistry",
    "RagSourceSpec",
    "SearchHit",
]
