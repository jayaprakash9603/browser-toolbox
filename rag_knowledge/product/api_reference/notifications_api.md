---
document_id: api_notifications
document_type: api_reference
module: notifications
tool: backend
category: backend_api
subcategory: notifications
route: /api/v1/notifications
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - server/app/modules/notifications/plugin.py
  - server/app/modules/notifications/adapters/inbound/http.py
  - server/app/modules/notifications/application/ports.py
  - server/app/modules/notifications/application/preferences.py
  - server/app/modules/notifications/application/service.py
  - src/generated/backend/openapi.json
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Backend API Reference — Notifications (`notifications`)

## Module Overview
- **Module ID**: `notifications`
- **Description**: In-app notifications and delivery preference stubs.
- **API Prefix**: `/api/v1/notifications`
- **Requires**: `users`, `auth`
- **Optional Dependencies**: None
- **Capabilities**: `notifications.list`, `notifications.preferences`
- **Feature Flags**: `in_app` (In-app notification feed)
- **Database Tables**: `ntf_notifications`

## HTTP Endpoints (2)
- **`GET /api/v1/notifications`**
  - Operation ID: `notificationsList` | Access: `authenticated` | Response: `200 application/json` (`NotificationOut`)
- **`GET /api/v1/notifications/preferences`**
  - Operation ID: `notificationsPreferencesStub` | Access: `authenticated` | Response: `200 application/json`
