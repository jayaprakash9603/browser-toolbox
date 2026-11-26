---
document_id: tool_productivity_bookmarks
document_type: tool_documentation
module: productivity
tool: productivity.bookmarks
tool_name: Bookmarks
category: productivity
subcategory: productivity
route: /tools/productivity/bookmarks
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/productivity/registry.ts
  - src/tools/productivity/bookmarks/Tool.tsx
  - src/tools/productivity/bookmarks/BookmarkBreadcrumb.tsx
  - src/tools/productivity/bookmarks/BookmarkCard.tsx
  - src/tools/productivity/bookmarks/BookmarkDialogs.tsx
  - src/tools/productivity/bookmarks/BookmarkFavicon.tsx
  - src/tools/productivity/bookmarks/BookmarkFilters.tsx
  - src/tools/productivity/bookmarks/BookmarkFolderRow.tsx
  - src/tools/productivity/bookmarks/BookmarkGallery.tsx
  - src/tools/productivity/bookmarks/BookmarkMenus.tsx
  - src/tools/productivity/bookmarks/BookmarkMetaLine.tsx
  - src/tools/productivity/bookmarks/BookmarkNav.tsx
  - src/tools/productivity/bookmarks/BookmarkOverlayFields.tsx
  - src/tools/productivity/bookmarks/BookmarkResultRow.tsx
  - src/chrome/background/web/linkChecker.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Bookmarks (`productivity.bookmarks`)

## Tool Identity
- **Tool ID**: `productivity.bookmarks`
- **Tool Name**: Bookmarks
- **Category**: Productivity (`productivity`)
- **Home Workbench (UI label on `#/`)**: **Productivity** (`productivity`)
- **Route**: `#/tools/productivity/bookmarks`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/productivity/bookmarks/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Member tab "Bookmarks" inside workspace `browser.toolkit` (views: Tabs [`productivity.tab-manager`], Sessions [`productivity.workspaces`], Bookmarks [`productivity.bookmarks`], History [`browser.history-manager`], Downloads [`browser.download-manager`], Utilities [`browser.toolkit`], Storage [`storage.inspector`], Accessibility [`accessibility.toolkit`], Page Information [`web.page-info`])
- **Search Keywords & Aliases**: bookmark search, smart bookmark organizer, find bookmark, export bookmarks, bookmark manager search, collections, bookmarks, search, favorites, export, markdown, links, collections, tags, organizer, reading

## What It Does & Functionality
Search and manage bookmarks with folders, collections, tags, notes, reading status and health checks.

- **Supported Formats & Outputs**: JSON, CSV, Excel (XLSX), Markdown, HTML, Clipboard copy
- **Extension Capabilities**: `SIDE_PANEL`, `STORAGE`, `CONTEXT_MENU`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Bookmarks** via scroll Home (`#/`) to the **Productivity** workbench; or the **Bookmarks** tab inside the **Browser Toolkit** workspace (`#/tools/browser/toolkit`); or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Bookmarks`, `bookmark search`, `smart bookmark organizer`, `bookmarks`, `search`); or the direct tool route `#/tools/productivity/bookmarks`; or **All Tools** (`#/tools`) and filter by **Productivity** (prefer this over raw category hash URLs).
3. Copy or export your output using the supported formats: JSON, CSV, Excel (XLSX), Markdown, HTML, Clipboard copy.

## Frontend Implementation
- **Files in Tool Directory (43, ~4908 LOC)**: `src/tools/productivity/bookmarks/BookmarkBreadcrumb.tsx`, `src/tools/productivity/bookmarks/BookmarkCard.tsx`, `src/tools/productivity/bookmarks/BookmarkDialogs.tsx`, `src/tools/productivity/bookmarks/BookmarkFavicon.tsx`, `src/tools/productivity/bookmarks/BookmarkFilters.tsx`, `src/tools/productivity/bookmarks/BookmarkFolderRow.tsx`, `src/tools/productivity/bookmarks/BookmarkGallery.tsx`, `src/tools/productivity/bookmarks/BookmarkMenus.tsx`, `src/tools/productivity/bookmarks/BookmarkMetaLine.tsx`, `src/tools/productivity/bookmarks/BookmarkNav.tsx`, `src/tools/productivity/bookmarks/BookmarkOverlayFields.tsx`, `src/tools/productivity/bookmarks/BookmarkResultRow.tsx`, `src/tools/productivity/bookmarks/BookmarkThumb.tsx`, `src/tools/productivity/bookmarks/BookmarkTile.tsx`, `src/tools/productivity/bookmarks/BulkBar.tsx` (+28 more)
- **UI Patterns Detected**: search/filter, sorting, loading state, empty state, error state
- **Core Dependencies**: `@/core/bookmarks`, `@/core/bookmarks/urls`, `@/core/constants`, `@/core/engines/linkChecker/check`, `@/core/messaging`, `@/core/payloads`, `@/core/permissions/siteAccess`
- **Feature Dependencies**: `@/features/netmon/download`, `@/features/site-access/PermissionNotice`, `@/features/site-access/usePermissionGranted`

## Backend & Extension Messaging
- **Extension Messages Dispatched**: `CHECK_HTTP_URLS`
- **Background / Content Handlers**: `src/chrome/background/web/linkChecker.ts`
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/productivity/bookmarks`.

## Related Tools & Documents
- **Related Tools**: Tab Manager (`productivity.tab-manager`, `#/tools/productivity/tab-manager`), Tab Sessions (`productivity.workspaces`, `#/tools/productivity/workspaces`), History Manager (`browser.history-manager`, `#/tools/browser/history-manager`), Download Manager (`browser.download-manager`, `#/tools/browser/download-manager`), Browser Toolkit (`browser.toolkit`, `#/tools/browser/toolkit`), Storage Inspector (`storage.inspector`, `#/tools/storage/inspector`), Accessibility Quick Check (`accessibility.toolkit`, `#/tools/accessibility/toolkit`), Page Information (`web.page-info`, `#/tools/web/page-info`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
