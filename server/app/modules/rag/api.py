"""Public contract: RAG source specs, service keys and capability keys."""

from __future__ import annotations

from typing import Any

from app.core.container import ServiceKey
from app.core.plugins.module import RAG_SOURCES
from app.modules.rag.application.ports import RAG_REPO
from app.modules.rag.application.registry import RagSourceRegistry
from app.modules.rag.application.sources import RagSourceSpec

FEATURE_KEYS = ("indexing", "search")

CAPABILITIES = ("rag.index", "rag.search", "rag.status")

RAG_SERVICE = ServiceKey[Any]("rag.service")
RAG_SOURCES_REG = ServiceKey[RagSourceRegistry]("rag.sources_registry")

__all__ = [
    "CAPABILITIES",
    "FEATURE_KEYS",
    "RAG_REPO",
    "RAG_SERVICE",
    "RAG_SOURCES",
    "RAG_SOURCES_REG",
    "RagSourceRegistry",
    "RagSourceSpec",
]
