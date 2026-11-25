"""initial rag tables

Revision ID: e41f6a2b8c01
Revises:
Create Date: 2026-11-25 18:45:00.000000
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import mysql

from app.core.db import base as app_types

revision: str = "e41f6a2b8c01"
down_revision: str | Sequence[str] | None = None
branch_labels: str | Sequence[str] | None = ("rag",)
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "rag_chunks",
        sa.Column("source_id", sa.String(length=80), nullable=False),
        sa.Column("document_id", sa.String(length=120), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("text", sa.Text(), nullable=False),
        sa.Column("embedding", sa.JSON().with_variant(mysql.JSON(), "mysql"), nullable=True),
        sa.Column("deleted_at", app_types.UTCDateTime(), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("created_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("updated_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name=op.f("fk_rag_chunks_user_id"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_rag_chunks")),
        sa.UniqueConstraint(
            "user_id",
            "source_id",
            "document_id",
            "position",
            name=op.f("uq_rag_chunks_user_doc_pos"),
        ),
        info={"owner": "rag"},
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_0900_ai_ci",
        mysql_engine="InnoDB",
    )
    op.create_index(
        "ix_rag_chunks_user_source", "rag_chunks", ["user_id", "source_id"], unique=False
    )
    op.create_index(op.f("ix_rag_chunks_user_id"), "rag_chunks", ["user_id"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_rag_chunks_user_id"), table_name="rag_chunks")
    op.drop_index("ix_rag_chunks_user_source", table_name="rag_chunks")
    op.drop_table("rag_chunks")
