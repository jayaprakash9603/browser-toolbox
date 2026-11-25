"""initial email tables

Revision ID: b2c3d4e5f6a7
Revises:
Create Date: 2026-11-25 18:50:00.000000
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

from app.core.db import base as app_types

revision: str = "b2c3d4e5f6a7"
down_revision: str | Sequence[str] | None = None
branch_labels: str | Sequence[str] | None = ("email",)
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "em_accounts",
        sa.Column("address", sa.String(length=320), nullable=False),
        sa.Column("provider", sa.String(length=32), nullable=False),
        sa.Column("token_ciphertext", sa.Text(), nullable=False),
        sa.Column("token_key_id", sa.String(length=32), nullable=False),
        sa.Column("last_sync_at", app_types.UTCDateTime(), nullable=True),
        sa.Column("created_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("updated_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("deleted_at", app_types.UTCDateTime(), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_em_accounts_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_em_accounts")),
        sa.UniqueConstraint("user_id", "address", name=op.f("uq_em_accounts_user_address")),
        info={"owner": "email"},
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_0900_ai_ci",
        mysql_engine="InnoDB",
    )
    op.create_index(op.f("ix_em_accounts_user_id"), "em_accounts", ["user_id"], unique=False)

    op.create_table(
        "em_sync_checkpoints",
        sa.Column("account_id", sa.String(length=36), nullable=False),
        sa.Column("last_uid", sa.String(length=64), nullable=True),
        sa.Column("last_sync_at", app_types.UTCDateTime(), nullable=True),
        sa.Column("created_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("updated_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["account_id"],
            ["em_accounts.id"],
            name=op.f("fk_em_sync_checkpoints_account_id_em_accounts"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_em_sync_checkpoints_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_em_sync_checkpoints")),
        sa.UniqueConstraint("account_id", name=op.f("uq_em_sync_checkpoints_account")),
        info={"owner": "email"},
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_0900_ai_ci",
        mysql_engine="InnoDB",
    )
    op.create_index(
        op.f("ix_em_sync_checkpoints_account_id"),
        "em_sync_checkpoints",
        ["account_id"],
        unique=False,
    )
    op.create_index(op.f("ix_em_sync_checkpoints_user_id"), "em_sync_checkpoints", ["user_id"])


def downgrade() -> None:
    op.drop_index(op.f("ix_em_sync_checkpoints_user_id"), table_name="em_sync_checkpoints")
    op.drop_index(op.f("ix_em_sync_checkpoints_account_id"), table_name="em_sync_checkpoints")
    op.drop_table("em_sync_checkpoints")
    op.drop_index(op.f("ix_em_accounts_user_id"), table_name="em_accounts")
    op.drop_table("em_accounts")
