from __future__ import annotations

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


class ChatModule(Module):
    info = ModuleInfo(
        id="chat",
        name="Chat",
        version="0.1.0",
        description="Conversations, streamed replies and contributed tools.",
        requires=("users", "auth"),
        optional=("rag", "ai"),
        api_prefix="chat",
        table_prefix="chat_",
    )

    def register_models(self) -> None:
        import app.modules.chat.adapters.outbound.models  # noqa: F401

    def register(self, ctx: RegistrationContext) -> None:
        from app.core.services import UOW
        from app.modules.ai.api import AI_STREAM
        from app.modules.chat.adapters.inbound.http import build_router
        from app.modules.chat.adapters.outbound.repository import SqlChatRepository
        from app.modules.chat.api import CHAT_REPO, CHAT_SERVICE
        from app.modules.chat.application.service import ChatService

        ctx.repositories.register(CHAT_REPO, lambda session: SqlChatRepository(session))
        ctx.provide_value(CHAT_TOOLS_REG, ChatToolRegistry())
        ctx.provide(
            CHAT_SERVICE,
            lambda c: ChatService(
                c.resolve(UOW),
                stream=c.resolve(AI_STREAM) if c.has(AI_STREAM) else None,
            ),
        )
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
