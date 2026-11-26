---
document_id: tool_sites_whatsapp
document_type: tool_documentation
module: sites
tool: sites.whatsapp
tool_name: WhatsApp
category: sites
subcategory: sites
route: /tools/sites/whatsapp
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/sites/registry.ts
  - src/tools/sites/whatsapp/Tool.tsx
  - src/tools/sites/whatsapp/BusinessTab.tsx
  - src/tools/sites/whatsapp/ChatExportPanel.tsx
  - src/tools/sites/whatsapp/ChatPulsePanel.tsx
  - src/tools/sites/whatsapp/ExportTab.tsx
  - src/tools/sites/whatsapp/PresetBar.tsx
  - src/tools/sites/whatsapp/UtilitiesTab.tsx
  - src/tools/sites/whatsapp/i18n.ts
  - src/chrome/background/sites/whatsapp.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# WhatsApp (`sites.whatsapp`)

## Tool Identity
- **Tool ID**: `sites.whatsapp`
- **Tool Name**: WhatsApp
- **Category**: Site Enhancements (`sites`)
- **Home Workbench (UI label on `#/`)**: **Social & Platforms** (`social`)
- **Route**: `#/tools/sites/whatsapp`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/sites/whatsapp/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: chatboost, chat boost, whatsapp tools, whatsapp, wa, chatboost, business, broadcast, privacy

## What It Does & Functionality
Privacy, business tools, exports, and broadcasting for web.whatsapp.com

- **Supported Formats & Outputs**: CSV, JSON, HTML
- **Supported Websites / Targets**: WhatsApp Web (web.whatsapp.com)
- **Extension Capabilities**: `SIDE_PANEL`, `COMMAND`, `PAGE_ACCESS`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **WhatsApp** via scroll Home (`#/`) to the **Social & Platforms** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `WhatsApp`, `chatboost`, `chat boost`, `whatsapp`, `wa`); or the direct tool route `#/tools/sites/whatsapp`; or **All Tools** (`#/tools`) and filter by **Site Enhancements** (prefer this over raw category hash URLs).
3. Make sure your active browser tab is a normal `http://` or `https://` web page. If the **Site Access Bar** appears at the top of the tool, click **Grant access** so the extension can read or interact with the active page.
4. Provide or paste your input into the available controls (e.g., "Name", "Body with {name}", "Keyword", "Reply", "Chat id").
5. Run actions using the toolbar/panel controls such as **Add**, **Add rule**, **Schedule**, **Pause**, **Start**, **Save campaign**.
6. Copy or export your output using the supported formats: CSV, JSON, HTML.

## Frontend Implementation
- **Files in Tool Directory (8, ~700 LOC)**: `src/tools/sites/whatsapp/BusinessTab.tsx`, `src/tools/sites/whatsapp/ChatExportPanel.tsx`, `src/tools/sites/whatsapp/ChatPulsePanel.tsx`, `src/tools/sites/whatsapp/ExportTab.tsx`, `src/tools/sites/whatsapp/PresetBar.tsx`, `src/tools/sites/whatsapp/Tool.tsx`, `src/tools/sites/whatsapp/UtilitiesTab.tsx`, `src/tools/sites/whatsapp/i18n.ts`
- **UI Sections / Headings**: ChatPulse Analytics
- **Primary Actions / Buttons**: Add, Add rule, Schedule, Pause, Start, Save campaign, Add webhook, Test, Open ChatPulse Analytics, ( ), Check on WhatsApp
- **Inputs / Form Controls**: Name, Body with {name}, Keyword, Reply, Chat id, Message, Task title, Recipient chat id, https://…, Country code + number
- **UI Patterns Detected**: search/filter, Recharts visualizations
- **Core Dependencies**: `@/core/messaging`, `@/core/permissions/originPermissions`, `@/core/sites/whatsapp`
- **Feature Dependencies**: `@/features/sites/useWhatsappSettings`

## Backend & Extension Messaging
- **Extension Messages Dispatched**: `WA_EXPORT`, `WA_EXPORT_CHAT`, `WA_FIRE_WEBHOOK`, `WA_GET_STATUS`, `WA_OPEN_ANALYTICS`, `WA_RUN_BROADCAST`
- **Background / Content Handlers**: `src/chrome/background/sites/whatsapp.ts`
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- **Site Access**: Requires active tab origin permission (`optional_host_permissions: <all_urls>`); cannot operate on `chrome://` or browser extension store pages.
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot inspect page**: Ensure the active tab is an `http://` or `https://` page, click **Grant access** in `SiteAccessBar`, and reload the page.
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/sites/whatsapp`.

## Related Tools & Documents
- **Related Tools**: Instagram Control Panel (`sites.instagram`, `#/tools/sites/instagram`), LinkedIn Creator Tools (`sites.linkedin`, `#/tools/sites/linkedin`), Script Studio (`sites.script-studio`, `#/tools/sites/script-studio`), X / Twitter Power Tools (`sites.twitter`, `#/tools/sites/twitter`), YouTube Control Panel (`sites.youtube`, `#/tools/sites/youtube`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
