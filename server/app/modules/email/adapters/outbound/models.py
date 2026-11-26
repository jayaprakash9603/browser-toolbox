from __future__ import annotations

from datetime import datetime
from typing import Any, ClassVar

from sqlalchemy import (
    Boolean,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import (
    ID_LENGTH,
    Base,
    EntityMixin,
    IdMixin,
    JsonType,
    UserOwnedMixin,
    UTCDateTime,
)


class EmBase(Base):
    __abstract__ = True
    __owner__: ClassVar[str] = "email"


class EmEntity(EntityMixin, UserOwnedMixin, EmBase):
    __abstract__ = True


class EmAccountRow(EmEntity):
    __tablename__ = "em_accounts"
    __table_args__ = (UniqueConstraint("user_id", "address", name="uq_em_accounts_user_address"),)

    address: Mapped[str] = mapped_column(String(320), nullable=False)
    provider: Mapped[str] = mapped_column(String(32), nullable=False, default="imap")
    token_ciphertext: Mapped[str] = mapped_column(Text(), nullable=False)
    token_key_id: Mapped[str] = mapped_column(String(32), nullable=False)
    refresh_token_ciphertext: Mapped[str | None] = mapped_column(Text())
    token_expires_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    oauth_scopes: Mapped[str | None] = mapped_column(String(512))
    sync_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    preferred_sync_hour_utc: Mapped[int] = mapped_column(Integer, nullable=False, default=9)
    lookback_days: Mapped[int] = mapped_column(Integer, nullable=False, default=14)
    notify_on_updates: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    last_error: Mapped[str | None] = mapped_column(String(400))
    consecutive_failures: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    last_sync_at: Mapped[datetime | None] = mapped_column(UTCDateTime())


class EmSyncCheckpointRow(EmBase, IdMixin, UserOwnedMixin):
    __tablename__ = "em_sync_checkpoints"
    __table_args__ = (UniqueConstraint("account_id", name="uq_em_sync_checkpoints_account"),)
    account_id: Mapped[str] = mapped_column(
        String(ID_LENGTH),
        ForeignKey("em_accounts.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    last_uid: Mapped[str | None] = mapped_column(String(64))
    history_id: Mapped[str | None] = mapped_column(String(64))
    last_status: Mapped[str | None] = mapped_column(String(32))
    last_error: Mapped[str | None] = mapped_column(String(400))
    last_sync_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    created_at: Mapped[datetime] = mapped_column(UTCDateTime(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime(), nullable=False)


class EmMessageRow(EmEntity):
    __tablename__ = "em_messages"
    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "account_id",
            "external_message_id",
            name="uq_em_messages_user_account_ext",
        ),
        Index("ix_em_messages_user_match", "user_id", "match_state"),
        Index("ix_em_messages_user_app", "user_id", "matched_application_id"),
    )

    account_id: Mapped[str] = mapped_column(
        String(ID_LENGTH),
        ForeignKey("em_accounts.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    external_message_id: Mapped[str] = mapped_column(String(160), nullable=False)
    thread_id: Mapped[str | None] = mapped_column(String(160))
    sender_name: Mapped[str | None] = mapped_column(String(200))
    sender_email: Mapped[str | None] = mapped_column(String(320))
    recipient_email: Mapped[str | None] = mapped_column(String(320))
    subject: Mapped[str] = mapped_column(String(500), nullable=False, default="")
    snippet: Mapped[str] = mapped_column(String(600), nullable=False, default="")
    received_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    email_type: Mapped[str] = mapped_column(
        String(40), nullable=False, default="marketing_or_unrelated"
    )
    suggested_status: Mapped[str | None] = mapped_column(String(32))
    classification_confidence: Mapped[float | None] = mapped_column(Float())
    match_confidence: Mapped[float | None] = mapped_column(Float())
    match_state: Mapped[str] = mapped_column(String(24), nullable=False, default="pending")
    match_tier: Mapped[str | None] = mapped_column(String(40))
    matched_application_id: Mapped[str | None] = mapped_column(String(ID_LENGTH))
    extracted_company: Mapped[str | None] = mapped_column(String(160))
    extracted_role: Mapped[str | None] = mapped_column(String(240))
    extracted_reference_id: Mapped[str | None] = mapped_column(String(120))
    extracted_payload: Mapped[dict[str, Any]] = mapped_column(
        JsonType, nullable=False, default=dict
    )
    applied_to_application: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    conflict_reason: Mapped[str | None] = mapped_column(String(300))
    summary: Mapped[str | None] = mapped_column(String(400))


class EmSyncLogRow(EmBase, IdMixin, UserOwnedMixin):
    __tablename__ = "em_sync_logs"
    __table_args__ = (Index("ix_em_sync_logs_user_started", "user_id", "started_at"),)

    account_id: Mapped[str] = mapped_column(
        String(ID_LENGTH),
        ForeignKey("em_accounts.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    trigger: Mapped[str] = mapped_column(String(24), nullable=False, default="manual")
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="completed")
    messages_fetched: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    messages_new: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    job_emails_found: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    applications_updated: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    review_items_created: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    conflicts_found: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    error_message: Mapped[str | None] = mapped_column(String(400))
    started_at: Mapped[datetime] = mapped_column(UTCDateTime(), nullable=False)
    finished_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
