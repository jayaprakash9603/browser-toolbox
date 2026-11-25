from __future__ import annotations

from datetime import datetime
from typing import ClassVar

from sqlalchemy import Boolean, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.clock import utcnow
from app.core.db import ID_LENGTH, Base, IdMixin, UTCDateTime


class FlagsBase(Base):
    __abstract__ = True
    __owner__: ClassVar[str] = "flags"


class FeatureFlagRow(IdMixin, FlagsBase):
    __tablename__ = "feature_flags"
    # MySQL treats NULLs as distinct in unique keys, so global rows use an empty user id.
    __table_args__ = (UniqueConstraint("key", "scope", "subject"),)

    key: Mapped[str] = mapped_column(String(120), nullable=False)
    scope: Mapped[str] = mapped_column(String(8), nullable=False)
    subject: Mapped[str] = mapped_column(String(ID_LENGTH), nullable=False, default="")
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False)
    note: Mapped[str | None] = mapped_column(String(240))
    updated_by: Mapped[str | None] = mapped_column(String(ID_LENGTH))
    updated_at: Mapped[datetime] = mapped_column(
        UTCDateTime(), nullable=False, default=utcnow, onupdate=utcnow
    )
