"""add product knowledge chunks

Revision ID: f63a8c4d9e02
Revises: e41f6a2b8c01
Create Date: 2026-11-26 14:20:00.000000
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import mysql

from app.core.db import base as app_types

revision: str = "f63a8c4d9e02"
down_revision: str | Sequence[str] | None = "e41f6a2b8c01"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "rag_product_chunks",
        sa.Column("source_id", sa.String(length=80), nullable=False),
        sa.Column("document_id", sa.String(length=160), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("section_title", sa.String(length=200), nullable=False),
        sa.Column("text", sa.Text(), nullable=False),
        sa.Column("metadata_json", sa.JSON().with_variant(mysql.JSON(), "mysql"), nullable=False),
        sa.Column("content_hash", sa.String(length=64), nullable=False),
        sa.Column("embedding", sa.JSON().with_variant(mysql.JSON(), "mysql"), nullable=True),
        sa.Column("deleted_at", app_types.UTCDateTime(), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("created_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("updated_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_rag_product_chunks")),
        sa.UniqueConstraint(
            "source_id",
            "document_id",
            "position",
            name=op.f("uq_rag_product_chunks_doc_pos"),
        ),
        info={"owner": "rag"},
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_0900_ai_ci",
        mysql_engine="InnoDB",
    )
    op.create_index(
        "ix_rag_product_chunks_source", "rag_product_chunks", ["source_id"], unique=False
    )
    op.create_index(
        "ix_rag_product_chunks_doc", "rag_product_chunks", ["document_id"], unique=False
    )


def downgrade() -> None:
    op.drop_index("ix_rag_product_chunks_doc", table_name="rag_product_chunks")
    op.drop_index("ix_rag_product_chunks_source", table_name="rag_product_chunks")
    op.drop_table("rag_product_chunks")
