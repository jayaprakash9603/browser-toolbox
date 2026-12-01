"""ja detection sessions, email verification tasks, evidence columns

Revision ID: a7b8c9d0e1f2
Revises: f1a2b3c4d5e6
Create Date: 2026-12-01 22:40:00.000000
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "a7b8c9d0e1f2"
down_revision: str | Sequence[str] | None = "f1a2b3c4d5e6"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("ja_applications", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column(
                "submission_status",
                sa.String(length=32),
                nullable=False,
                server_default="NOT_SUBMITTED",
            )
        )
        batch_op.add_column(sa.Column("detail_status", sa.String(length=48), nullable=True))
        batch_op.add_column(sa.Column("detection_session_id", sa.String(length=36), nullable=True))
        batch_op.add_column(sa.Column("detection_evidence", sa.JSON(), nullable=True))
        batch_op.add_column(sa.Column("gmail_permalink", sa.String(length=500), nullable=True))
        batch_op.add_column(sa.Column("matched_email_id", sa.String(length=36), nullable=True))
        batch_op.create_index(
            "ix_ja_applications_user_id_detection_session_id",
            ["user_id", "detection_session_id"],
        )

    with op.batch_alter_table("ja_browser_events", schema=None) as batch_op:
        batch_op.add_column(sa.Column("stage", sa.String(length=48), nullable=True))
        batch_op.add_column(sa.Column("evidence", sa.JSON(), nullable=True))

    op.create_table(
        "ja_detection_sessions",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.Column("deleted_at", sa.DateTime(), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("client_session_id", sa.String(length=80), nullable=False),
        sa.Column("chain_stage", sa.String(length=48), nullable=False, server_default="JOB_DETAILS"),
        sa.Column("progress_state", sa.String(length=32), nullable=False, server_default="IDLE"),
        sa.Column("job_title", sa.String(length=240), nullable=True),
        sa.Column("company_name", sa.String(length=160), nullable=True),
        sa.Column("canonical_url", sa.String(length=1000), nullable=True),
        sa.Column("original_listing_url", sa.String(length=1000), nullable=True),
        sa.Column("application_id", sa.String(length=36), nullable=True),
        sa.Column("redirect_urls", sa.JSON(), nullable=True),
        sa.Column("evidence", sa.JSON(), nullable=True),
        sa.Column("snapshot", sa.JSON(), nullable=True),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
    )
    op.create_index(
        "ix_ja_detection_sessions_user_updated",
        "ja_detection_sessions",
        ["user_id", "updated_at"],
    )
    op.create_index(
        "ix_ja_detection_sessions_user_app",
        "ja_detection_sessions",
        ["user_id", "application_id"],
    )
    op.create_index(
        "ix_ja_detection_sessions_client",
        "ja_detection_sessions",
        ["user_id", "client_session_id"],
    )

    op.create_table(
        "ja_email_verification_tasks",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.Column("deleted_at", sa.DateTime(), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("application_id", sa.String(length=36), nullable=False),
        sa.Column("detection_session_id", sa.String(length=36), nullable=True),
        sa.Column("status", sa.String(length=24), nullable=False, server_default="pending"),
        sa.Column("attempt", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("max_attempts", sa.Integer(), nullable=False, server_default="4"),
        sa.Column("next_run_at", sa.DateTime(), nullable=True),
        sa.Column("last_run_at", sa.DateTime(), nullable=True),
        sa.Column("last_error", sa.String(length=400), nullable=True),
        sa.Column("search_query", sa.String(length=500), nullable=True),
        sa.Column("matched_message_id", sa.String(length=36), nullable=True),
        sa.Column("gmail_permalink", sa.String(length=500), nullable=True),
        sa.Column("result", sa.JSON(), nullable=True),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
    )
    op.create_index(
        "ix_ja_email_verification_due",
        "ja_email_verification_tasks",
        ["status", "next_run_at"],
    )
    op.create_index(
        "ix_ja_email_verification_user_app",
        "ja_email_verification_tasks",
        ["user_id", "application_id"],
    )


def downgrade() -> None:
    op.drop_index("ix_ja_email_verification_user_app", table_name="ja_email_verification_tasks")
    op.drop_index("ix_ja_email_verification_due", table_name="ja_email_verification_tasks")
    op.drop_table("ja_email_verification_tasks")
    op.drop_index("ix_ja_detection_sessions_client", table_name="ja_detection_sessions")
    op.drop_index("ix_ja_detection_sessions_user_app", table_name="ja_detection_sessions")
    op.drop_index("ix_ja_detection_sessions_user_updated", table_name="ja_detection_sessions")
    op.drop_table("ja_detection_sessions")
    with op.batch_alter_table("ja_browser_events", schema=None) as batch_op:
        batch_op.drop_column("evidence")
        batch_op.drop_column("stage")
    with op.batch_alter_table("ja_applications", schema=None) as batch_op:
        batch_op.drop_index("ix_ja_applications_user_id_detection_session_id")
        batch_op.drop_column("matched_email_id")
        batch_op.drop_column("gmail_permalink")
        batch_op.drop_column("detection_evidence")
        batch_op.drop_column("detection_session_id")
        batch_op.drop_column("detail_status")
        batch_op.drop_column("submission_status")
