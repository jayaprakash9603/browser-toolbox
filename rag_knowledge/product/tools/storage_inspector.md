---
document_id: tool_storage_inspector
document_type: tool_documentation
module: storage
tool: storage.inspector
tool_name: Storage Inspector
category: storage
subcategory: storage
route: /tools/storage/inspector
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/storage/registry.ts
  - src/tools/storage/storage-inspector/Tool.tsx
  - src/tools/storage/storage-inspector/Dialogs.tsx
  - src/tools/storage/storage-inspector/EntryRow.tsx
  - src/tools/storage/storage-inspector/hooks.ts
  - src/tools/storage/storage-inspector/i18n.ts
  - src/tools/storage/storage-inspector/loadSnapshot.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Storage Inspector (`storage.inspector`)

## Tool Identity
- **Tool ID**: `storage.inspector`
- **Tool Name**: Storage Inspector
- **Category**: Storage (`storage`)
- **Home Workbench (UI label on `#/`)**: **Productivity** (`productivity`)
- **Route**: `#/tools/storage/inspector`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/storage/storage-inspector/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Member tab "Storage" inside workspace `browser.toolkit` (views: Tabs [`productivity.tab-manager`], Sessions [`productivity.workspaces`], Bookmarks [`productivity.bookmarks`], History [`browser.history-manager`], Downloads [`browser.download-manager`], Utilities [`browser.toolkit`], Storage [`storage.inspector`], Accessibility [`accessibility.toolkit`], Page Information [`web.page-info`])
- **Search Keywords & Aliases**: local storage, session storage, storage inspector, cookies, web storage, storage, localstorage, sessionstorage, cookies, inspect, keys

## What It Does & Functionality
Inspect, search, edit, add, delete, and export `localStorage`, `sessionStorage`, and browser cookies for the active tab.

**Problem Solved**: Provides fast side-panel visibility and safe editing of web storage entries without opening full DevTools.

- **Sub-Views / Tabs (2)**: localStorage (`local`), sessionStorage (`session`)
- **Supported Formats & Outputs**: JSON, Clipboard copy
- **Extension Capabilities**: `SIDE_PANEL`, `CONTENT_SCRIPT`, `PAGE_ACCESS`, `DEVTOOLS`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **Storage Inspector** from the **Browser Toolkit** workspace (`Storage` tab), Command Palette (`Ctrl+K` -> `Storage Inspector` / `localStorage`), or route `#/tools/storage/inspector`.
2. Grant Site Access (and optional `cookies` permission when inspecting cookies) for the active site.
3. Switch between storage scopes, filter keys, edit JSON/string values in dialogs, or copy/export snapshots.

### Deep-Link Command Palette Shortcuts
- **localStorage** -> `#/tools/storage/inspector?tab=local`
- **sessionStorage** -> `#/tools/storage/inspector?tab=session`

## Frontend Implementation
- **Files in Tool Directory (6, ~966 LOC)**: `src/tools/storage/storage-inspector/Dialogs.tsx`, `src/tools/storage/storage-inspector/EntryRow.tsx`, `src/tools/storage/storage-inspector/Tool.tsx`, `src/tools/storage/storage-inspector/hooks.ts`, `src/tools/storage/storage-inspector/i18n.ts`, `src/tools/storage/storage-inspector/loadSnapshot.ts`
- **UI Patterns Detected**: search/filter, empty state, error state
- **Core Dependencies**: `@/core/storage-inspector/model`

## Backend & Extension Messaging
- **Extension Messages Dispatched**: `GET_STORAGE_SNAPSHOT`, `STORAGE_WRITE`
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- **Site Access**: Requires active tab origin permission (`optional_host_permissions: <all_urls>`); cannot operate on `chrome://` or browser extension store pages.

### Known Limitations & Implementation Status
- Cannot inspect restricted internal browser URLs (`chrome://`, `about:`). Cookie inspection requires the optional `cookies` permission.

## Troubleshooting
- **Storage appears empty**: Ensure the active tab is an `http://` or `https://` page with Site Access enabled, then click Refresh.

## Related Tools & Documents
- **Related Tools**: Tab Manager (`productivity.tab-manager`, `#/tools/productivity/tab-manager`), Tab Sessions (`productivity.workspaces`, `#/tools/productivity/workspaces`), Bookmarks (`productivity.bookmarks`, `#/tools/productivity/bookmarks`), History Manager (`browser.history-manager`, `#/tools/browser/history-manager`), Download Manager (`browser.download-manager`, `#/tools/browser/download-manager`), Browser Toolkit (`browser.toolkit`, `#/tools/browser/toolkit`), Accessibility Quick Check (`accessibility.toolkit`, `#/tools/accessibility/toolkit`), Page Information (`web.page-info`, `#/tools/web/page-info`)
- **Related Knowledge Docs**: `product/tools/browser_toolkit.md`, `product/integrations/chrome_extension_apis.md`
