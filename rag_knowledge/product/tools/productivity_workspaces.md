---
document_id: tool_productivity_workspaces
document_type: tool_documentation
module: productivity
tool: productivity.workspaces
tool_name: Tab Sessions
category: productivity
subcategory: productivity
route: /tools/productivity/workspaces
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/productivity/registry.ts
  - src/tools/productivity/workspaces/Tool.tsx
  - src/tools/productivity/workspaces/WorkspaceCard.tsx
  - src/tools/productivity/workspaces/WorkspaceSaveDialog.tsx
  - src/tools/productivity/workspaces/i18n.ts
  - src/tools/productivity/workspaces/model.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Tab Sessions (`productivity.workspaces`)

## Tool Identity
- **Tool ID**: `productivity.workspaces`
- **Tool Name**: Tab Sessions
- **Category**: Productivity (`productivity`)
- **Home Workbench (UI label on `#/`)**: **Productivity** (`productivity`)
- **Route**: `#/tools/productivity/workspaces`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/productivity/workspaces/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Member tab "Sessions" inside workspace `browser.toolkit` (views: Tabs [`productivity.tab-manager`], Sessions [`productivity.workspaces`], Bookmarks [`productivity.bookmarks`], History [`browser.history-manager`], Downloads [`browser.download-manager`], Utilities [`browser.toolkit`], Storage [`storage.inspector`], Accessibility [`accessibility.toolkit`], Page Information [`web.page-info`])
- **Search Keywords & Aliases**: tab sessions, save tab set, restore tabs, workspace tabs, session manager, tab session, workspace, save tabs, restore tabs, project, research, backup

## What It Does & Functionality
Save open tabs as named sessions and restore them in a fresh window for projects or research.

- **Supported Formats & Outputs**: JSON, Markdown, Clipboard copy
- **Extension Capabilities**: `SIDE_PANEL`, `STORAGE`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Tab Sessions** via scroll Home (`#/`) to the **Productivity** workbench; or the **Sessions** tab inside the **Browser Toolkit** workspace (`#/tools/browser/toolkit`); or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Tab Sessions`, `tab sessions`, `save tab set`, `tab session`, `workspace`); or the direct tool route `#/tools/productivity/workspaces`; or **All Tools** (`#/tools`) and filter by **Productivity** (prefer this over raw category hash URLs).
3. Copy or export your output using the supported formats: JSON, Markdown, Clipboard copy.

## Frontend Implementation
- **Files in Tool Directory (5, ~1176 LOC)**: `src/tools/productivity/workspaces/Tool.tsx`, `src/tools/productivity/workspaces/WorkspaceCard.tsx`, `src/tools/productivity/workspaces/WorkspaceSaveDialog.tsx`, `src/tools/productivity/workspaces/i18n.ts`, `src/tools/productivity/workspaces/model.ts`
- **UI Patterns Detected**: search/filter, sorting, loading state, empty state, error state
- **Core Dependencies**: `@/core/storage`
- **Feature Dependencies**: `@/features/netmon/download`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/productivity/workspaces`.

## Related Tools & Documents
- **Related Tools**: Tab Manager (`productivity.tab-manager`, `#/tools/productivity/tab-manager`), Bookmarks (`productivity.bookmarks`, `#/tools/productivity/bookmarks`), History Manager (`browser.history-manager`, `#/tools/browser/history-manager`), Download Manager (`browser.download-manager`, `#/tools/browser/download-manager`), Browser Toolkit (`browser.toolkit`, `#/tools/browser/toolkit`), Storage Inspector (`storage.inspector`, `#/tools/storage/inspector`), Accessibility Quick Check (`accessibility.toolkit`, `#/tools/accessibility/toolkit`), Page Information (`web.page-info`, `#/tools/web/page-info`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
