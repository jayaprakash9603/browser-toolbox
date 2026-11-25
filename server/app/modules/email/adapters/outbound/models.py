from __future__ import annotations

from datetime import datetime
from typing import ClassVar

from sqlalchemy import ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import (
    ID_LENGTH,
    Base,
    EntityMixin,
    IdMixin,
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
    last_sync_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    created_at: Mapped[datetime] = mapped_column(UTCDateTime(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime(), nullable=False)
