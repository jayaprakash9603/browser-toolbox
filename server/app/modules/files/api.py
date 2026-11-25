from __future__ import annotations

from typing import Any

from app.core.container import ServiceKey
from app.modules.files.application.ports import FILES_REPO

FEATURE_KEYS = ("uploads",)

CAPABILITIES = ("files.presigned", "files.metadata")

FILES_SERVICE = ServiceKey[Any]("files.service")

__all__ = ["CAPABILITIES", "FEATURE_KEYS", "FILES_REPO", "FILES_SERVICE"]
