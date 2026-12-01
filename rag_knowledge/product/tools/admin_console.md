---
document_id: tool_admin_console
document_type: tool_documentation
module: admin
tool: admin.console
tool_name: Admin console
category: productivity
subcategory: productivity
route: /admin
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/tools/admin/console/contribution.ts
  - src/tools/admin/console/Tool.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Admin console (`admin.console`)

## Tool Identity
- **Tool ID**: `admin.console`
- **Tool Name**: Admin console
- **Category**: Productivity (`productivity`)
- **Home Workbench (UI label on `#/`)**: **Productivity** (`productivity`)
- **Route**: `#/admin`
- **Availability**: Requires connected local/self-hosted FastAPI backend (auth: `authenticated`), capability `admin.health`.
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/admin/console/Tool.tsx`
- **Backend Module**: `admin` (`/api/v1/admin`)
- **Search Keywords & Aliases**: admin, users, audit, backend, runtime, flags

## What It Does & Functionality
Administrator control plane inside One Panel for inspecting backend health, managing users, toggling modules and feature flags, editing hot-reloadable runtime settings, and reviewing audit logs.

**Problem Solved**: Gives local and self-hosted operators a graphical dashboard for backend administration without manually editing YAML files or querying the database.

- **Extension Capabilities**: `SIDE_PANEL`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Create the first administrator account on the backend CLI using `uv run --directory server python -m app.cli admin bootstrap` (there are no default admin credentials).
2. Sign in with the administrator account inside One Panel, then open **Admin console** via the Command Palette (`Ctrl+K` -> `Admin console`) or direct route `#/admin`.
3. Open `#/admin` for the overview dashboard. Use the sidebar (desktop), icon rail (tablet), or hamburger (narrow panel) to reach Users, Modules, Feature flags, Runtime config, Health, Audit log, and Permissions. Search, sort, and Load more apply on users and audit. Unlock admin actions (step-up password) before invite, role, module, or runtime changes.

## Frontend Implementation
- **Files in Tool Directory (2, ~29 LOC)**: `src/tools/admin/console/Tool.tsx`, `src/tools/admin/console/contribution.ts`
- **Core Dependencies**: `@/core/features/contribution`, `@/core/registry`
- **Feature Dependencies**: `@/features/admin-console/AdminConsole`

## Backend & Extension Messaging
- **Backend Endpoints (21 in OpenAPI for `admin`)**:
  - `GET /api/v1/admin/overview` (authenticated, op: `adminOverview`)
  - `GET /api/v1/admin/health` (authenticated, op: `adminHealth`)
  - `GET /api/v1/admin/permissions` (authenticated, op: `adminPermissions`)
  - `GET /api/v1/admin/users` (authenticated, op: `adminListUsers`)
  - `GET /api/v1/admin/users/{user_id}` (authenticated, op: `adminGetUser`)
  - `GET /api/v1/admin/users/{user_id}/avatar` (authenticated, op: `adminGetUserAvatar`)
  - `PATCH /api/v1/admin/users/{user_id}` (authenticated, op: `adminUpdateUser`)
  - `DELETE /api/v1/admin/users/{user_id}` (authenticated, op: `adminDeleteUser`)
  - `POST /api/v1/admin/users/invite` (authenticated, op: `adminInviteUser`)
  - `POST /api/v1/admin/users/{user_id}/revoke-sessions` (authenticated, op: `adminRevokeUserSessions`)
  - `POST /api/v1/admin/users/{user_id}/password-reset` (authenticated, op: `adminSendPasswordReset`)
  - `GET /api/v1/admin/modules` (authenticated, op: `adminListModules`)
  - `PATCH /api/v1/admin/modules/{module_id}` (authenticated, op: `adminSetModule`)
  - `GET /api/v1/admin/runtime-config` (authenticated, op: `adminGetRuntimeConfig`)
  - `PATCH /api/v1/admin/runtime-config` (authenticated, op: `adminPatchRuntimeConfig`)
  - `POST /api/v1/admin/runtime-config/validate` (authenticated, op: `adminValidateRuntimeConfig`)
  - `GET /api/v1/admin/runtime-config/revisions` (authenticated, op: `adminListRevisions`)
  - `POST /api/v1/admin/runtime-config/rollback` (authenticated, op: `adminRollbackRuntimeConfig`)
  - `GET /api/v1/admin/flags` (authenticated, op: `adminListFlags`)
  - `PUT /api/v1/admin/flags/{key}` (authenticated, op: `adminSetFlag`)
  - `DELETE /api/v1/admin/flags/{key}` (authenticated, op: `adminClearFlag`)
  - See full reference in `product/api_reference/admin_api.md`.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations

### Known Limitations & Implementation Status
- Only visible when signed in as an account possessing the `admin.health` capability (bootstrap admin).
- Settings marked `reload: restart_required` reject hot edits and require restarting the FastAPI server.

## Troubleshooting
- **Admin console hidden or 403 Forbidden**: Run `python -m app.cli admin bootstrap` to promote or create an admin user, then sign out and sign back in to refresh capabilities.

## Related Tools & Documents
- **Related Tools**: Bookmarks (`productivity.bookmarks`, `#/tools/productivity/bookmarks`), Form Autofill (`productivity.form-autofill`, `#/tools/productivity/form-autofill`), Notes (`productivity.notes`, `#/tools/productivity/notes`), Reading List (`productivity.reading-list`, `#/tools/productivity/reading-list`), Snippets (`productivity.snippets`, `#/tools/productivity/snippets`), Tab Manager (`productivity.tab-manager`, `#/tools/productivity/tab-manager`), To Do (`productivity.tasks`, `#/tools/productivity/tasks`), Timer (`productivity.timer`, `#/tools/productivity/timer`)
- **Related Knowledge Docs**: `product/api_reference/admin_api.md`, `product/configuration/settings_and_flags.md`, `product/security/security_and_privacy.md`
