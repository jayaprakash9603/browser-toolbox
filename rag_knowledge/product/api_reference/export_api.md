---
document_id: api_export
document_type: api_reference
module: export
tool: backend
category: backend_api
subcategory: export
route: /api/v1/export
implementation_status: partial_stub
source_type: codebase_analysis
source_files:
  - server/app/modules/export/plugin.py
  - server/app/modules/export/adapters/inbound/http.py
  - server/app/modules/export/application/ports.py
  - server/app/modules/export/application/service.py
  - src/generated/backend/openapi.json
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Backend API Reference — Export (`export`)

## Module Overview
- **Module ID**: `export`
- **Description**: CSV and multi-sheet OpenPyXL Excel exports for job applications.
- **API Prefix**: `/api/v1/export`
- **Requires**: `users`, `auth`
- **Optional Dependencies**: `job_assistant`, `email`
- **Capabilities**: `export.jobs_csv`, `export.applications_xlsx`, `export.import_preview`
- **Feature Flags**: `jobs_csv` (Jobs CSV export); `applications_xlsx` (Multi-sheet Excel workbook export)
- **Database Tables**: None

## HTTP Endpoints (4)
- **`POST /api/v1/export/jobs.csv`**
  - Operation ID: `exportJobsCsv` | Access: `authenticated` | Response: `200 text/plain`
- **`POST /api/v1/export/import/preview`**
  - Operation ID: `exportImportPreview` | Access: `authenticated` | Response: `200 application/json` (`ImportPreviewOut`)
  - Request Body: `ImportPreviewIn` (fields: `rows`)
- **`GET /api/v1/export/applications.xlsx`**
  - Operation ID: `exportApplicationsXlsx` | Access: `authenticated` | Response: `200 application/json`
- **`GET /api/v1/export/excel`**
  - Operation ID: `exportApplicationsExcelAlias` | Access: `authenticated` | Response: `200 application/json`
