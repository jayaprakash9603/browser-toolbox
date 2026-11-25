from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Protocol

from app.core.ports import RepoKey


@dataclass(frozen=True, slots=True)
class ConversationRecord:
    id: str
    title: str | None
    created_at: datetime
    updated_at: datetime


@dataclass(frozen=True, slots=True)
class MessageRecord:
    id: str
    conversation_id: str
    role: str
    content: str
    created_at: datetime


class ChatRepository(Protocol):
    async def create_conversation(self, user_id: str, title: str | None) -> ConversationRecord: ...

    async def get_conversation(self, user_id: str, conversation_id: str) -> ConversationRecord: ...

    async def add_message(
        self, user_id: str, conversation_id: str, role: str, content: str
    ) -> MessageRecord: ...

    async def list_messages(
        self, user_id: str, conversation_id: str, *, limit: int = 40
    ) -> list[MessageRecord]: ...

    async def list_conversations(
        self, user_id: str, *, limit: int = 50
    ) -> list[ConversationRecord]: ...


CHAT_REPO = RepoKey[ChatRepository]("chat.repository")
