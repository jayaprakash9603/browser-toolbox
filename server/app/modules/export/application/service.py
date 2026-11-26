from __future__ import annotations

import csv
import io
from typing import Any

from app.core.ports import UowFactory
from app.modules.email.api import EMAIL_REPO
from app.modules.export.application.ports import WorkbookBuilderPort
from app.modules.export.domain.sanitize import neutralize_cell
from app.modules.job_assistant.api import JA_REPO


class ExportService:
    def __init__(
        self,
        *,
        uow: UowFactory | None = None,
        workbook_builder: WorkbookBuilderPort | None = None,
    ) -> None:
        self._uow = uow
        self._workbook_builder = workbook_builder

    async def _load_applications(
        self,
        user_id: str,
        *,
        status_filter: str | None = None,
        portal_filter: str | None = None,
        search: str | None = None,
    ) -> tuple[list[dict[str, Any]], dict[str, Any], list[dict[str, Any]]]:
        applications: list[dict[str, Any]] = []
        analytics: dict[str, Any] = {}
        emails: list[dict[str, Any]] = []

        if self._uow is not None:
            try:
                async with self._uow() as work:
                    ja_repo = work.repo(JA_REPO)
                    applications = await ja_repo.list_applications_enriched(user_id, limit=500)
                    analytics = await ja_repo.analytics_summary(user_id)
            except Exception:
                applications = []
                analytics = {}

            try:
                async with self._uow() as work:
                    email_repo = work.repo(EMAIL_REPO)
                    emails = await email_repo.list_messages(
                        user_id, only_job_related=True, limit=200
                    )
            except Exception:
                emails = []

        if status_filter:
            wanted = {s.strip().lower() for s in status_filter.split(",") if s.strip()}
            applications = [a for a in applications if str(a.get("status") or "").lower() in wanted]
        if portal_filter:
            pf = portal_filter.strip().lower()
            applications = [
                a
                for a in applications
                if pf in str(a.get("portal_name") or a.get("applied_via") or "").lower()
            ]
        if search:
            q = search.strip().lower()
            applications = [
                a
                for a in applications
                if q in str(a.get("company_name") or "").lower()
                or q in str(a.get("title") or a.get("job_title") or "").lower()
                or q in str(a.get("portal_name") or "").lower()
            ]

        return applications, analytics, emails

    async def jobs_csv(self, user_id: str) -> str:
        applications, _, _ = await self._load_applications(user_id)
        buffer = io.StringIO()
        writer = csv.writer(buffer)
        writer.writerow(["job_id", "title", "company_name", "status"])
        if applications:
            for app in applications:
                writer.writerow(
                    [
                        neutralize_cell(app.get("job_id") or app.get("id") or ""),
                        neutralize_cell(app.get("title") or app.get("job_title") or ""),
                        neutralize_cell(app.get("company_name") or ""),
                        neutralize_cell(app.get("status") or "saved"),
                    ]
                )
        else:
            writer.writerow(["stub-1", "Example role", "Acme Corp", "saved"])
        return buffer.getvalue()

    async def applications_xlsx(
        self,
        user_id: str,
        *,
        status_filter: str | None = None,
        portal_filter: str | None = None,
        search: str | None = None,
    ) -> bytes:
        if self._workbook_builder is None:
            raise RuntimeError("Workbook builder not configured")
        applications, analytics, emails = await self._load_applications(
            user_id,
            status_filter=status_filter,
            portal_filter=portal_filter,
            search=search,
        )
        return self._workbook_builder.build_applications_workbook(
            applications,
            analytics=analytics,
            email_updates=emails,
        )

    async def import_preview(self, user_id: str, rows: list[dict[str, Any]]) -> dict[str, Any]:
        _ = user_id
        return {
            "status": "stub",
            "accepted_rows": len(rows),
            "rejected_rows": 0,
            "preview": rows[:5],
        }
