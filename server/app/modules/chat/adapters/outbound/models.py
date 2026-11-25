from __future__ import annotations

from datetime import datetime
from typing import ClassVar

from sqlalchemy import ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.clock import utcnow
from app.core.db import (
    ID_LENGTH,
    Base,
    EntityMixin,
    IdMixin,
    UserOwnedMixin,
    UTCDateTime,
)


class ChatBase(Base):
    __abstract__ = True
    __owner__: ClassVar[str] = "chat"


class ChatConversationRow(EntityMixin, UserOwnedMixin, ChatBase):
    __tablename__ = "chat_conversations"

    title: Mapped[str | None] = mapped_column(String(200))


class ChatMessageRow(IdMixin, ChatBase):
    __tablename__ = "chat_messages"

    conversation_id: Mapped[str] = mapped_column(
        String(ID_LENGTH),
        ForeignKey("chat_conversations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[str] = mapped_column(
        String(ID_LENGTH),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    role: Mapped[str] = mapped_column(String(16), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime(), default=utcnow, nullable=False)
