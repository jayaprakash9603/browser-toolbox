---
document_id: tool_productivity_tab_manager
document_type: tool_documentation
module: productivity
tool: productivity.tab-manager
tool_name: Tab Manager
category: productivity
subcategory: productivity
route: /tools/productivity/tab-manager
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/productivity/registry.ts
  - src/tools/productivity/tab-manager/Tool.tsx
  - src/tools/productivity/tab-manager/TabRow.tsx
  - src/tools/productivity/tab-manager/i18n.ts
  - src/tools/productivity/tab-manager/tabActions.ts
  - src/tools/productivity/tab-manager/tabModel.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Tab Manager (`productivity.tab-manager`)

## Tool Identity
- **Tool ID**: `productivity.tab-manager`
- **Tool Name**: Tab Manager
- **Category**: Productivity (`productivity`)
- **Home Workbench (UI label on `#/`)**: **Productivity** (`productivity`)
- **Route**: `#/tools/productivity/tab-manager`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/productivity/tab-manager/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Member tab "Tabs" inside workspace `browser.toolkit` (views: Tabs [`productivity.tab-manager`], Sessions [`productivity.workspaces`], Bookmarks [`productivity.bookmarks`], History [`browser.history-manager`], Downloads [`browser.download-manager`], Utilities [`browser.toolkit`], Storage [`storage.inspector`], Accessibility [`accessibility.toolkit`], Page Information [`web.page-info`])
- **Search Keywords & Aliases**: tab manager, duplicate tabs, close tabs, tab search, copy tab urls, tab groups, mute tabs, tabs, manage, close, duplicates, search, urls, group, mute, sleep

## What It Does & Functionality
Find, group, pin, mute, sleep, close and export your open tabs.

- **Supported Formats & Outputs**: JSON, CSV, Markdown, HTML, Clipboard copy
- **Extension Capabilities**: `SIDE_PANEL`, `COMMAND`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Tab Manager** via scroll Home (`#/`) to the **Productivity** workbench; or the **Quick actions** row on Home; or the **Tabs** tab inside the **Browser Toolkit** workspace (`#/tools/browser/toolkit`); or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Tab Manager`, `tab manager`, `duplicate tabs`, `tabs`, `manage`); or the direct tool route `#/tools/productivity/tab-manager`; or **All Tools** (`#/tools`) and filter by **Productivity** (prefer this over raw category hash URLs).
3. Provide or paste your input into the available controls (e.g., "https://example.com
example.org").
4. Copy or export your output using the supported formats: JSON, CSV, Markdown, HTML, Clipboard copy.

## Frontend Implementation
- **Files in Tool Directory (5, ~1355 LOC)**: `src/tools/productivity/tab-manager/TabRow.tsx`, `src/tools/productivity/tab-manager/Tool.tsx`, `src/tools/productivity/tab-manager/i18n.ts`, `src/tools/productivity/tab-manager/tabActions.ts`, `src/tools/productivity/tab-manager/tabModel.ts`
- **Inputs / Form Controls**: https://example.com
example.org
- **UI Patterns Detected**: search/filter, sorting, empty state, error state
- **Core Dependencies**: `@/core/storage`
- **Feature Dependencies**: `@/features/netmon/download`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/productivity/tab-manager`.

## Related Tools & Documents
- **Related Tools**: Tab Sessions (`productivity.workspaces`, `#/tools/productivity/workspaces`), Bookmarks (`productivity.bookmarks`, `#/tools/productivity/bookmarks`), History Manager (`browser.history-manager`, `#/tools/browser/history-manager`), Download Manager (`browser.download-manager`, `#/tools/browser/download-manager`), Browser Toolkit (`browser.toolkit`, `#/tools/browser/toolkit`), Storage Inspector (`storage.inspector`, `#/tools/storage/inspector`), Accessibility Quick Check (`accessibility.toolkit`, `#/tools/accessibility/toolkit`), Page Information (`web.page-info`, `#/tools/web/page-info`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
