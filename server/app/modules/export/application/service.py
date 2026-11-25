from __future__ import annotations

import csv
import io
from typing import Any


class ExportService:
    async def jobs_csv(self, user_id: str) -> str:
        _ = user_id
        buffer = io.StringIO()
        writer = csv.writer(buffer)
        writer.writerow(["job_id", "title", "company_name", "status"])
        writer.writerow(["stub-1", "Example role", "Acme Corp", "saved"])
        return buffer.getvalue()

    async def import_preview(self, user_id: str, rows: list[dict[str, Any]]) -> dict[str, Any]:
        _ = user_id
        return {
            "status": "stub",
            "accepted_rows": len(rows),
            "rejected_rows": 0,
            "preview": rows[:5],
        }
