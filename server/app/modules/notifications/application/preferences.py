from __future__ import annotations

from pydantic import BaseModel, Field


class NotificationsUserSettings(BaseModel):
    """Exposed under /api/v1/settings/me as `notifications`."""

    email_digest: bool = Field(default=True)
    in_app: bool = Field(default=True)
