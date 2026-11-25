from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import utcnow
from app.core.db.repository import get_owned, owned
from app.core.ports import NotFound
from app.modules.chat.adapters.outbound.models import ChatConversationRow, ChatMessageRow
from app.modules.chat.application.ports import ConversationRecord, MessageRecord


class SqlChatRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def create_conversation(self, user_id: str, title: str | None) -> ConversationRecord:
        now = utcnow()
        row = ChatConversationRow(user_id=user_id, title=title, created_at=now, updated_at=now)
        self._session.add(row)
        await self._session.flush()
        return _conversation(row)

    async def get_conversation(self, user_id: str, conversation_id: str) -> ConversationRecord:
        row = await get_owned(self._session, ChatConversationRow, user_id, conversation_id)
        if row is None:
            raise NotFound("conversation not found")
        return _conversation(row)

    async def add_message(
        self, user_id: str, conversation_id: str, role: str, content: str
    ) -> MessageRecord:
        conversation = await get_owned(self._session, ChatConversationRow, user_id, conversation_id)
        if conversation is None:
            raise NotFound("conversation not found")
        now = utcnow()
        if role == "user" and not conversation.title:
            title = " ".join(content.split())[:80]
            conversation.title = title or None
        conversation.updated_at = now
        row = ChatMessageRow(
            conversation_id=conversation_id,
            user_id=user_id,
            role=role,
            content=content,
            created_at=now,
        )
        self._session.add(row)
        await self._session.flush()
        return _message(row)

    async def list_messages(
        self, user_id: str, conversation_id: str, *, limit: int = 40
    ) -> list[MessageRecord]:
        await self.get_conversation(user_id, conversation_id)
        result = await self._session.execute(
            select(ChatMessageRow)
            .where(
                ChatMessageRow.user_id == user_id,
                ChatMessageRow.conversation_id == conversation_id,
            )
            .order_by(ChatMessageRow.created_at.desc())
            .limit(limit)
        )
        rows = list(result.scalars().all())
        rows.reverse()
        return [_message(row) for row in rows]

    async def list_conversations(
        self, user_id: str, *, limit: int = 50
    ) -> list[ConversationRecord]:
        result = await self._session.execute(
            owned(ChatConversationRow, user_id)
            .order_by(ChatConversationRow.updated_at.desc())
            .limit(limit)
        )
        return [_conversation(row) for row in result.scalars().all()]


def _conversation(row: ChatConversationRow) -> ConversationRecord:
    return ConversationRecord(
        id=row.id,
        title=row.title,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


def _message(row: ChatMessageRow) -> MessageRecord:
    return MessageRecord(
        id=row.id,
        conversation_id=row.conversation_id,
        role=row.role,
        content=row.content,
        created_at=row.created_at,
    )
