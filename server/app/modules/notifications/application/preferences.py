from __future__ import annotations

from pydantic import BaseModel, Field


class NotificationChannel(BaseModel):
    email: bool = True
    in_app: bool = True
    browser: bool = False


class NotificationsUserSettings(BaseModel):
    """Exposed under /api/v1/settings/me as `notifications`."""

    email_digest: bool = Field(default=True)
    in_app: bool = Field(default=True)
    job_application_updates: NotificationChannel = Field(default_factory=NotificationChannel)
    interview_reminders: NotificationChannel = Field(default_factory=NotificationChannel)
    assessment_deadlines: NotificationChannel = Field(default_factory=NotificationChannel)
    recruiter_emails: NotificationChannel = Field(default_factory=NotificationChannel)
    job_discovery: NotificationChannel = Field(default_factory=NotificationChannel)
    ai_recommendations: NotificationChannel = Field(default_factory=NotificationChannel)
    weekly_summary: NotificationChannel = Field(default_factory=NotificationChannel)
    product_announcements: NotificationChannel = Field(default_factory=NotificationChannel)
