"""user avatar columns

Revision ID: a1c2d3e4f5a6
Revises: 9b4a96377f68
Create Date: 2026-11-27 20:15:00.000000
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "a1c2d3e4f5a6"
down_revision: str | Sequence[str] | None = "9b4a96377f68"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("users") as batch:
        batch.add_column(sa.Column("avatar_url", sa.String(length=64), nullable=True))
        batch.add_column(sa.Column("google_picture_url", sa.String(length=2048), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("users") as batch:
        batch.drop_column("google_picture_url")
        batch.drop_column("avatar_url")
