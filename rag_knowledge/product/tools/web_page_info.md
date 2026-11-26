---
document_id: tool_web_page_info
document_type: tool_documentation
module: web
tool: web.page-info
tool_name: Page Information
category: web
subcategory: web
route: /tools/web/page-info
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/web/registry.ts
  - src/tools/web/page-info/Tool.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Page Information (`web.page-info`)

## Tool Identity
- **Tool ID**: `web.page-info`
- **Tool Name**: Page Information
- **Category**: Web (`web`)
- **Home Workbench (UI label on `#/`)**: **Web & Security** (`web-security`)
- **Route**: `#/tools/web/page-info`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/web/page-info/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Member tab "Page Information" inside workspace `browser.toolkit` (views: Tabs [`productivity.tab-manager`], Sessions [`productivity.workspaces`], Bookmarks [`productivity.bookmarks`], History [`browser.history-manager`], Downloads [`browser.download-manager`], Utilities [`browser.toolkit`], Storage [`storage.inspector`], Accessibility [`accessibility.toolkit`], Page Information [`web.page-info`])
- **Search Keywords & Aliases**: page info, meta tags, open graph, og tags, page details, page, info, meta, canonical, open graph, twitter, seo

## What It Does & Functionality
Title, meta, canonical, Open Graph and Twitter card details for the page.

- **Extension Capabilities**: `SIDE_PANEL`, `CONTENT_SCRIPT`, `PAGE_ACCESS`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Page Information** via scroll Home (`#/`) to the **Web & Security** workbench; or the **Page Information** tab inside the **Browser Toolkit** workspace (`#/tools/browser/toolkit`); or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Page Information`, `page info`, `meta tags`, `page`, `info`); or the direct tool route `#/tools/web/page-info`; or **All Tools** (`#/tools`) and filter by **Web** (prefer this over raw category hash URLs).
3. Make sure your active browser tab is a normal `http://` or `https://` web page. If the **Site Access Bar** appears at the top of the tool, click **Grant access** so the extension can read or interact with the active page.

## Frontend Implementation
- **Files in Tool Directory (1, ~99 LOC)**: `src/tools/web/page-info/Tool.tsx`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- **Site Access**: Requires active tab origin permission (`optional_host_permissions: <all_urls>`); cannot operate on `chrome://` or browser extension store pages.
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot inspect page**: Ensure the active tab is an `http://` or `https://` page, click **Grant access** in `SiteAccessBar`, and reload the page.
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/web/page-info`.

## Related Tools & Documents
- **Related Tools**: Tab Manager (`productivity.tab-manager`, `#/tools/productivity/tab-manager`), Tab Sessions (`productivity.workspaces`, `#/tools/productivity/workspaces`), Bookmarks (`productivity.bookmarks`, `#/tools/productivity/bookmarks`), History Manager (`browser.history-manager`, `#/tools/browser/history-manager`), Download Manager (`browser.download-manager`, `#/tools/browser/download-manager`), Browser Toolkit (`browser.toolkit`, `#/tools/browser/toolkit`), Storage Inspector (`storage.inspector`, `#/tools/storage/inspector`), Accessibility Quick Check (`accessibility.toolkit`, `#/tools/accessibility/toolkit`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
