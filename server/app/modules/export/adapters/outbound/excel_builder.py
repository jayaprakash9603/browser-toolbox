"""OpenPyXL 5-sheet styled Job Application Tracker workbook generator."""

from __future__ import annotations

import io
from collections import Counter
from datetime import datetime
from typing import Any

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.worksheet import Worksheet

from app.modules.export.domain.sanitize import neutralize_cell, safe_http_url

_HEADER_FILL = PatternFill(start_color="1E293B", end_color="1E293B", fill_type="solid")
_HEADER_FONT = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
_TITLE_FONT = Font(name="Calibri", size=13, bold=True, color="0F172A")
_SECTION_FILL = PatternFill(start_color="E2E8F0", end_color="E2E8F0", fill_type="solid")
_SECTION_FONT = Font(name="Calibri", size=11, bold=True, color="0F172A")
_ZEBRA_FILL = PatternFill(start_color="F8FAFC", end_color="F8FAFC", fill_type="solid")
_LINK_FONT = Font(name="Calibri", size=10, color="2563EB", underline="single")
_BODY_FONT = Font(name="Calibri", size=10, color="0F172A")
_THIN_BORDER = Border(
    left=Side(style="thin", color="E2E8F0"),
    right=Side(style="thin", color="E2E8F0"),
    top=Side(style="thin", color="E2E8F0"),
    bottom=Side(style="thin", color="E2E8F0"),
)

_STATUS_FILLS: dict[str, tuple[str, str]] = {
    "saved": ("F1F5F9", "334155"),
    "applied": ("DBEAFE", "1E40AF"),
    "confirmed": ("D1FAE5", "065F46"),
    "assessment": ("FEF3C7", "92400E"),
    "screening": ("E0E7FF", "3730A3"),
    "interview_scheduled": ("E0E7FF", "3730A3"),
    "interviewing": ("EDE9FE", "5B21B6"),
    "offer": ("DCFCE7", "166534"),
    "accepted": ("BBF7D0", "14532D"),
    "rejected": ("FFE4E6", "9F1239"),
    "withdrawn": ("F3F4F6", "4B5563"),
    "ghosted": ("F3F4F6", "6B7280"),
}


def _as_dict(value: Any) -> dict[str, Any]:
    return value if isinstance(value, dict) else {}


ALL_APPLICATIONS_HEADERS: tuple[str, ...] = (
    "Application ID",
    "Company",
    "Job Title",
    "Portal",
    "Application Status",
    "Applied Date",
    "Confirmation Received",
    "Confirmation Method",
    "Job URL",
    "Application URL",
    "Location",
    "Work Mode",
    "Salary Range",
    "Experience Level",
    "Required Skills",
    "Preferred Skills",
    "AI Summary",
    "Latest Email Status",
    "Latest Email Date",
    "Interview Date",
    "Detection Confidence",
    "Notes",
)


def _fmt_date(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, datetime):
        return value.strftime("%Y-%m-%d %H:%M")
    text = str(value).strip()
    if len(text) >= 16 and "T" in text:
        return text[:16].replace("T", " ")
    return neutralize_cell(text)


def _fmt_skills(value: Any) -> str:
    if not value:
        return ""
    if isinstance(value, list):
        return neutralize_cell(", ".join(str(x).strip() for x in value if str(x).strip())[:500])
    return neutralize_cell(value)


def _fmt_salary(app: dict[str, Any]) -> str:
    if app.get("salary_range"):
        return neutralize_cell(app["salary_range"])
    job = _as_dict(app.get("job"))
    if job.get("salary_range_text"):
        return neutralize_cell(job["salary_range_text"])
    s_min = app.get("salary_min") or job.get("salary_min")
    s_max = app.get("salary_max") or job.get("salary_max")
    cur = app.get("salary_currency") or job.get("salary_currency") or ""
    if s_min and s_max:
        return neutralize_cell(f"{cur} {s_min:,} - {s_max:,}".strip())
    if s_min:
        return neutralize_cell(f"{cur} {s_min:,}+".strip())
    if s_max:
        return neutralize_cell(f"Up to {cur} {s_max:,}".strip())
    return ""


def _fmt_confidence(value: Any) -> str:
    if value is None:
        return ""
    try:
        num = float(value)
    except (ValueError, TypeError):
        return ""
    pct = num * 100.0 if num <= 1.0 else num
    return f"{round(max(0.0, min(100.0, pct)))}%"


def _confirmation_info(app: dict[str, Any]) -> tuple[str, str]:
    email_status = str(app.get("email_confirmation_status") or "none").lower()
    conf_at = app.get("confirmation_received_at")
    if email_status == "confirmed":
        return (f"Yes ({_fmt_date(conf_at)})" if conf_at else "Yes", "Email Confirmed")
    if conf_at or str(app.get("status") or "") == "confirmed":
        return (f"Yes ({_fmt_date(conf_at)})" if conf_at else "Yes", "Browser Confirmed")
    if str(app.get("status") or "") in ("applied", "assessment", "interview_scheduled"):
        return ("Pending", "Awaiting Confirmation")
    return ("No", "Manual / Saved")


def _style_table_sheet(
    ws: Worksheet,
    headers: tuple[str, ...],
    *,
    status_col_idx: int | None = None,
    wrap_cols: set[int] | None = None,
    url_cols: set[int] | None = None,
) -> None:
    ws.freeze_panes = "A2"
    last_col = get_column_letter(len(headers))
    last_row = max(ws.max_row, 1)
    ws.auto_filter.ref = f"A1:{last_col}{last_row}"
    ws.row_dimensions[1].height = 24

    for col_idx in range(1, len(headers) + 1):
        cell = ws.cell(row=1, column=col_idx)
        cell.fill = _HEADER_FILL
        cell.font = _HEADER_FONT
        cell.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True)
        cell.border = _THIN_BORDER

    wrap_set = wrap_cols or set()
    url_set = url_cols or set()

    for row_idx in range(2, ws.max_row + 1):
        is_zebra = row_idx % 2 == 1
        for col_idx in range(1, len(headers) + 1):
            cell = ws.cell(row=row_idx, column=col_idx)
            cell.border = _THIN_BORDER
            cell.alignment = Alignment(
                horizontal="left",
                vertical="top",
                wrap_text=col_idx in wrap_set,
            )
            if col_idx in url_set and cell.value:
                url = safe_http_url(cell.value)
                if url:
                    cell.hyperlink = url
                    cell.font = _LINK_FONT
                else:
                    cell.font = _BODY_FONT
            else:
                cell.font = _BODY_FONT

            if status_col_idx and col_idx == status_col_idx:
                raw_status = str(cell.value or "").lower().replace(" ", "_")
                bg, fg = _STATUS_FILLS.get(raw_status, ("F1F5F9", "334155"))
                cell.fill = PatternFill(start_color=bg, end_color=bg, fill_type="solid")
                cell.font = Font(name="Calibri", size=10, bold=True, color=fg)
                cell.alignment = Alignment(horizontal="center", vertical="top")
            elif is_zebra:
                cell.fill = _ZEBRA_FILL

    # Auto-fit column widths with reasonable caps
    for col_idx in range(1, len(headers) + 1):
        col_letter = get_column_letter(col_idx)
        max_len = len(str(headers[col_idx - 1]))
        for row_idx in range(2, ws.max_row + 1):
            val = str(ws.cell(row=row_idx, column=col_idx).value or "")
            first_line = val.splitlines()[0] if val else ""
            max_len = max(max_len, len(first_line))
        cap = 46 if col_idx in wrap_set else (34 if col_idx in url_set else 28)
        ws.column_dimensions[col_letter].width = max(12, min(cap, max_len + 4))


class OpenPyXlWorkbookBuilder:
    def build_applications_workbook(
        self,
        applications: list[dict[str, Any]],
        *,
        analytics: dict[str, Any],
        email_updates: list[dict[str, Any]],
    ) -> bytes:
        wb = Workbook()
        # Index latest email per application for interview date / email status enrichment
        latest_email_by_app: dict[str, dict[str, Any]] = {}
        for msg in email_updates:
            app_id = msg.get("matched_application_id")
            if app_id and str(app_id) not in latest_email_by_app:
                latest_email_by_app[str(app_id)] = msg

        # Sheet 1: All Applications (22 columns)
        ws_all = wb.active
        if ws_all is None:
            ws_all = wb.create_sheet(title="All Applications")
        else:
            ws_all.title = "All Applications"
        ws_all.append(list(ALL_APPLICATIONS_HEADERS))

        for app in applications:
            app_pk = str(app.get("id") or "")
            email_row = latest_email_by_app.get(app_pk, {})
            email_payload = _as_dict(email_row.get("extracted_payload"))
            conf_received, conf_method = _confirmation_info(app)
            display_id = (
                app.get("external_application_id")
                or app.get("confirmation_reference")
                or app.get("requisition_id")
                or app_pk[:12]
            )
            interview_dt = (
                email_payload.get("interview_datetime") or app.get("next_interview_at") or ""
            )
            ws_all.append(
                [
                    neutralize_cell(display_id),
                    neutralize_cell(app.get("company_name") or ""),
                    neutralize_cell(app.get("title") or app.get("job_title") or ""),
                    neutralize_cell(app.get("portal_name") or app.get("applied_via") or ""),
                    neutralize_cell(str(app.get("status") or "saved").replace("_", " ").title()),
                    _fmt_date(app.get("applied_at") or app.get("created_at")),
                    neutralize_cell(conf_received),
                    neutralize_cell(conf_method),
                    safe_http_url(app.get("job_url")) or neutralize_cell(app.get("job_url") or ""),
                    safe_http_url(app.get("application_url"))
                    or neutralize_cell(app.get("application_url") or ""),
                    neutralize_cell(app.get("location") or app.get("job_location") or ""),
                    neutralize_cell(app.get("work_mode") or ""),
                    _fmt_salary(app),
                    neutralize_cell(app.get("seniority") or app.get("experience_required") or ""),
                    _fmt_skills(app.get("required_skills") or app.get("skills")),
                    _fmt_skills(app.get("preferred_skills")),
                    neutralize_cell(app.get("job_summary") or ""),
                    neutralize_cell(
                        app.get("latest_email_summary")
                        or email_row.get("email_type")
                        or app.get("email_confirmation_status")
                        or ""
                    ),
                    _fmt_date(app.get("latest_email_at") or email_row.get("received_at")),
                    neutralize_cell(interview_dt),
                    _fmt_confidence(app.get("detection_confidence")),
                    neutralize_cell(app.get("notes") or ""),
                ]
            )

        _style_table_sheet(
            ws_all,
            ALL_APPLICATIONS_HEADERS,
            status_col_idx=5,
            wrap_cols={15, 16, 17, 18, 22},
            url_cols={9, 10},
        )

        # Sheet 2: Interview Pipeline
        ws_int = wb.create_sheet(title="Interview Pipeline")
        int_headers = (
            "Company",
            "Job Title",
            "Stage",
            "Portal",
            "Applied Date",
            "Interview / Assessment Date",
            "Meeting / Assessment Link",
            "Required Skills",
            "Latest Email Summary",
            "Notes",
        )
        ws_int.append(list(int_headers))
        interview_stages = {
            "assessment",
            "screening",
            "interview_scheduled",
            "interviewing",
            "offer",
        }
        for app in applications:
            if str(app.get("status") or "") not in interview_stages:
                continue
            email_row = latest_email_by_app.get(str(app.get("id") or ""), {})
            email_payload = _as_dict(email_row.get("extracted_payload"))
            link = (
                email_payload.get("meeting_link")
                or email_payload.get("assessment_link")
                or app.get("job_url")
                or ""
            )
            ws_int.append(
                [
                    neutralize_cell(app.get("company_name") or ""),
                    neutralize_cell(app.get("title") or app.get("job_title") or ""),
                    neutralize_cell(str(app.get("status") or "").replace("_", " ").title()),
                    neutralize_cell(app.get("portal_name") or ""),
                    _fmt_date(app.get("applied_at") or app.get("created_at")),
                    neutralize_cell(email_payload.get("interview_datetime") or ""),
                    safe_http_url(link) or neutralize_cell(link),
                    _fmt_skills(app.get("required_skills") or app.get("skills")),
                    neutralize_cell(app.get("latest_email_summary") or ""),
                    neutralize_cell(app.get("notes") or ""),
                ]
            )
        _style_table_sheet(
            ws_int, int_headers, status_col_idx=3, wrap_cols={8, 9, 10}, url_cols={7}
        )

        # Sheet 3: Rejected Applications
        ws_rej = wb.create_sheet(title="Rejected Applications")
        rej_headers = (
            "Company",
            "Job Title",
            "Portal",
            "Applied Date",
            "Decision Date",
            "Location",
            "Latest Email Summary",
            "Notes",
        )
        ws_rej.append(list(rej_headers))
        for app in applications:
            if str(app.get("status") or "") != "rejected":
                continue
            ws_rej.append(
                [
                    neutralize_cell(app.get("company_name") or ""),
                    neutralize_cell(app.get("title") or app.get("job_title") or ""),
                    neutralize_cell(app.get("portal_name") or ""),
                    _fmt_date(app.get("applied_at") or app.get("created_at")),
                    _fmt_date(app.get("latest_email_at") or app.get("updated_at")),
                    neutralize_cell(app.get("location") or app.get("job_location") or ""),
                    neutralize_cell(app.get("latest_email_summary") or ""),
                    neutralize_cell(app.get("notes") or ""),
                ]
            )
        _style_table_sheet(ws_rej, rej_headers, wrap_cols={7, 8})

        # Sheet 4: Offers
        ws_off = wb.create_sheet(title="Offers")
        off_headers = (
            "Company",
            "Job Title",
            "Status",
            "Salary Range",
            "Location",
            "Work Mode",
            "Applied Date",
            "Job URL",
            "AI Summary",
            "Notes",
        )
        ws_off.append(list(off_headers))
        for app in applications:
            if str(app.get("status") or "") not in ("offer", "accepted"):
                continue
            ws_off.append(
                [
                    neutralize_cell(app.get("company_name") or ""),
                    neutralize_cell(app.get("title") or app.get("job_title") or ""),
                    neutralize_cell(str(app.get("status") or "").title()),
                    _fmt_salary(app),
                    neutralize_cell(app.get("location") or app.get("job_location") or ""),
                    neutralize_cell(app.get("work_mode") or ""),
                    _fmt_date(app.get("applied_at") or app.get("created_at")),
                    safe_http_url(app.get("job_url")) or neutralize_cell(app.get("job_url") or ""),
                    neutralize_cell(app.get("job_summary") or ""),
                    neutralize_cell(app.get("notes") or ""),
                ]
            )
        _style_table_sheet(ws_off, off_headers, status_col_idx=3, wrap_cols={9, 10}, url_cols={8})

        # Sheet 5: Application Analytics
        ws_ana = wb.create_sheet(title="Application Analytics")
        ws_ana["A1"] = "Browser Tool Box — Job Application Analytics"
        ws_ana["A1"].font = _TITLE_FONT
        ws_ana.merge_cells("A1:C1")

        kpis_map = _as_dict(analytics.get("kpis"))
        by_status: dict[str, Any] = _as_dict(analytics.get("by_status"))
        if not by_status:
            by_status = Counter(str(a.get("status") or "saved") for a in applications)
        total = int(kpis_map.get("applications_total") or len(applications))
        confirmed = int(
            kpis_map.get("confirmed_applications")
            or sum(
                1
                for a in applications
                if a.get("status") == "confirmed"
                or a.get("email_confirmation_status") == "confirmed"
            )
        )
        interviews = int(
            kpis_map.get("interviews_scheduled")
            or sum(
                int(by_status.get(k, 0))
                for k in ("assessment", "screening", "interview_scheduled", "interviewing")
            )
        )
        offers = int(
            kpis_map.get("offers")
            or int(by_status.get("offer", 0)) + int(by_status.get("accepted", 0))
        )
        rejections = int(kpis_map.get("rejections") or int(by_status.get("rejected", 0)))
        applied_month = int(kpis_map.get("applications_this_month") or 0)
        responded = interviews + offers + rejections
        response_rate = f"{round((responded / total) * 100, 1)}%" if total else "0%"
        interview_rate = f"{round((interviews / total) * 100, 1)}%" if total else "0%"
        offer_rate = f"{round((offers / total) * 100, 1)}%" if total else "0%"

        kpis = [
            ("Total Applications", total),
            ("Applied This Month", applied_month),
            ("Confirmed Applications", confirmed),
            ("Active Interviews & Assessments", interviews),
            ("Offers Received", offers),
            ("Rejections", rejections),
            ("Response Rate", response_rate),
            ("Interview Conversion Rate", interview_rate),
            ("Offer Rate", offer_rate),
        ]

        row_cursor = 3
        ws_ana.cell(row=row_cursor, column=1, value="Key Metric").fill = _HEADER_FILL
        ws_ana.cell(row=row_cursor, column=1).font = _HEADER_FONT
        ws_ana.cell(row=row_cursor, column=2, value="Value").fill = _HEADER_FILL
        ws_ana.cell(row=row_cursor, column=2).font = _HEADER_FONT
        row_cursor += 1
        for label, val in kpis:
            ws_ana.cell(row=row_cursor, column=1, value=label).font = _BODY_FONT
            ws_ana.cell(row=row_cursor, column=2, value=val).font = _BODY_FONT
            ws_ana.cell(row=row_cursor, column=1).border = _THIN_BORDER
            ws_ana.cell(row=row_cursor, column=2).border = _THIN_BORDER
            row_cursor += 1

        # Status breakdown
        row_cursor += 1
        ws_ana.cell(row=row_cursor, column=1, value="Stage Breakdown").fill = _SECTION_FILL
        ws_ana.cell(row=row_cursor, column=1).font = _SECTION_FONT
        ws_ana.cell(row=row_cursor, column=2, value="Count").fill = _SECTION_FILL
        ws_ana.cell(row=row_cursor, column=2).font = _SECTION_FONT
        row_cursor += 1
        for stage, count in sorted(dict(by_status).items(), key=lambda kv: (-int(kv[1]), kv[0])):
            ws_ana.cell(
                row=row_cursor, column=1, value=str(stage).replace("_", " ").title()
            ).font = _BODY_FONT
            ws_ana.cell(row=row_cursor, column=2, value=int(count)).font = _BODY_FONT
            row_cursor += 1

        # Portal breakdown
        portal_counts: Counter[str] = Counter(
            str(a.get("portal_name") or a.get("applied_via") or "Direct / Unknown")
            for a in applications
        )
        row_cursor += 1
        ws_ana.cell(row=row_cursor, column=1, value="Portal Breakdown").fill = _SECTION_FILL
        ws_ana.cell(row=row_cursor, column=1).font = _SECTION_FONT
        ws_ana.cell(row=row_cursor, column=2, value="Applications").fill = _SECTION_FILL
        ws_ana.cell(row=row_cursor, column=2).font = _SECTION_FONT
        row_cursor += 1
        for portal, count in portal_counts.most_common(15):
            ws_ana.cell(row=row_cursor, column=1, value=neutralize_cell(portal)).font = _BODY_FONT
            ws_ana.cell(row=row_cursor, column=2, value=int(count)).font = _BODY_FONT
            row_cursor += 1

        ws_ana.column_dimensions["A"].width = 34
        ws_ana.column_dimensions["B"].width = 18
        ws_ana.column_dimensions["C"].width = 18

        buf = io.BytesIO()
        wb.save(buf)
        return buf.getvalue()
