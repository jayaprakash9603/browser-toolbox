from __future__ import annotations

from typing import Any

from app.core.container import ServiceKey

FEATURE_KEYS = ("jobs_csv", "applications_xlsx")

CAPABILITIES = ("export.jobs_csv", "export.applications_xlsx", "export.import_preview")

EXPORT_SERVICE = ServiceKey[Any]("export.service")

__all__ = ["CAPABILITIES", "EXPORT_SERVICE", "FEATURE_KEYS"]
