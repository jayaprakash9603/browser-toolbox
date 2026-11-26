from __future__ import annotations

import io

from openpyxl import load_workbook

from app.modules.export.domain.sanitize import neutralize_cell, safe_http_url
from tests.support import client, signed_in


def test_formula_neutralization_and_url_safety() -> None:
    assert neutralize_cell("=CMD|' /C calc'!A0") == "'=CMD|' /C calc'!A0"
    assert neutralize_cell("+1+1") == "'+1+1"
    assert neutralize_cell("-2+3") == "'-2+3"
    assert neutralize_cell("@SUM(A1:A5)") == "'@SUM(A1:A5)"
    assert neutralize_cell("Normal text") == "Normal text"

    assert safe_http_url("https://jobs.lever.co/acme/123") == "https://jobs.lever.co/acme/123"
    assert safe_http_url("javascript:alert(1)") is None
    assert safe_http_url('=HYPERLINK("http://evil")') is None


def test_five_sheet_excel_workbook_and_real_csv_export() -> None:
    with client({"job_assistant": {"enabled": True}, "export": {"enabled": True}}) as api:
        headers = signed_in(api)

        # Seed applications across pipeline stages, including formula-injection attempt in notes
        apps_to_create = [
            {
                "company_name": "Anthropic",
                "title": "Research Engineer",
                "status": "interview_scheduled",
                "portal_name": "Greenhouse",
                "job_url": "https://boards.greenhouse.io/anthropic/jobs/101",
                "notes": '=HYPERLINK("http://evil.test","click")',
            },
            {
                "company_name": "Vercel",
                "title": "Staff DX Engineer",
                "status": "offer",
                "portal_name": "Ashby",
                "job_url": "https://jobs.ashbyhq.com/vercel/202",
                "notes": "Great team",
            },
            {
                "company_name": "LegacyCo",
                "title": "Systems Engineer",
                "status": "rejected",
                "portal_name": "Workday",
                "job_url": "https://legacy.wd1.myworkdayjobs.com/jobs/303",
                "notes": "Auto-rejected after 2 weeks",
            },
        ]
        for payload in apps_to_create:
            r = api.post("/api/v1/ja/applications", json=payload, headers=headers)
            assert r.status_code == 201, r.text

        # Real CSV export contains seeded applications
        csv_resp = api.post("/api/v1/export/jobs.csv", headers=headers)
        assert csv_resp.status_code == 200
        assert "Anthropic" in csv_resp.text
        assert "Vercel" in csv_resp.text

        # Multi-sheet Excel workbook export
        xlsx_resp = api.get("/api/v1/export/applications.xlsx", headers=headers)
        assert xlsx_resp.status_code == 200
        assert (
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            in xlsx_resp.headers["content-type"]
        )
        assert 'attachment; filename="job-applications-' in xlsx_resp.headers["content-disposition"]

        wb = load_workbook(io.BytesIO(xlsx_resp.content))
        assert wb.sheetnames == [
            "All Applications",
            "Interview Pipeline",
            "Rejected Applications",
            "Offers",
            "Application Analytics",
        ]

        ws_all = wb["All Applications"]
        assert ws_all.freeze_panes == "A2"
        assert ws_all.auto_filter.ref is not None
        headers_row = [ws_all.cell(row=1, column=c).value for c in range(1, 23)]
        assert len(headers_row) == 22
        assert headers_row[0] == "Application ID"
        assert headers_row[1] == "Company"
        assert headers_row[21] == "Notes"
        # 1 header + 3 applications
        assert ws_all.max_row == 4

        # Verify clickable hyperlink and neutralized formula cell
        companies = [ws_all.cell(row=r, column=2).value for r in range(2, 5)]
        assert set(companies) == {"Anthropic", "Vercel", "LegacyCo"}
        anthropic_row = companies.index("Anthropic") + 2
        assert ws_all.cell(row=anthropic_row, column=9).hyperlink is not None
        assert str(ws_all.cell(row=anthropic_row, column=22).value).startswith("'=")

        # Verify stage-filtered sheets
        assert wb["Interview Pipeline"].max_row == 3  # Anthropic + Vercel (offer)
        assert wb["Rejected Applications"].max_row == 2  # LegacyCo
        assert wb["Offers"].max_row == 2  # Vercel

        # Alias route /api/v1/export/excel also works
        alias_resp = api.get("/api/v1/export/excel", headers=headers)
        assert alias_resp.status_code == 200
        assert alias_resp.content[:2] == b"PK"
