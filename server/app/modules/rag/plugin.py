from __future__ import annotations

from collections.abc import Mapping
from typing import Any

import structlog

from app.core.plugins import Module, ModuleInfo, RegistrationContext
from app.core.plugins.module import (
    CapabilityContext,
    Contributions,
    FeatureFlagSpec,
    ModuleCapabilities,
    RuntimeContext,
    TaskRegistrar,
)
from app.modules.rag.api import CAPABILITIES, FEATURE_KEYS
from app.modules.rag.application.sources import RagSourceSpec

log = structlog.get_logger(__name__)

_BUILTIN_SOURCES: tuple[RagSourceSpec, ...] = (
    RagSourceSpec(
        id="builtin.notes",
        name="Builtin notes",
        description="Placeholder source for local user-scoped indexing smoke tests.",
        tags=("builtin", "user"),
    ),
    RagSourceSpec(
        id="product.overview",
        name="Product overview & architecture",
        description="Static Browser Tool Box overview, architecture and coverage docs.",
        tags=("product", "overview"),
    ),
    RagSourceSpec(
        id="product.guides",
        name="Navigation, configuration & guides",
        description="User navigation guides, integrations, configuration, security and glossary.",
        tags=("product", "guides", "navigation"),
    ),
    RagSourceSpec(
        id="product.tools",
        name="Tool documentation & user guides",
        description="Per-tool navigation, step-by-step usage guides and implementation references.",
        tags=("product", "tools"),
    ),
    RagSourceSpec(
        id="product.workflows",
        name="End-to-end workflows",
        description="Workflow documentation and sequence diagrams for Browser Tool Box features.",
        tags=("product", "workflows"),
    ),
    RagSourceSpec(
        id="product.api",
        name="Backend API reference",
        description="FastAPI endpoint specifications generated from live module routers.",
        tags=("product", "api"),
    ),
    RagSourceSpec(
        id="product.database",
        name="Database schema documentation",
        description="SQLAlchemy table definitions, constraints and relationships.",
        tags=("product", "database"),
    ),
    RagSourceSpec(
        id="product.troubleshooting",
        name="Troubleshooting playbooks",
        description="Error diagnostics, known limitations and recovery steps.",
        tags=("product", "troubleshooting"),
    ),
)


class RagModule(Module):
    info = ModuleInfo(
        id="rag",
        name="RAG",
        version="0.2.0",
        description=(
            "Chunk indexing, contributed sources, product knowledge base and hybrid search."
        ),
        requires=("users", "auth"),
        optional=("ai",),
        api_prefix="rag",
        table_prefix="rag_",
    )

    def register_models(self) -> None:
        import app.modules.rag.adapters.outbound.models  # noqa: F401

    def register(self, ctx: RegistrationContext) -> None:
        from app.core.services import UOW
        from app.modules.ai.api import AI_EMBEDDINGS, AI_VECTOR_STORE
        from app.modules.rag.adapters.inbound.http import build_router
        from app.modules.rag.adapters.outbound.ai_embedder import AiBackedEmbedder
        from app.modules.rag.adapters.outbound.repository import SqlRagRepository
        from app.modules.rag.adapters.outbound.vector_adapter import AiVectorStoreAdapter
        from app.modules.rag.api import RAG_REPO, RAG_SERVICE, RAG_SOURCES_REG
        from app.modules.rag.application.registry import RagSourceRegistry
        from app.modules.rag.application.service import RagService

        ctx.repositories.register(RAG_REPO, lambda session: SqlRagRepository(session))
        registry = RagSourceRegistry()
        registry.load([("rag", spec) for spec in _BUILTIN_SOURCES])
        ctx.provide_value(RAG_SOURCES_REG, registry)

        def _build_service(c: Any) -> RagService:
            embeddings = c.resolve(AI_EMBEDDINGS) if c.has(AI_EMBEDDINGS) else None
            raw_vector_store = c.resolve(AI_VECTOR_STORE) if c.has(AI_VECTOR_STORE) else None
            vector_adapter = (
                AiVectorStoreAdapter(raw_vector_store) if raw_vector_store is not None else None
            )
            return RagService(
                c.resolve(UOW),
                AiBackedEmbedder(embeddings),
                c.resolve(RAG_SOURCES_REG),
                vector_store=vector_adapter,
            )

        ctx.provide(RAG_SERVICE, _build_service)
        ctx.add_router(build_router())
        self._container = ctx.container

    def register_rag_sources(self, sources: Contributions[Any]) -> None:
        for spec in _BUILTIN_SOURCES:
            sources.add(spec)

    def register_tasks(self, tasks: TaskRegistrar) -> None:
        async def embed_pending(_payload: Mapping[str, Any]) -> None:
            from app.modules.rag.api import RAG_SERVICE

            container = getattr(self, "_container", None)
            if container is None or not container.has(RAG_SERVICE):
                return
            service = container.resolve(RAG_SERVICE)
            updated = await service.embed_pending_batch(batch_size=32)
            log.info("rag.embed.pending", embedded=updated)

        tasks.add("rag.embed.pending", embed_pending)

    async def start(self, ctx: RuntimeContext) -> None:
        from app.core.plugins.module import RAG_SOURCES
        from app.modules.rag.api import RAG_SOURCES_REG
        from app.modules.rag.application.registry import RagSourceRegistry

        registry = ctx.container.resolve(RAG_SOURCES_REG)
        if not isinstance(registry, RagSourceRegistry):
            raise TypeError("RAG source registry is not configured")
        contributions = [
            (module_id, item)
            for module_id, item in ctx.extensions.items(RAG_SOURCES)
            if isinstance(item, RagSourceSpec)
        ]
        registry.load(contributions)

    def register_feature_flags(self, flags: Contributions[FeatureFlagSpec]) -> None:
        flags.add(FeatureFlagSpec("indexing", default=True, description="Document chunk indexing"))
        flags.add(FeatureFlagSpec("search", default=True, description="Semantic search API"))

    def capability_manifest(self, ctx: CapabilityContext) -> ModuleCapabilities:
        features = {key: bool(ctx.features.get(key, False)) for key in FEATURE_KEYS}
        return ModuleCapabilities(features=features, capabilities=CAPABILITIES)


MODULE = RagModule()
