from __future__ import annotations

from typing import ClassVar

from sqlalchemy import Index, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, EntityMixin, JsonType, UserOwnedMixin


class RagBase(Base):
    __abstract__ = True
    __owner__: ClassVar[str] = "rag"


class RagChunkRow(EntityMixin, UserOwnedMixin, RagBase):
    __tablename__ = "rag_chunks"
    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "source_id",
            "document_id",
            "position",
            name="uq_rag_chunks_user_doc_pos",
        ),
        Index("ix_rag_chunks_user_source", "user_id", "source_id"),
    )

    source_id: Mapped[str] = mapped_column(String(80), nullable=False)
    document_id: Mapped[str] = mapped_column(String(120), nullable=False)
    position: Mapped[int] = mapped_column(Integer, nullable=False)
    text: Mapped[str] = mapped_column(Text, nullable=False)
    embedding: Mapped[list[float] | None] = mapped_column(JsonType, default=None)
