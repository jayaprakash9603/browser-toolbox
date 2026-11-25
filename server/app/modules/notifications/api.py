from __future__ import annotations

from typing import Any

from app.core.container import ServiceKey
from app.modules.notifications.application.ports import NOTIFICATIONS_REPO

FEATURE_KEYS = ("in_app",)

CAPABILITIES = ("notifications.list", "notifications.preferences")

NOTIFICATIONS_SERVICE = ServiceKey[Any]("notifications.service")

__all__ = ["CAPABILITIES", "FEATURE_KEYS", "NOTIFICATIONS_REPO", "NOTIFICATIONS_SERVICE"]
