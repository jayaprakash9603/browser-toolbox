---
document_id: tool_clipboard_manager
document_type: tool_documentation
module: clipboard
tool: clipboard.manager
tool_name: Clipboard Manager
category: clipboard
subcategory: clipboard-text
route: /tools/clipboard/manager
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/clipboard/registry.ts
  - src/tools/clipboard/clipboard-manager/Tool.tsx
  - src/tools/clipboard/clipboard-manager/FilterTabs.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Clipboard Manager (`clipboard.manager`)

## Tool Identity
- **Tool ID**: `clipboard.manager`
- **Tool Name**: Clipboard Manager
- **Category**: Clipboard (`clipboard`)
- **Home Workbench (UI label on `#/`)**: **Productivity** (`productivity`)
- **Route**: `#/tools/clipboard/manager` (legacy redirects: `#/tools/clipboard/history`, `#/tools/clipboard/pinned`, `#/tools/clipboard/search`)
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/clipboard/clipboard-manager/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: clipboard history, copy history, clipboard manager, clipboard, manager, paste, copy, history, pinned, search

## What It Does & Functionality
View, pin and manage everything you copy.

- **Extension Capabilities**: `SIDE_PANEL`, `CLIPBOARD`, `STORAGE`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Clipboard Manager** via scroll Home (`#/`) to the **Productivity** workbench; or the **Quick actions** row on Home; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Clipboard Manager`, `clipboard history`, `copy history`, `clipboard`, `manager`); or the direct tool route `#/tools/clipboard/manager`; or **All Tools** (`#/tools`) and filter by **Clipboard** (prefer this over raw category hash URLs).

## Frontend Implementation
- **Files in Tool Directory (2, ~437 LOC)**: `src/tools/clipboard/clipboard-manager/FilterTabs.tsx`, `src/tools/clipboard/clipboard-manager/Tool.tsx`
- **UI Patterns Detected**: search/filter, sorting, empty state
- **Core Dependencies**: `@/core/clipboard`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/clipboard/manager`.

## Related Tools & Documents
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
