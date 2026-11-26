---
document_id: api_meta
document_type: api_reference
module: meta
tool: backend
category: backend_api
subcategory: meta
route: /api/v1/meta
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - server/app/modules/meta/plugin.py
  - server/app/modules/meta/adapters/http.py
  - src/generated/backend/openapi.json
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Backend API Reference — Platform metadata (`meta`)

## Module Overview
- **Module ID**: `meta`
- **Description**: Health and capability discovery for clients.
- **API Prefix**: `/api/v1/meta`
- **Requires**: None (core)
- **Optional Dependencies**: None
- **Capabilities**: None
- **Feature Flags**: None
- **Database Tables**: None

## HTTP Endpoints (4)
- **`GET /api/v1/meta/health`**
  - Operation ID: `getHealth` | Access: `public` | Response: `200 application/json` (`Health`)
- **`GET /api/v1/meta/ready`**
  - Operation ID: `getReadiness` | Access: `public` | Response: `200 application/json`
- **`GET /api/v1/meta/version`**
  - Operation ID: `getVersion` | Access: `public` | Response: `200 application/json` (`VersionInfo`)
- **`GET /api/v1/meta/capabilities`**
  - Operation ID: `getCapabilities` | Access: `public` | Response: `200 application/json` (`CapabilityManifest`)
