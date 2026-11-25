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

_BUILTIN_SOURCE = RagSourceSpec(
    id="builtin.notes",
    name="Builtin notes",
    description="Placeholder source for local indexing smoke tests.",
    tags=("builtin",),
)


class RagModule(Module):
    info = ModuleInfo(
        id="rag",
        name="RAG",
        version="0.1.0",
        description="Chunk indexing, contributed sources and vector search.",
        requires=("users", "auth"),
        api_prefix="rag",
        table_prefix="rag_",
    )

    def register_models(self) -> None:
        import app.modules.rag.adapters.outbound.models  # noqa: F401

    def register(self, ctx: RegistrationContext) -> None:
        from app.core.services import UOW
        from app.modules.rag.adapters.inbound.http import build_router
        from app.modules.rag.adapters.outbound.fake_embedder import FakeEmbedder
        from app.modules.rag.adapters.outbound.repository import SqlRagRepository
        from app.modules.rag.api import RAG_REPO, RAG_SERVICE, RAG_SOURCES_REG
        from app.modules.rag.application.registry import RagSourceRegistry
        from app.modules.rag.application.service import RagService

        ctx.repositories.register(RAG_REPO, lambda session: SqlRagRepository(session))
        registry = RagSourceRegistry()
        registry.load([("rag", _BUILTIN_SOURCE)])
        ctx.provide_value(RAG_SOURCES_REG, registry)
        ctx.provide(
            RAG_SERVICE,
            lambda c: RagService(c.resolve(UOW), FakeEmbedder(), c.resolve(RAG_SOURCES_REG)),
        )
        ctx.add_router(build_router())

    def register_rag_sources(self, sources: Contributions[Any]) -> None:
        sources.add(_BUILTIN_SOURCE)

    def register_tasks(self, tasks: TaskRegistrar) -> None:
        async def embed_pending(_payload: Mapping[str, Any]) -> None:
            log.info("rag.embed.pending", status="stub")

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
