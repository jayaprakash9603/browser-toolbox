from __future__ import annotations

from typing import Any, ClassVar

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


class RagProductChunkRow(EntityMixin, RagBase):
    """Shared, non-user-owned product documentation chunks (strictly separate from user PII)."""

    __tablename__ = "rag_product_chunks"
    __table_args__ = (
        UniqueConstraint(
            "source_id",
            "document_id",
            "position",
            name="uq_rag_product_chunks_doc_pos",
        ),
        Index("ix_rag_product_chunks_source", "source_id"),
        Index("ix_rag_product_chunks_doc", "document_id"),
    )

    source_id: Mapped[str] = mapped_column(String(80), nullable=False)
    document_id: Mapped[str] = mapped_column(String(160), nullable=False)
    position: Mapped[int] = mapped_column(Integer, nullable=False)
    section_title: Mapped[str] = mapped_column(String(200), nullable=False, default="")
    text: Mapped[str] = mapped_column(Text, nullable=False)
    metadata_json: Mapped[dict[str, Any]] = mapped_column(JsonType, nullable=False, default=dict)
    content_hash: Mapped[str] = mapped_column(String(64), nullable=False, default="")
    embedding: Mapped[list[float] | None] = mapped_column(JsonType, default=None)
