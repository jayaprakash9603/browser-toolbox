---
document_id: api_events
document_type: api_reference
module: events
tool: backend
category: backend_api
subcategory: events
route: /api/v1/events
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - server/app/modules/events/plugin.py
  - server/app/modules/events/adapters/http.py
  - src/generated/backend/openapi.json
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Backend API Reference — Live updates (`events`)

## Module Overview
- **Module ID**: `events`
- **Description**: Server-sent events: capability changes, job progress and notifications.
- **API Prefix**: `/api/v1/events`
- **Requires**: None (core)
- **Optional Dependencies**: None
- **Capabilities**: None
- **Feature Flags**: None
- **Database Tables**: None

## HTTP Endpoints (1)
- **`GET /api/v1/events/stream`**
  - Operation ID: `streamEvents` | Access: `public` | Response: `200 text/event-stream`
