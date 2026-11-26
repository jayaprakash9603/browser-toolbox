from __future__ import annotations

from typing import Any, Protocol


class WorkbookBuilderPort(Protocol):
    def build_applications_workbook(
        self,
        applications: list[dict[str, Any]],
        *,
        analytics: dict[str, Any],
        email_updates: list[dict[str, Any]],
    ) -> bytes: ...
