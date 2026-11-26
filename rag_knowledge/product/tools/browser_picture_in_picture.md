---
document_id: tool_browser_picture_in_picture
document_type: tool_documentation
module: browser
tool: browser.picture-in-picture
tool_name: Picture-in-Picture
category: browser
subcategory: browser
route: /tools/browser/picture-in-picture
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/browser/registry.ts
  - src/tools/browser/picture-in-picture/Tool.tsx
  - src/chrome/background/pip.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Picture-in-Picture (`browser.picture-in-picture`)

## Tool Identity
- **Tool ID**: `browser.picture-in-picture`
- **Tool Name**: Picture-in-Picture
- **Category**: Browser (`browser`)
- **Home Workbench (UI label on `#/`)**: **Browser Workspace** (`browser`)
- **Route**: `#/tools/browser/picture-in-picture`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/browser/picture-in-picture/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: watch video pip, floating video, mini player, pip, picture in picture, video, float, player, alt+p

## What It Does & Functionality
Float the page video in a always-on-top window with Alt+P or the context menu.

- **Extension Capabilities**: `CONTEXT_MENU`, `COMMAND`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Picture-in-Picture** via scroll Home (`#/`) to the **Browser Workspace** workbench; or the **Popular tools** row near the top of Home; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Picture-in-Picture`, `watch video pip`, `floating video`, `pip`, `picture in picture`); or the direct tool route `#/tools/browser/picture-in-picture`; or **All Tools** (`#/tools`) and filter by **Browser** (prefer this over raw category hash URLs).

## Frontend Implementation
- **Files in Tool Directory (1, ~102 LOC)**: `src/tools/browser/picture-in-picture/Tool.tsx`
- **Core Dependencies**: `@/core/messaging`, `@/core/pip`
- **Feature Dependencies**: `@/features/browser/usePipSettings`, `@/features/shortcuts/useShortcutDisplay`

## Backend & Extension Messaging
- **Extension Messages Dispatched**: `PIP_TOGGLE`
- **Background / Content Handlers**: `src/chrome/background/pip.ts`
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/browser/picture-in-picture`.

## Related Tools & Documents
- **Related Tools**: Download Manager (`browser.download-manager`, `#/tools/browser/download-manager`), History Manager (`browser.history-manager`, `#/tools/browser/history-manager`), Internet Monitor (`browser.internet-monitor`, `#/tools/browser/internet-monitor`), Speed Test (`browser.speed-test`, `#/tools/browser/speed-test`), Browser Toolkit (`browser.toolkit`, `#/tools/browser/toolkit`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
