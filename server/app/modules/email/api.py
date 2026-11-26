"""Public contract of the email module."""

from __future__ import annotations

from typing import Any

from app.core.container import ServiceKey
from app.core.ports import RepoKey
from app.modules.email.application.ports import EmailRepository

EMAIL_REPO = RepoKey[EmailRepository]("email.repository")
EMAIL_SERVICE = ServiceKey[Any]("email.service")

CAPABILITIES: tuple[str, ...] = (
    "accounts",
    "sync",
    "checkpoints",
    "gmail_oauth",
    "job_updates",
    "review_queue",
)

__all__ = ["CAPABILITIES", "EMAIL_REPO", "EMAIL_SERVICE"]
