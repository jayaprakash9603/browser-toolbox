---
document_id: tool_sites_script_studio
document_type: tool_documentation
module: sites
tool: sites.script-studio
tool_name: Script Studio
category: sites
subcategory: sites
route: /tools/sites/script-studio
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/sites/registry.ts
  - src/tools/sites/script-studio/Tool.tsx
  - src/tools/sites/script-studio/components/BackupView.tsx
  - src/tools/sites/script-studio/components/GalleryView.tsx
  - src/tools/sites/script-studio/components/InstallReview.tsx
  - src/tools/sites/script-studio/components/LibraryView.tsx
  - src/tools/sites/script-studio/components/ScriptEditor.tsx
  - src/tools/sites/script-studio/components/ScriptRunDetails.tsx
  - src/tools/sites/script-studio/components/ScriptStudioLoadingSkeleton.tsx
  - src/tools/sites/script-studio/components/ScriptStudioWorkspace.tsx
  - src/tools/sites/script-studio/components/SettingsView.tsx
  - src/tools/sites/script-studio/components/SetupWizard.tsx
  - src/tools/sites/script-studio/components/StudioGuide.tsx
  - src/tools/sites/script-studio/components/ThisPagePanel.tsx
  - src/chrome/background/script-studio/index.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Script Studio (`sites.script-studio`)

## Tool Identity
- **Tool ID**: `sites.script-studio`
- **Tool Name**: Script Studio
- **Category**: Site Enhancements (`sites`)
- **Home Workbench (UI label on `#/`)**: **Develop & QA** (`develop-qa`)
- **Route**: `#/tools/sites/script-studio`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/sites/script-studio/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: script studio, userscript manager, userscript, tampermonkey, greasemonkey, script, gm, inject

## What It Does & Functionality
Userscript manager with editor, GM APIs, install and update flows

- **Sub-Views / Tabs (5)**: code (`code`), settings (`settings`), storage (`storage`), externals (`externals`), info (`info`)
- **Supported Formats & Outputs**: JSON, Clipboard copy, HTML
- **Extension Capabilities**: `SIDE_PANEL`, `COMMAND`, `PAGE_ACCESS`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Script Studio** via scroll Home (`#/`) to the **Develop & QA** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Script Studio`, `script studio`, `userscript manager`, `userscript`, `tampermonkey`); or the direct tool route `#/tools/sites/script-studio`; or **All Tools** (`#/tools`) and filter by **Site Enhancements** (prefer this over raw category hash URLs).
3. Make sure your active browser tab is a normal `http://` or `https://` web page. If the **Site Access Bar** appears at the top of the tool, click **Grant access** so the extension can read or interact with the active page.
4. Choose a mode or sub-view using the tool tabs: **code** (`?tab=code`), **settings** (`?tab=settings`), **storage** (`?tab=storage`), **externals** (`?tab=externals`), **info** (`?tab=info`).
5. Provide or paste your input into the available controls (e.g., "Paste backup JSON…", "Install from URL (*.user.js)", "Run-at override", "Position", "Tags (comma-separated)").
6. Run actions using the toolbar/panel controls such as **Export JSON file**, **Export Zip**, **Export to textarea**, **Import from textarea**, **Install**, **Cancel**.
7. Copy or export your output using the supported formats: JSON, Clipboard copy, HTML.

## Frontend Implementation
- **Files in Tool Directory (20, ~2712 LOC)**: `src/tools/sites/script-studio/Tool.tsx`, `src/tools/sites/script-studio/components/BackupView.tsx`, `src/tools/sites/script-studio/components/GalleryView.tsx`, `src/tools/sites/script-studio/components/InstallReview.tsx`, `src/tools/sites/script-studio/components/LibraryView.tsx`, `src/tools/sites/script-studio/components/ScriptEditor.tsx`, `src/tools/sites/script-studio/components/ScriptRunDetails.tsx`, `src/tools/sites/script-studio/components/ScriptStudioLoadingSkeleton.tsx`, `src/tools/sites/script-studio/components/ScriptStudioWorkspace.tsx`, `src/tools/sites/script-studio/components/SettingsView.tsx`, `src/tools/sites/script-studio/components/SetupWizard.tsx`, `src/tools/sites/script-studio/components/StudioGuide.tsx`, `src/tools/sites/script-studio/components/ThisPagePanel.tsx`, `src/tools/sites/script-studio/components/runState.ts`, `src/tools/sites/script-studio/components/workspaceTabs.ts` (+5 more)
- **Primary Actions / Buttons**: Export JSON file, Export Zip, Export to textarea, Import from textarea, Install, Cancel, Save storage
- **Inputs / Form Controls**: Paste backup JSON…, Install from URL (*.user.js), Run-at override, Position, Tags (comma-separated)
- **UI Patterns Detected**: search/filter, sorting, loading state, empty state, error state
- **Core Dependencies**: `@/core/messaging`, `@/core/script-studio`, `@/core/script-studio/backup`, `@/core/script-studio/grants`, `@/core/script-studio/match`, `@/core/script-studio/runs`, `@/core/script-studio/service`, `@/core/script-studio/settings`, `@/core/script-studio/templates`
- **Feature Dependencies**: `@/features/site-access/PermissionNotice`

## Backend & Extension Messaging
- **Extension Messages Dispatched**: `SCRIPT_STUDIO_CHECK_UPDATES`, `SCRIPT_STUDIO_REQUEST_PERMISSION`, `SCRIPT_STUDIO_SYNC`
- **Background / Content Handlers**: `src/chrome/background/script-studio/index.ts`
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- **Site Access**: Requires active tab origin permission (`optional_host_permissions: <all_urls>`); cannot operate on `chrome://` or browser extension store pages.
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot inspect page**: Ensure the active tab is an `http://` or `https://` page, click **Grant access** in `SiteAccessBar`, and reload the page.
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/sites/script-studio`.

## Related Tools & Documents
- **Related Tools**: Instagram Control Panel (`sites.instagram`, `#/tools/sites/instagram`), LinkedIn Creator Tools (`sites.linkedin`, `#/tools/sites/linkedin`), X / Twitter Power Tools (`sites.twitter`, `#/tools/sites/twitter`), WhatsApp (`sites.whatsapp`, `#/tools/sites/whatsapp`), YouTube Control Panel (`sites.youtube`, `#/tools/sites/youtube`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
