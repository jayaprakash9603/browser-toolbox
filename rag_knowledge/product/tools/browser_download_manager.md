---
document_id: tool_browser_download_manager
document_type: tool_documentation
module: browser
tool: browser.download-manager
tool_name: Download Manager
category: browser
subcategory: browser
route: /tools/browser/download-manager
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/browser/registry.ts
  - src/tools/browser/download-manager/Tool.tsx
  - src/tools/browser/download-manager/DownloadRow.tsx
  - src/tools/browser/download-manager/ResourcePicker.tsx
  - src/tools/browser/download-manager/i18n.ts
  - src/tools/browser/download-manager/layout.ts
  - src/tools/browser/download-manager/routes.ts
  - src/tools/browser/download-manager/service.ts
  - src/chrome/background/download-manager/index.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Download Manager (`browser.download-manager`)

## Tool Identity
- **Tool ID**: `browser.download-manager`
- **Tool Name**: Download Manager
- **Category**: Browser (`browser`)
- **Home Workbench (UI label on `#/`)**: **Browser Workspace** (`browser`)
- **Route**: `#/tools/browser/download-manager`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/browser/download-manager/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Member tab "Downloads" inside workspace `browser.toolkit` (views: Tabs [`productivity.tab-manager`], Sessions [`productivity.workspaces`], Bookmarks [`productivity.bookmarks`], History [`browser.history-manager`], Downloads [`browser.download-manager`], Utilities [`browser.toolkit`], Storage [`storage.inspector`], Accessibility [`accessibility.toolkit`], Page Information [`web.page-info`])
- **Search Keywords & Aliases**: download manager, bulk downloader, download queue, download, downloads, manager, queue, bulk, images, history, sniffer

## What It Does & Functionality
Manage Chrome downloads, queues, bulk and image saves, link sniffing, and history — powered by the native Downloads API.

- **Sub-Views / Tabs (2)**: Queue (`queue`), Link sniffer (`sniffer`)
- **Supported Formats & Outputs**: CSV
- **Extension Capabilities**: `SIDE_PANEL`, `CONTENT_SCRIPT`, `PAGE_ACCESS`, `CONTEXT_MENU`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Download Manager** via scroll Home (`#/`) to the **Browser Workspace** workbench; or the **Downloads** tab inside the **Browser Toolkit** workspace (`#/tools/browser/toolkit`); or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Download Manager`, `download manager`, `bulk downloader`, `download`, `downloads`); or the direct tool route `#/tools/browser/download-manager`; or **All Tools** (`#/tools`) and filter by **Browser** (prefer this over raw category hash URLs).
3. Make sure your active browser tab is a normal `http://` or `https://` web page. If the **Site Access Bar** appears at the top of the tool, click **Grant access** so the extension can read or interact with the active page.
4. Choose a mode or sub-view using the tool tabs: **Queue** (`?tab=queue`), **Link sniffer** (`?tab=sniffer`).
5. Copy or export your output using the supported formats: CSV.

### Deep-Link Command Palette Shortcuts
- **Queue** -> `#/tools/browser/download-manager?tab=queue`
- **Link sniffer** -> `#/tools/browser/download-manager?tab=sniffer`

## Frontend Implementation
- **Files in Tool Directory (7, ~983 LOC)**: `src/tools/browser/download-manager/DownloadRow.tsx`, `src/tools/browser/download-manager/ResourcePicker.tsx`, `src/tools/browser/download-manager/Tool.tsx`, `src/tools/browser/download-manager/i18n.ts`, `src/tools/browser/download-manager/layout.ts`, `src/tools/browser/download-manager/routes.ts`, `src/tools/browser/download-manager/service.ts`
- **UI Patterns Detected**: search/filter, loading state, empty state, error state
- **Core Dependencies**: `@/core/download-manager`, `@/core/engines/imageDownloader`, `@/core/messaging`, `@/core/messaging/types`
- **Feature Dependencies**: `@/features/download-manager/hooks`

## Backend & Extension Messaging
- **Extension Messages Dispatched**: `DOWNLOAD_MANAGER_CONTROL`, `DOWNLOAD_MANAGER_ENQUEUE`, `DOWNLOAD_MANAGER_EXPORT_HISTORY`, `DOWNLOAD_MANAGER_QUEUE_UPDATE`, `DOWNLOAD_MANAGER_START`, `SCAN_DOWNLOADABLE_RESOURCES`
- **Background / Content Handlers**: `src/chrome/background/download-manager/index.ts`
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- **Site Access**: Requires active tab origin permission (`optional_host_permissions: <all_urls>`); cannot operate on `chrome://` or browser extension store pages.
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot inspect page**: Ensure the active tab is an `http://` or `https://` page, click **Grant access** in `SiteAccessBar`, and reload the page.
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/browser/download-manager`.

## Related Tools & Documents
- **Related Tools**: Tab Manager (`productivity.tab-manager`, `#/tools/productivity/tab-manager`), Tab Sessions (`productivity.workspaces`, `#/tools/productivity/workspaces`), Bookmarks (`productivity.bookmarks`, `#/tools/productivity/bookmarks`), History Manager (`browser.history-manager`, `#/tools/browser/history-manager`), Browser Toolkit (`browser.toolkit`, `#/tools/browser/toolkit`), Storage Inspector (`storage.inspector`, `#/tools/storage/inspector`), Accessibility Quick Check (`accessibility.toolkit`, `#/tools/accessibility/toolkit`), Page Information (`web.page-info`, `#/tools/web/page-info`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
