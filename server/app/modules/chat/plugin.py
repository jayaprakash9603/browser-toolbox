from __future__ import annotations

from typing import Any

from app.core.plugins import Module, ModuleInfo, RegistrationContext
from app.core.plugins.module import (
    CapabilityContext,
    Contributions,
    FeatureFlagSpec,
    ModuleCapabilities,
    RuntimeContext,
)
from app.modules.chat.api import CAPABILITIES, CHAT_TOOLS_REG, FEATURE_KEYS
from app.modules.chat.application.registry import ChatToolRegistry
from app.modules.chat.application.tools import ChatToolSpec
from app.modules.rag.api import ProductSearchHit, RagService, SearchHit


class _RagServiceRetriever:
    """Thin adapter binding optional `RAG_SERVICE` to `ChatKnowledgeRetriever`."""

    def __init__(self, rag: RagService) -> None:
        self._rag = rag

    async def search_product(self, query: str, *, limit: int = 6) -> list[ProductSearchHit]:
        return await self._rag.search_product(query, limit=limit)

    async def search_user(self, user_id: str, query: str, *, limit: int = 4) -> list[SearchHit]:
        return await self._rag.search(user_id, query, limit=limit, scope="user")


class ChatModule(Module):
    info = ModuleInfo(
        id="chat",
        name="Chat",
        version="0.1.0",
        description="Conversations, streamed replies, product RAG and contributed tools.",
        requires=("users", "auth"),
        optional=("rag", "ai"),
        api_prefix="chat",
        table_prefix="chat_",
    )

    def register_models(self) -> None:
        import app.modules.chat.adapters.outbound.models  # noqa: F401

    def register(self, ctx: RegistrationContext) -> None:
        from app.core.services import SCANNER, UOW
        from app.modules.ai.api import AI_STREAM
        from app.modules.chat.adapters.inbound.http import build_router
        from app.modules.chat.adapters.outbound.repository import SqlChatRepository
        from app.modules.chat.api import CHAT_REPO, CHAT_SERVICE
        from app.modules.chat.application.service import ChatService
        from app.modules.rag.api import RAG_SERVICE

        ctx.repositories.register(CHAT_REPO, lambda session: SqlChatRepository(session))
        tools_reg = ChatToolRegistry()
        ctx.provide_value(CHAT_TOOLS_REG, tools_reg)

        def _build_chat_service(c: Any) -> ChatService:
            retriever = _RagServiceRetriever(c.resolve(RAG_SERVICE)) if c.has(RAG_SERVICE) else None
            scanner = c.resolve(SCANNER) if c.has(SCANNER) else None
            redact = (lambda text: scanner.redact(text)[0]) if scanner is not None else None
            return ChatService(
                c.resolve(UOW),
                stream=c.resolve(AI_STREAM) if c.has(AI_STREAM) else None,
                retriever=retriever,
                tools=tools_reg,
                redact=redact,
            )

        ctx.provide(CHAT_SERVICE, _build_chat_service)
        ctx.add_router(build_router())

    async def start(self, ctx: RuntimeContext) -> None:
        from app.core.plugins.module import CHAT_TOOLS
        from app.modules.chat.api import CHAT_TOOLS_REG
        from app.modules.chat.application.registry import ChatToolRegistry

        registry = ctx.container.resolve(CHAT_TOOLS_REG)
        if not isinstance(registry, ChatToolRegistry):
            raise TypeError("chat tool registry is not configured")
        contributions = [
            (module_id, item)
            for module_id, item in ctx.extensions.items(CHAT_TOOLS)
            if isinstance(item, ChatToolSpec)
        ]
        registry.load(contributions)

    def register_feature_flags(self, flags: Contributions[FeatureFlagSpec]) -> None:
        flags.add(
            FeatureFlagSpec("conversations", default=True, description="Conversation threads")
        )

    def capability_manifest(self, ctx: CapabilityContext) -> ModuleCapabilities:
        features = {key: bool(ctx.features.get(key, False)) for key in FEATURE_KEYS}
        return ModuleCapabilities(features=features, capabilities=CAPABILITIES)


MODULE = ChatModule()
