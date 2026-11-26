from __future__ import annotations

from pathlib import Path
from typing import Any, Literal

from pydantic import Field, SecretStr

from app.core.config.settings import LOCAL_STATE_DIR, SERVER_ROOT
from app.core.plugins import Module, ModuleInfo, ModuleSettings, RegistrationContext
from app.core.plugins.module import (
    AI_TASKS,
    CapabilityContext,
    Contributions,
    FeatureFlagSpec,
    ModuleCapabilities,
    RuntimeContext,
)
from app.modules.ai.api import CAPABILITIES, FEATURE_KEYS

RESTART: dict[str, Any] = {"reload": "restart_required"}


class AiSettings(ModuleSettings):
    provider: Literal["fake", "ollama", "openai"] = Field(
        default="fake",
        description="LLM backend (fake for tests; ollama is the local default)",
        json_schema_extra=RESTART,
    )
    ollama_base_url: str = Field(
        default="http://127.0.0.1:11434",
        description="Ollama base URL",
        json_schema_extra=RESTART,
    )
    ollama_chat_model: str = Field(default="llama3.2", description="Default chat model")
    ollama_embed_model: str = Field(
        default="nomic-embed-text", description="Default embedding model"
    )
    openai_base_url: str = Field(
        default="https://api.openai.com",
        description="OpenAI-compatible base URL",
        json_schema_extra=RESTART,
    )
    openai_api_key: SecretStr | None = None
    openai_chat_model: str = Field(default="gpt-4o-mini", description="OpenAI chat model")
    openai_embed_model: str = Field(
        default="text-embedding-3-small",
        description="OpenAI embedding model",
    )
    provider_timeout_s: float = Field(default=120.0, gt=1, le=600)
    cache_enabled: bool = Field(default=False, description="Persist identical task results")
    cache_ttl_s: int = Field(default=3600, ge=60, le=86_400)
    max_requests_per_user_per_day: int = Field(default=200, ge=1, le=10_000)
    max_tokens_per_request: int = Field(default=4096, ge=64, le=32_768)
    vector_dimensions: int = Field(default=768, ge=8, le=4096)
    vector_index_dir: str | None = Field(
        default=None,
        description="Directory for the local vector index (defaults to server/var/ai/vectors)",
        json_schema_extra=RESTART,
    )
    circuit_failure_threshold: int = Field(default=5, ge=1, le=50)
    circuit_recovery_s: int = Field(default=60, ge=5, le=3600)
    max_concurrent_llm_requests: int = Field(
        default=2,
        ge=1,
        le=32,
        description="Upper bound on concurrent LLM completions (protects local Ollama)",
    )


class AiModule(Module):
    info = ModuleInfo(
        id="ai",
        name="AI platform",
        version="0.1.0",
        description="LLM routing, task execution, optional cache and local vector search.",
        requires=("audit",),
        optional=("users",),
        api_prefix="ai",
        table_prefix="ai_",
    )
    settings_model = AiSettings

    def register_models(self) -> None:
        import app.modules.ai.adapters.outbound.models  # noqa: F401

    def register(self, ctx: RegistrationContext) -> None:
        from app.core.services import DATABASE
        from app.modules.ai.adapters.inbound.http import build_router
        from app.modules.ai.adapters.outbound.factory import build_providers
        from app.modules.ai.adapters.outbound.local_hnsw import LocalHnswVectorStore
        from app.modules.ai.adapters.outbound.store import SqlAiCache, SqlAiRunStore
        from app.modules.ai.api import (
            AI_EMBEDDINGS,
            AI_EXECUTOR,
            AI_LLM,
            AI_ROUTER,
            AI_STREAM,
            AI_VECTOR_STORE,
        )
        from app.modules.ai.application.executor import AIExecutor
        from app.modules.ai.application.registry import AITaskRegistry
        from app.modules.ai.application.router import ProviderRouter

        live = ctx.live_settings(AiSettings)
        providers = build_providers(live())

        db = ctx.container.resolve(DATABASE)
        runs = SqlAiRunStore(db)
        cache = SqlAiCache(db)
        settings = live()
        index_root = Path(settings.vector_index_dir or (LOCAL_STATE_DIR / "ai" / "vectors"))
        if not index_root.is_absolute():
            index_root = SERVER_ROOT / index_root
        vector = LocalHnswVectorStore(index_root, dimensions=settings.vector_dimensions)

        registry = AITaskRegistry()
        router = ProviderRouter(
            provider=providers.kind,
            llm=providers.llm,
            failure_threshold=settings.circuit_failure_threshold,
            recovery_s=float(settings.circuit_recovery_s),
            max_concurrency=settings.max_concurrent_llm_requests,
        )
        executor = AIExecutor(
            registry,
            router,
            runs,
            cache,
            max_requests_per_user_per_day=lambda: live().max_requests_per_user_per_day,
            max_tokens_per_request=lambda: live().max_tokens_per_request,
            cache_enabled=lambda: live().cache_enabled,
            cache_ttl_s=lambda: live().cache_ttl_s,
        )

        ctx.provide_value(AI_LLM, providers.llm)
        ctx.provide_value(AI_EMBEDDINGS, providers.embeddings)
        ctx.provide_value(AI_STREAM, providers.stream)
        ctx.provide_value(AI_VECTOR_STORE, vector)
        ctx.provide_value(AI_ROUTER, router)
        ctx.provide_value(AI_EXECUTOR, executor)
        ctx.add_router(build_router())

    async def start(self, ctx: RuntimeContext) -> None:
        from app.modules.ai.api import AI_EXECUTOR

        executor = ctx.container.resolve(AI_EXECUTOR)
        executor.registry.load(ctx.extensions.items(AI_TASKS))

    def register_feature_flags(self, flags: Contributions[FeatureFlagSpec]) -> None:
        flags.add(FeatureFlagSpec("tasks", default=True, description="Structured AI task API"))
        flags.add(
            FeatureFlagSpec("cache", default=False, description="Optional ai_cache persistence")
        )
        flags.add(FeatureFlagSpec("vector", default=True, description="Local vector index API"))

    def capability_manifest(self, ctx: CapabilityContext) -> ModuleCapabilities:
        features = {key: bool(ctx.features.get(key, False)) for key in FEATURE_KEYS}
        return ModuleCapabilities(features=features, capabilities=CAPABILITIES)


MODULE = AiModule()
