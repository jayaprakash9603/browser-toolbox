---
document_id: api_files
document_type: api_reference
module: files
tool: backend
category: backend_api
subcategory: files
route: /api/v1/files
implementation_status: partial_stub
source_type: codebase_analysis
source_files:
  - server/app/modules/files/plugin.py
  - server/app/modules/files/adapters/inbound/http.py
  - server/app/modules/files/application/ports.py
  - server/app/modules/files/application/service.py
  - src/generated/backend/openapi.json
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Backend API Reference — Files (`files`)

## Module Overview
- **Module ID**: `files`
- **Description**: Upload metadata and presigned URL stubs.
- **API Prefix**: `/api/v1/files`
- **Requires**: `users`, `auth`
- **Optional Dependencies**: None
- **Capabilities**: `files.presigned`, `files.metadata`
- **Feature Flags**: `uploads` (Presigned upload stubs)
- **Database Tables**: `fi_uploads`

## HTTP Endpoints (2)
- **`POST /api/v1/files/presigned`**
  - Operation ID: `filesPresigned` | Access: `authenticated` | Response: `200 application/json` (`PresignOut`)
  - Request Body: `PresignIn` (fields: `filename`, `content_type`, `size_bytes`)
- **`GET /api/v1/files/{upload_id}`**
  - Operation ID: `filesGetUpload` | Access: `authenticated` | Response: `200 application/json` (`UploadOut`)
