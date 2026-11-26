---
document_id: api_users
document_type: api_reference
module: users
tool: backend
category: backend_api
subcategory: users
route: /api/v1/users
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - server/app/modules/users/plugin.py
  - server/app/modules/users/adapters/inbound/http.py
  - server/app/modules/users/application/ports.py
  - server/app/modules/users/application/service.py
  - src/generated/backend/openapi.json
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Backend API Reference — Users (`users`)

## Module Overview
- **Module ID**: `users`
- **Description**: Accounts, roles and per-user settings.
- **API Prefix**: `/api/v1/users`
- **Requires**: None (core)
- **Optional Dependencies**: None
- **Capabilities**: None
- **Feature Flags**: None
- **Database Tables**: `users`, `user_roles`, `user_settings`

## HTTP Endpoints (3)
- **`GET /api/v1/users/me`**
  - Operation ID: `usersGetMe` | Access: `password_change` | Response: `200 application/json` (`MeOut`)
- **`PATCH /api/v1/users/me`**
  - Operation ID: `usersUpdateMe` | Access: `authenticated` | Response: `200 application/json` (`MeOut`)
  - Request Body: `MeUpdate` (fields: `display_name`)
- **`GET /api/v1/users/me/schema`**
  - Operation ID: `settingsGetSchema` | Access: `authenticated` | Response: `200 application/json`
