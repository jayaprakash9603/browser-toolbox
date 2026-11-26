"""Public contract: chat tool specs, service keys and capability keys."""

from __future__ import annotations

from app.core.container import ServiceKey
from app.core.plugins.module import CHAT_TOOLS
from app.modules.chat.application.ports import CHAT_REPO
from app.modules.chat.application.registry import ChatToolRegistry
from app.modules.chat.application.service import ChatService
from app.modules.chat.application.tools import ChatToolHandler, ChatToolSpec

FEATURE_KEYS = ("conversations",)

CAPABILITIES = ("chat.conversations", "chat.messages")

CHAT_SERVICE = ServiceKey[ChatService]("chat.service")
CHAT_TOOLS_REG = ServiceKey[ChatToolRegistry]("chat.tools_registry")

__all__ = [
    "CAPABILITIES",
    "CHAT_REPO",
    "CHAT_SERVICE",
    "CHAT_TOOLS",
    "CHAT_TOOLS_REG",
    "FEATURE_KEYS",
    "ChatService",
    "ChatToolHandler",
    "ChatToolRegistry",
    "ChatToolSpec",
]
