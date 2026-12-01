"""ja detected job columns: portal type, source type, detection confidence

Revision ID: f1a2b3c4d5e6
Revises: 9c1e3b5d7f01
Create Date: 2026-12-01 10:00:00.000000
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "f1a2b3c4d5e6"
down_revision: str | Sequence[str] | None = "9c1e3b5d7f01"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("ja_jobs", schema=None) as batch_op:
        batch_op.add_column(sa.Column("portal_type", sa.String(length=40), nullable=True))
        batch_op.add_column(sa.Column("source_type", sa.String(length=40), nullable=True))
        batch_op.add_column(sa.Column("detection_confidence", sa.Float(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("ja_jobs", schema=None) as batch_op:
        batch_op.drop_column("detection_confidence")
        batch_op.drop_column("source_type")
        batch_op.drop_column("portal_type")
