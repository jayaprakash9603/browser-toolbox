---
document_id: api_admin
document_type: api_reference
module: admin
tool: admin.console
category: backend_api
subcategory: admin
route: /api/v1/admin
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - server/app/modules/admin/plugin.py
  - server/app/modules/admin/adapters/inbound/http.py
  - server/app/modules/admin/application/users.py
  - src/generated/backend/openapi.json
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Backend API Reference — Admin console (`admin`)

## Module Overview
- **Module ID**: `admin`
- **Description**: Users, modules, runtime configuration, feature flags, audit and health.
- **API Prefix**: `/api/v1/admin`
- **Requires**: `users`, `auth`, `audit`, `flags`
- **Optional Dependencies**: None
- **Capabilities**: None
- **Feature Flags**: None
- **Database Tables**: None

## HTTP Endpoints (22)
- **`GET /api/v1/admin/overview`**
  - Operation ID: `adminOverview` | Access: `authenticated` | Response: `200 application/json` (`OverviewOut`)
- **`GET /api/v1/admin/health`**
  - Operation ID: `adminHealth` | Access: `authenticated` | Response: `200 application/json` (`app__modules__admin__adapters__inbound__http__HealthOut`)
- **`GET /api/v1/admin/permissions`**
  - Operation ID: `adminPermissions` | Access: `authenticated` | Response: `200 application/json` (`PermissionOut`)
- **`GET /api/v1/admin/users`**
  - Operation ID: `adminListUsers` | Access: `authenticated` | Response: `200 application/json` (`Page_AdminUserOut_`)
- **`GET /api/v1/admin/users/{user_id}`**
  - Operation ID: `adminGetUser` | Access: `authenticated` | Response: `200 application/json` (`AdminUserOut`)
- **`GET /api/v1/admin/users/{user_id}/avatar`**
  - Operation ID: `adminGetUserAvatar` | Access: `authenticated` | Response: `200` image bytes when the account has an uploaded photo; otherwise 404. List payloads also include `avatar_url` (Google picture when no upload) and `avatar_uploaded`.
- **`PATCH /api/v1/admin/users/{user_id}`**
  - Operation ID: `adminUpdateUser` | Access: `authenticated` | Response: `200 application/json` (`AdminUserOut`)
  - Request Body: `UserPatch` (fields: `roles`, `status`)
- **`DELETE /api/v1/admin/users/{user_id}`**
  - Operation ID: `adminDeleteUser` | Access: `authenticated` | Response: `204 application/json`
- **`POST /api/v1/admin/users/invite`**
  - Operation ID: `adminInviteUser` | Access: `authenticated` | Response: `201 application/json` (`CreatedOut`)
  - Request Body: `InviteIn` (fields: `email`, `roles`)
- **`POST /api/v1/admin/users/{user_id}/revoke-sessions`**
  - Operation ID: `adminRevokeUserSessions` | Access: `authenticated` | Response: `200 application/json` (`CountOut`)
- **`POST /api/v1/admin/users/{user_id}/password-reset`**
  - Operation ID: `adminSendPasswordReset` | Access: `authenticated` | Response: `202 application/json` (`CountOut`)
- **`GET /api/v1/admin/modules`**
  - Operation ID: `adminListModules` | Access: `authenticated` | Response: `200 application/json` (`ModuleOut`)
- **`PATCH /api/v1/admin/modules/{module_id}`**
  - Operation ID: `adminSetModule` | Access: `authenticated` | Response: `200 application/json` (`VersionOut`)
  - Request Body: `ModulePatch` (fields: `enabled`, `reason`)
- **`GET /api/v1/admin/runtime-config`**
  - Operation ID: `adminGetRuntimeConfig` | Access: `authenticated` | Response: `200 application/json` (`RuntimeConfigOut`)
- **`PATCH /api/v1/admin/runtime-config`**
  - Operation ID: `adminPatchRuntimeConfig` | Access: `authenticated` | Response: `200 application/json` (`VersionOut`)
  - Request Body: `ConfigPatch` (fields: `changes`, `reason`)
- **`POST /api/v1/admin/runtime-config/validate`**
  - Operation ID: `adminValidateRuntimeConfig` | Access: `authenticated` | Response: `200 application/json` (`ValidationOut`)
  - Request Body: `ConfigPatch` (fields: `changes`, `reason`)
- **`GET /api/v1/admin/runtime-config/revisions`**
  - Operation ID: `adminListRevisions` | Access: `authenticated` | Response: `200 application/json` (`RevisionOut`)
- **`POST /api/v1/admin/runtime-config/rollback`**
  - Operation ID: `adminRollbackRuntimeConfig` | Access: `authenticated` | Response: `200 application/json` (`VersionOut`)
  - Request Body: `RollbackIn` (fields: `version`, `reason`)
- **`GET /api/v1/admin/flags`**
  - Operation ID: `adminListFlags` | Access: `authenticated` | Response: `200 application/json` (`FlagsOut`)
- **`PUT /api/v1/admin/flags/{key}`**
  - Operation ID: `adminSetFlag` | Access: `authenticated` | Response: `200 application/json` (`FlagOverrideOut`)
  - Request Body: `FlagSet` (fields: `enabled`, `scope`, `user_id`, `note`)
- **`DELETE /api/v1/admin/flags/{key}`**
  - Operation ID: `adminClearFlag` | Access: `authenticated` | Response: `204 application/json`
- **`GET /api/v1/admin/audit`**
  - Operation ID: `adminListAudit` | Access: `authenticated` | Response: `200 application/json` (`Page_AuditOut_`)
