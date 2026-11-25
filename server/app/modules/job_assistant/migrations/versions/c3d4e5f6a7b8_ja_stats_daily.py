"""ja stats daily read model

Revision ID: c3d4e5f6a7b8
Revises: 5cb9ad48e8cb
Create Date: 2026-11-25 18:55:00.000000
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import mysql

from app.core.db import base as app_types

revision: str = "c3d4e5f6a7b8"
down_revision: str | Sequence[str] | None = "5cb9ad48e8cb"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "ja_stats_daily",
        sa.Column("day", sa.String(length=10), nullable=False),
        sa.Column("metrics", sa.JSON().with_variant(mysql.JSON(), "mysql"), nullable=False),
        sa.Column("created_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("updated_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_ja_stats_daily_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_ja_stats_daily")),
        sa.UniqueConstraint("user_id", "day", name=op.f("uq_ja_stats_daily_user_day")),
        info={"owner": "job_assistant"},
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_0900_ai_ci",
        mysql_engine="InnoDB",
    )
    op.create_index(op.f("ix_ja_stats_daily_user_id"), "ja_stats_daily", ["user_id"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_ja_stats_daily_user_id"), table_name="ja_stats_daily")
    op.drop_table("ja_stats_daily")
