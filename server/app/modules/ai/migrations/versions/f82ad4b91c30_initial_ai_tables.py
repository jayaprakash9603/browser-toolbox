"""initial ai tables

Revision ID: f82ad4b91c30
Revises:
Create Date: 2026-11-25 18:30:00.000000
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import mysql

from app.core.db import base as app_types

revision: str = "f82ad4b91c30"
down_revision: str | Sequence[str] | None = None
branch_labels: str | Sequence[str] | None = ("ai",)
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "ai_runs",
        sa.Column("user_id", sa.String(length=36), nullable=True),
        sa.Column("task", sa.String(length=120), nullable=False),
        sa.Column("provider", sa.String(length=32), nullable=False),
        sa.Column("model", sa.String(length=120), nullable=False),
        sa.Column("status", sa.String(length=16), nullable=False),
        sa.Column("prompt_tokens", sa.Integer(), nullable=False),
        sa.Column("completion_tokens", sa.Integer(), nullable=False),
        sa.Column("cached", sa.Boolean(), nullable=False),
        sa.Column("metadata", sa.JSON().with_variant(mysql.JSON(), "mysql"), nullable=False),
        sa.Column("created_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_ai_runs")),
        info={"owner": "ai"},
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_0900_ai_ci",
        mysql_engine="InnoDB",
    )
    op.create_index("ix_ai_runs_user_id", "ai_runs", ["user_id"], unique=False)
    op.create_index(
        "ix_ai_runs_user_id_created_at", "ai_runs", ["user_id", "created_at"], unique=False
    )

    op.create_table(
        "ai_cache",
        sa.Column("cache_key", sa.String(length=64), nullable=False),
        sa.Column("payload", sa.JSON().with_variant(mysql.JSON(), "mysql"), nullable=False),
        sa.Column("expires_at", app_types.UTCDateTime(), nullable=False),
        sa.PrimaryKeyConstraint("cache_key", name=op.f("pk_ai_cache")),
        info={"owner": "ai"},
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_0900_ai_ci",
        mysql_engine="InnoDB",
    )
    op.create_index("ix_ai_cache_expires_at", "ai_cache", ["expires_at"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_ai_cache_expires_at", table_name="ai_cache")
    op.drop_table("ai_cache")
    op.drop_index("ix_ai_runs_user_id_created_at", table_name="ai_runs")
    op.drop_index("ix_ai_runs_user_id", table_name="ai_runs")
    op.drop_table("ai_runs")
