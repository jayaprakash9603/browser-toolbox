"""align job assistant column lengths with ORM models

Revision ID: 9c1e3b5d7f01
Revises: 7a9c1e3b5d7f
Create Date: 2026-11-26 21:20:00.000000
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "9c1e3b5d7f01"
down_revision: str | Sequence[str] | None = "7a9c1e3b5d7f"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("ja_jobs", schema=None) as batch_op:
        batch_op.alter_column(
            "employment_type",
            existing_type=sa.String(length=32),
            type_=sa.String(length=48),
            existing_nullable=True,
        )

    with op.batch_alter_table("ja_application_events", schema=None) as batch_op:
        batch_op.alter_column(
            "kind",
            existing_type=sa.String(length=32),
            type_=sa.String(length=40),
            existing_nullable=False,
        )


def downgrade() -> None:
    with op.batch_alter_table("ja_application_events", schema=None) as batch_op:
        batch_op.alter_column(
            "kind",
            existing_type=sa.String(length=40),
            type_=sa.String(length=32),
            existing_nullable=False,
        )

    with op.batch_alter_table("ja_jobs", schema=None) as batch_op:
        batch_op.alter_column(
            "employment_type",
            existing_type=sa.String(length=48),
            type_=sa.String(length=32),
            existing_nullable=True,
        )
