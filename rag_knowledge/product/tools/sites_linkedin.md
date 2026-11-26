---
document_id: tool_sites_linkedin
document_type: tool_documentation
module: sites
tool: sites.linkedin
tool_name: LinkedIn Creator Tools
category: sites
subcategory: sites
route: /tools/sites/linkedin
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/sites/registry.ts
  - src/tools/sites/linkedin/Tool.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# LinkedIn Creator Tools (`sites.linkedin`)

## Tool Identity
- **Tool ID**: `sites.linkedin`
- **Tool Name**: LinkedIn Creator Tools
- **Category**: Site Enhancements (`sites`)
- **Home Workbench (UI label on `#/`)**: **Social & Platforms** (`social`)
- **Route**: `#/tools/sites/linkedin`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/sites/linkedin/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: linkedin formatter, taplio, linkedin, post, see more, unicode, recruiter

## What It Does & Functionality
Post preview cutoffs, Unicode styling, and quick profile CSV export

- **Extension Capabilities**: `SIDE_PANEL`, `COMMAND`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **LinkedIn Creator Tools** via scroll Home (`#/`) to the **Social & Platforms** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `LinkedIn Creator Tools`, `linkedin formatter`, `taplio`, `linkedin`, `post`); or the direct tool route `#/tools/sites/linkedin`; or **All Tools** (`#/tools`) and filter by **Site Enhancements** (prefer this over raw category hash URLs).

### Deep-Link Command Palette Shortcuts
- **Post preview** -> `#/tools/sites/linkedin?`

## Frontend Implementation
- **Files in Tool Directory (1, ~89 LOC)**: `src/tools/sites/linkedin/Tool.tsx`
- **Core Dependencies**: `@/core/sites/instagram`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/sites/linkedin`.

## Related Tools & Documents
- **Related Tools**: Instagram Control Panel (`sites.instagram`, `#/tools/sites/instagram`), Script Studio (`sites.script-studio`, `#/tools/sites/script-studio`), X / Twitter Power Tools (`sites.twitter`, `#/tools/sites/twitter`), WhatsApp (`sites.whatsapp`, `#/tools/sites/whatsapp`), YouTube Control Panel (`sites.youtube`, `#/tools/sites/youtube`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
