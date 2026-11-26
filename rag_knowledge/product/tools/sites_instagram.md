---
document_id: tool_sites_instagram
document_type: tool_documentation
module: sites
tool: sites.instagram
tool_name: Instagram Control Panel
category: sites
subcategory: sites
route: /tools/sites/instagram
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/sites/registry.ts
  - src/tools/sites/instagram/Tool.tsx
  - src/tools/sites/instagram/i18n.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Instagram Control Panel (`sites.instagram`)

## Tool Identity
- **Tool ID**: `sites.instagram`
- **Tool Name**: Instagram Control Panel
- **Category**: Site Enhancements (`sites`)
- **Home Workbench (UI label on `#/`)**: **Social & Platforms** (`social`)
- **Route**: `#/tools/sites/instagram`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/sites/instagram/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: ig tools, instagram enhancer, instagram, reels, stories, download, caption, inssist

## What It Does & Functionality
Reels player controls, media download, caption formatter, and ghost story viewing on instagram.com

- **Extension Capabilities**: `SIDE_PANEL`, `COMMAND`, `PAGE_ACCESS`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Instagram Control Panel** via scroll Home (`#/`) to the **Social & Platforms** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Instagram Control Panel`, `ig tools`, `instagram enhancer`, `instagram`, `reels`); or the direct tool route `#/tools/sites/instagram`; or **All Tools** (`#/tools`) and filter by **Site Enhancements** (prefer this over raw category hash URLs).
3. Make sure your active browser tab is a normal `http://` or `https://` web page. If the **Site Access Bar** appears at the top of the tool, click **Grant access** so the extension can read or interact with the active page.

### Deep-Link Command Palette Shortcuts
- **Caption formatter** -> `#/tools/sites/instagram?focus=caption`

## Frontend Implementation
- **Files in Tool Directory (2, ~160 LOC)**: `src/tools/sites/instagram/Tool.tsx`, `src/tools/sites/instagram/i18n.ts`
- **UI Patterns Detected**: search/filter
- **Core Dependencies**: `@/core/sites/instagram`
- **Feature Dependencies**: `@/features/sites/useInstagramSettings`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- **Site Access**: Requires active tab origin permission (`optional_host_permissions: <all_urls>`); cannot operate on `chrome://` or browser extension store pages.
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot inspect page**: Ensure the active tab is an `http://` or `https://` page, click **Grant access** in `SiteAccessBar`, and reload the page.
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/sites/instagram`.

## Related Tools & Documents
- **Related Tools**: LinkedIn Creator Tools (`sites.linkedin`, `#/tools/sites/linkedin`), Script Studio (`sites.script-studio`, `#/tools/sites/script-studio`), X / Twitter Power Tools (`sites.twitter`, `#/tools/sites/twitter`), WhatsApp (`sites.whatsapp`, `#/tools/sites/whatsapp`), YouTube Control Panel (`sites.youtube`, `#/tools/sites/youtube`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
