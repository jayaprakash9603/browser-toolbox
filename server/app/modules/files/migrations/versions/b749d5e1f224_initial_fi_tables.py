"""initial fi tables

Revision ID: b749d5e1f224
Revises:
Create Date: 2026-11-25 19:00:00.000000
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

from app.core.db import base as app_types

revision: str = "b749d5e1f224"
down_revision: str | Sequence[str] | None = None
branch_labels: str | Sequence[str] | None = ("files",)
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "fi_uploads",
        sa.Column("filename", sa.String(length=255), nullable=False),
        sa.Column("content_type", sa.String(length=120), nullable=False),
        sa.Column("size_bytes", sa.Integer(), nullable=False),
        sa.Column("storage_key", sa.String(length=500), nullable=False),
        sa.Column("status", sa.String(length=16), nullable=False),
        sa.Column("deleted_at", app_types.UTCDateTime(), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("created_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("updated_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_fi_uploads_user_id"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_fi_uploads")),
        info={"owner": "files"},
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_0900_ai_ci",
        mysql_engine="InnoDB",
    )
    op.create_index(op.f("ix_fi_uploads_user_id"), "fi_uploads", ["user_id"])


def downgrade() -> None:
    op.drop_index(op.f("ix_fi_uploads_user_id"), table_name="fi_uploads")
    op.drop_table("fi_uploads")
