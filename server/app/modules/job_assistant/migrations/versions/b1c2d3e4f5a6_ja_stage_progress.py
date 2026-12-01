"""ja stage progress table for staged capture (never touches application status)

Revision ID: b1c2d3e4f5a6
Revises: a7b8c9d0e1f2
Create Date: 2026-12-02 09:00:00.000000
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "b1c2d3e4f5a6"
down_revision: str | Sequence[str] | None = "a7b8c9d0e1f2"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "ja_stage_progress",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.Column("deleted_at", sa.DateTime(), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("client_session_id", sa.String(length=80), nullable=False),
        sa.Column("highest_stage", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("last_seq", sa.Integer(), nullable=False, server_default="-1"),
        sa.UniqueConstraint("user_id", "client_session_id", name="uq_ja_stage_progress_session"),
    )
    op.create_index("ix_ja_stage_progress_user_id", "ja_stage_progress", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_ja_stage_progress_user_id", table_name="ja_stage_progress")
    op.drop_table("ja_stage_progress")
