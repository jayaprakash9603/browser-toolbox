---
document_id: tool_sites_twitter
document_type: tool_documentation
module: sites
tool: sites.twitter
tool_name: X / Twitter Power Tools
category: sites
subcategory: sites
route: /tools/sites/twitter
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/sites/registry.ts
  - src/tools/sites/twitter/Tool.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# X / Twitter Power Tools (`sites.twitter`)

## Tool Identity
- **Tool ID**: `sites.twitter`
- **Tool Name**: X / Twitter Power Tools
- **Category**: Site Enhancements (`sites`)
- **Home Workbench (UI label on `#/`)**: **Social & Platforms** (`social`)
- **Route**: `#/tools/sites/twitter`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/sites/twitter/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: twemex, twitter search, twitter, x, search, min_faves, thread

## What It Does & Functionality
Advanced search operators and thread length counter for x.com

- **Supported Websites / Targets**: X / Twitter (x.com / twitter.com)
- **Extension Capabilities**: `SIDE_PANEL`, `COMMAND`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **X / Twitter Power Tools** via scroll Home (`#/`) to the **Social & Platforms** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `X / Twitter Power Tools`, `twemex`, `twitter search`, `twitter`, `x`); or the direct tool route `#/tools/sites/twitter`; or **All Tools** (`#/tools`) and filter by **Site Enhancements** (prefer this over raw category hash URLs).

### Deep-Link Command Palette Shortcuts
- **Advanced search** -> `#/tools/sites/twitter?`

## Frontend Implementation
- **Files in Tool Directory (1, ~96 LOC)**: `src/tools/sites/twitter/Tool.tsx`
- **UI Patterns Detected**: search/filter

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/sites/twitter`.

## Related Tools & Documents
- **Related Tools**: Instagram Control Panel (`sites.instagram`, `#/tools/sites/instagram`), LinkedIn Creator Tools (`sites.linkedin`, `#/tools/sites/linkedin`), Script Studio (`sites.script-studio`, `#/tools/sites/script-studio`), WhatsApp (`sites.whatsapp`, `#/tools/sites/whatsapp`), YouTube Control Panel (`sites.youtube`, `#/tools/sites/youtube`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
