---
document_id: tool_sites_youtube
document_type: tool_documentation
module: sites
tool: sites.youtube
tool_name: YouTube Control Panel
category: sites
subcategory: sites
route: /tools/sites/youtube
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/sites/registry.ts
  - src/tools/sites/youtube/Tool.tsx
  - src/tools/sites/youtube/FeatureRow.tsx
  - src/tools/sites/youtube/FeatureSection.tsx
  - src/tools/sites/youtube/PresetBar.tsx
  - src/tools/sites/youtube/ProgressBarPicker.tsx
  - src/tools/sites/youtube/i18n.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# YouTube Control Panel (`sites.youtube`)

## Tool Identity
- **Tool ID**: `sites.youtube`
- **Tool Name**: YouTube Control Panel
- **Category**: Site Enhancements (`sites`)
- **Home Workbench (UI label on `#/`)**: **Social & Platforms** (`social`)
- **Route**: `#/tools/sites/youtube`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/sites/youtube/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: yt, control panel for youtube, youtube, shorts, player, enhancer, sponsorblock, progress bar, feed

## What It Does & Functionality
Hide clutter, tune the player, custom progress bar, and optional SponsorBlock

- **Extension Capabilities**: `SIDE_PANEL`, `COMMAND`, `PAGE_ACCESS`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **YouTube Control Panel** via scroll Home (`#/`) to the **Social & Platforms** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `YouTube Control Panel`, `yt`, `control panel for youtube`, `youtube`, `shorts`); or the direct tool route `#/tools/sites/youtube`; or **All Tools** (`#/tools`) and filter by **Site Enhancements** (prefer this over raw category hash URLs).
3. Make sure your active browser tab is a normal `http://` or `https://` web page. If the **Site Access Bar** appears at the top of the tool, click **Grant access** so the extension can read or interact with the active page.
4. Provide or paste your input into the available controls (e.g., "spam, clickbait").
5. Run actions using the toolbar/panel controls such as **Reset section**.

## Frontend Implementation
- **Files in Tool Directory (6, ~844 LOC)**: `src/tools/sites/youtube/FeatureRow.tsx`, `src/tools/sites/youtube/FeatureSection.tsx`, `src/tools/sites/youtube/PresetBar.tsx`, `src/tools/sites/youtube/ProgressBarPicker.tsx`, `src/tools/sites/youtube/Tool.tsx`, `src/tools/sites/youtube/i18n.ts`
- **Primary Actions / Buttons**: Reset section
- **Inputs / Form Controls**: spam, clickbait
- **UI Patterns Detected**: search/filter
- **Core Dependencies**: `@/core/adblock`, `@/core/constants`, `@/core/sites/youtube`
- **Feature Dependencies**: `@/features/sites/useYoutubeSettings`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- **Site Access**: Requires active tab origin permission (`optional_host_permissions: <all_urls>`); cannot operate on `chrome://` or browser extension store pages.
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot inspect page**: Ensure the active tab is an `http://` or `https://` page, click **Grant access** in `SiteAccessBar`, and reload the page.
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/sites/youtube`.

## Related Tools & Documents
- **Related Tools**: Instagram Control Panel (`sites.instagram`, `#/tools/sites/instagram`), LinkedIn Creator Tools (`sites.linkedin`, `#/tools/sites/linkedin`), Script Studio (`sites.script-studio`, `#/tools/sites/script-studio`), X / Twitter Power Tools (`sites.twitter`, `#/tools/sites/twitter`), WhatsApp (`sites.whatsapp`, `#/tools/sites/whatsapp`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
