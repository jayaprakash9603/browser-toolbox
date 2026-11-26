---
document_id: tool_browser_toolkit
document_type: tool_documentation
module: browser
tool: browser.toolkit
tool_name: Browser Toolkit
category: browser
subcategory: browser
route: /tools/browser/toolkit
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/browser/registry.ts
  - src/tools/browser/browser-toolkit/Tool.tsx
  - src/tools/browser/browser-toolkit/formats.ts
  - src/tools/browser/browser-toolkit/i18n.ts
  - src/tools/browser/browser-toolkit/ui.tsx
  - src/tools/browser/browser-toolkit/useActionFeedback.ts
  - src/tools/browser/browser-toolkit/useActiveTab.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Browser Toolkit (`browser.toolkit`)

## Tool Identity
- **Tool ID**: `browser.toolkit`
- **Tool Name**: Browser Toolkit
- **Category**: Browser (`browser`)
- **Home Workbench (UI label on `#/`)**: **Browser Workspace** (`browser`)
- **Route**: `#/tools/browser/toolkit`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/browser/browser-toolkit/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Hub for workspace `browser.toolkit` (views: Tabs [`productivity.tab-manager`], Sessions [`productivity.workspaces`], Bookmarks [`productivity.bookmarks`], History [`browser.history-manager`], Downloads [`browser.download-manager`], Utilities [`browser.toolkit`], Storage [`storage.inspector`], Accessibility [`accessibility.toolkit`], Page Information [`web.page-info`])
- **Search Keywords & Aliases**: copy url, copy title, reload page, hard refresh, duplicate tab, copy markdown link, clean url, remove utm, page qr code, pin tab, mute tab, edit page, design mode, download manager, chrome downloads, browser

## What It Does & Functionality
Tabs, sessions, bookmarks, history, downloads and page utilities — copy links, zoom, print or screenshot.

- **Supported Formats & Outputs**: PNG / JPEG / WebP, Markdown, HTML, Clipboard copy
- **Extension Capabilities**: `SIDE_PANEL`, `COMMAND`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Browser Toolkit** via scroll Home (`#/`) to the **Browser Workspace** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Browser Toolkit`, `copy url`, `copy title`, `browser`, `tab`); or the direct tool route `#/tools/browser/toolkit`; or **All Tools** (`#/tools`) and filter by **Browser** (prefer this over raw category hash URLs).
3. Copy or export your output using the supported formats: PNG / JPEG / WebP, Markdown, HTML, Clipboard copy.

## Frontend Implementation
- **Files in Tool Directory (6, ~1064 LOC)**: `src/tools/browser/browser-toolkit/Tool.tsx`, `src/tools/browser/browser-toolkit/formats.ts`, `src/tools/browser/browser-toolkit/i18n.ts`, `src/tools/browser/browser-toolkit/ui.tsx`, `src/tools/browser/browser-toolkit/useActionFeedback.ts`, `src/tools/browser/browser-toolkit/useActiveTab.ts`
- **UI Patterns Detected**: search/filter, loading state, error state

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/browser/toolkit`.

## Related Tools & Documents
- **Related Tools**: Tab Manager (`productivity.tab-manager`, `#/tools/productivity/tab-manager`), Tab Sessions (`productivity.workspaces`, `#/tools/productivity/workspaces`), Bookmarks (`productivity.bookmarks`, `#/tools/productivity/bookmarks`), History Manager (`browser.history-manager`, `#/tools/browser/history-manager`), Download Manager (`browser.download-manager`, `#/tools/browser/download-manager`), Storage Inspector (`storage.inspector`, `#/tools/storage/inspector`), Accessibility Quick Check (`accessibility.toolkit`, `#/tools/accessibility/toolkit`), Page Information (`web.page-info`, `#/tools/web/page-info`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
