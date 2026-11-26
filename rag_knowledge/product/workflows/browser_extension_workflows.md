---
document_id: workflow_browser_extension
document_type: workflow
module: extension
tool: browser_toolbox
category: platform
subcategory: workflows
route: /
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/chrome/background/index.ts
  - src/core/messaging/messageService.ts
  - src/core/backend/protocol.ts
  - src/features/backend/backendClient.ts
  - src/app/router.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Browser Extension — Core Workflows

## Workflow 1: Panel Opening & Deep-Link Routing

1. User clicks the toolbar icon, context menu item, or keyboard shortcut.
2. Background service worker (`src/chrome/background/index.ts`) writes a route intent into `chrome.storage.session` (`PANEL_ROUTE_INTENT_KEY` / `PENDING_ROUTE_KEY`) and calls `chrome.sidePanel.open()` (or `openExtensionPanel()` fallback).
3. `RouterProvider` (`src/app/router.tsx`) reads the pending intent, updates `window.location.hash`, and `AppShell` lazily mounts the matched tool component via `ToolHost`.

## Workflow 2: Opt-In Site Access & Dynamic Content Script Injection

1. User opens a page-aware tool (marked with `PAGE_ACCESS` or `CONTENT_SCRIPT` capability).
2. `ToolHost` displays `SiteAccessBar` when host permission for the active tab origin is not yet granted.
3. User clicks **Grant access** -> Chrome prompts for origin permission (under `optional_host_permissions: ["<all_urls>"]`).
4. Once granted, background `scriptRegistry.ts` (`reconcileContentScripts`) injects or runs the required page script (`src/chrome/content/index.ts` or feature scripts under `public/`), and UI components communicate via typed `ExtensionMessage` calls.

## Workflow 3: Authenticated Backend Requests & Token Security

1. UI calls `sendMessageRequired({ type: 'BACKEND_REQUEST', path, method, json })` or `streamBackendRequest(...)` (`src/features/backend/backendClient.ts`).
2. The background service worker attaches the short-lived **access token** (held exclusively in service-worker memory — never in `chrome.storage.session` or content scripts).
3. If the access token expires (`401`), the service worker decrypts the **refresh token** from `chrome.storage.local` (encrypted with AES-GCM using a non-extractable per-install key), refreshes via `POST /api/v1/auth/refresh`, and retries transparently.
