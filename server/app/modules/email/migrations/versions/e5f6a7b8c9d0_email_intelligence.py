"""email intelligence tables and oauth sync fields

Revision ID: e5f6a7b8c9d0
Revises: b2c3d4e5f6a7
Create Date: 2026-11-26 14:30:00.000000
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

from app.core.db import base as app_types

revision: str = "e5f6a7b8c9d0"
down_revision: str | Sequence[str] | None = "b2c3d4e5f6a7"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("em_accounts") as batch:
        batch.add_column(sa.Column("refresh_token_ciphertext", sa.Text(), nullable=True))
        batch.add_column(sa.Column("token_expires_at", app_types.UTCDateTime(), nullable=True))
        batch.add_column(sa.Column("oauth_scopes", sa.String(length=512), nullable=True))
        batch.add_column(
            sa.Column("sync_enabled", sa.Boolean(), nullable=False, server_default=sa.true())
        )
        batch.add_column(
            sa.Column("preferred_sync_hour_utc", sa.Integer(), nullable=False, server_default="9")
        )
        batch.add_column(
            sa.Column("lookback_days", sa.Integer(), nullable=False, server_default="14")
        )
        batch.add_column(
            sa.Column("notify_on_updates", sa.Boolean(), nullable=False, server_default=sa.true())
        )
        batch.add_column(sa.Column("last_error", sa.String(length=400), nullable=True))
        batch.add_column(
            sa.Column("consecutive_failures", sa.Integer(), nullable=False, server_default="0")
        )

    with op.batch_alter_table("em_sync_checkpoints") as batch:
        batch.add_column(sa.Column("history_id", sa.String(length=64), nullable=True))
        batch.add_column(sa.Column("last_status", sa.String(length=32), nullable=True))
        batch.add_column(sa.Column("last_error", sa.String(length=400), nullable=True))

    op.create_table(
        "em_messages",
        sa.Column("account_id", sa.String(length=36), nullable=False),
        sa.Column("external_message_id", sa.String(length=160), nullable=False),
        sa.Column("thread_id", sa.String(length=160), nullable=True),
        sa.Column("sender_name", sa.String(length=200), nullable=True),
        sa.Column("sender_email", sa.String(length=320), nullable=True),
        sa.Column("recipient_email", sa.String(length=320), nullable=True),
        sa.Column("subject", sa.String(length=500), nullable=False, server_default=""),
        sa.Column("snippet", sa.String(length=600), nullable=False, server_default=""),
        sa.Column("received_at", app_types.UTCDateTime(), nullable=True),
        sa.Column(
            "email_type",
            sa.String(length=40),
            nullable=False,
            server_default="marketing_or_unrelated",
        ),
        sa.Column("suggested_status", sa.String(length=32), nullable=True),
        sa.Column("classification_confidence", sa.Float(), nullable=True),
        sa.Column("match_confidence", sa.Float(), nullable=True),
        sa.Column("match_state", sa.String(length=24), nullable=False, server_default="pending"),
        sa.Column("match_tier", sa.String(length=40), nullable=True),
        sa.Column("matched_application_id", sa.String(length=36), nullable=True),
        sa.Column("extracted_company", sa.String(length=160), nullable=True),
        sa.Column("extracted_role", sa.String(length=240), nullable=True),
        sa.Column("extracted_reference_id", sa.String(length=120), nullable=True),
        sa.Column("extracted_payload", app_types.JsonType, nullable=False),
        sa.Column(
            "applied_to_application", sa.Boolean(), nullable=False, server_default=sa.false()
        ),
        sa.Column("conflict_reason", sa.String(length=300), nullable=True),
        sa.Column("summary", sa.String(length=400), nullable=True),
        sa.Column("created_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("updated_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("deleted_at", app_types.UTCDateTime(), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["account_id"],
            ["em_accounts.id"],
            name=op.f("fk_em_messages_account_id_em_accounts"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_em_messages_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_em_messages")),
        sa.UniqueConstraint(
            "user_id",
            "account_id",
            "external_message_id",
            name="uq_em_messages_user_account_ext",
        ),
        info={"owner": "email"},
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_0900_ai_ci",
        mysql_engine="InnoDB",
    )
    op.create_index(op.f("ix_em_messages_account_id"), "em_messages", ["account_id"], unique=False)
    op.create_index(op.f("ix_em_messages_user_id"), "em_messages", ["user_id"], unique=False)
    op.create_index(
        "ix_em_messages_user_match", "em_messages", ["user_id", "match_state"], unique=False
    )
    op.create_index(
        "ix_em_messages_user_app",
        "em_messages",
        ["user_id", "matched_application_id"],
        unique=False,
    )

    op.create_table(
        "em_sync_logs",
        sa.Column("account_id", sa.String(length=36), nullable=False),
        sa.Column("trigger", sa.String(length=24), nullable=False, server_default="manual"),
        sa.Column("status", sa.String(length=24), nullable=False, server_default="completed"),
        sa.Column("messages_fetched", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("messages_new", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("job_emails_found", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("applications_updated", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("review_items_created", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("conflicts_found", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("error_message", sa.String(length=400), nullable=True),
        sa.Column("started_at", app_types.UTCDateTime(), nullable=False),
        sa.Column("finished_at", app_types.UTCDateTime(), nullable=True),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(
            ["account_id"],
            ["em_accounts.id"],
            name=op.f("fk_em_sync_logs_account_id_em_accounts"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_em_sync_logs_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_em_sync_logs")),
        info={"owner": "email"},
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_0900_ai_ci",
        mysql_engine="InnoDB",
    )
    op.create_index(
        op.f("ix_em_sync_logs_account_id"), "em_sync_logs", ["account_id"], unique=False
    )
    op.create_index(op.f("ix_em_sync_logs_user_id"), "em_sync_logs", ["user_id"], unique=False)
    op.create_index(
        "ix_em_sync_logs_user_started",
        "em_sync_logs",
        ["user_id", "started_at"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_em_sync_logs_user_started", table_name="em_sync_logs")
    op.drop_index(op.f("ix_em_sync_logs_user_id"), table_name="em_sync_logs")
    op.drop_index(op.f("ix_em_sync_logs_account_id"), table_name="em_sync_logs")
    op.drop_table("em_sync_logs")

    op.drop_index("ix_em_messages_user_app", table_name="em_messages")
    op.drop_index("ix_em_messages_user_match", table_name="em_messages")
    op.drop_index(op.f("ix_em_messages_user_id"), table_name="em_messages")
    op.drop_index(op.f("ix_em_messages_account_id"), table_name="em_messages")
    op.drop_table("em_messages")

    with op.batch_alter_table("em_sync_checkpoints") as batch:
        batch.drop_column("last_error")
        batch.drop_column("last_status")
        batch.drop_column("history_id")

    with op.batch_alter_table("em_accounts") as batch:
        batch.drop_column("consecutive_failures")
        batch.drop_column("last_error")
        batch.drop_column("notify_on_updates")
        batch.drop_column("lookback_days")
        batch.drop_column("preferred_sync_hour_utc")
        batch.drop_column("sync_enabled")
        batch.drop_column("oauth_scopes")
        batch.drop_column("token_expires_at")
        batch.drop_column("refresh_token_ciphertext")
