---
document_id: tool_accessibility_toolkit
document_type: tool_documentation
module: accessibility
tool: accessibility.toolkit
tool_name: Accessibility Quick Check
category: accessibility
subcategory: accessibility
route: /tools/accessibility/toolkit
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/accessibility/registry.ts
  - src/tools/accessibility/accessibility-toolkit/Tool.tsx
  - src/tools/accessibility/accessibility-toolkit/CategoryGrid.tsx
  - src/tools/accessibility/accessibility-toolkit/ExportMenu.tsx
  - src/tools/accessibility/accessibility-toolkit/IssueList.tsx
  - src/tools/accessibility/accessibility-toolkit/IssueRow.tsx
  - src/tools/accessibility/accessibility-toolkit/PageInsights.tsx
  - src/tools/accessibility/accessibility-toolkit/ScoreHero.tsx
  - src/tools/accessibility/accessibility-toolkit/SettingsPanel.tsx
  - src/tools/accessibility/accessibility-toolkit/TestingAidsPanel.tsx
  - src/tools/accessibility/accessibility-toolkit/client.ts
  - src/tools/accessibility/accessibility-toolkit/i18n.ts
  - src/tools/accessibility/accessibility-toolkit/inPage/aids.ts
  - src/tools/accessibility/accessibility-toolkit/inPage/audit.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Accessibility Quick Check (`accessibility.toolkit`)

## Tool Identity
- **Tool ID**: `accessibility.toolkit`
- **Tool Name**: Accessibility Quick Check
- **Category**: Accessibility (`accessibility`)
- **Home Workbench (UI label on `#/`)**: **Design & Accessibility** (`design-accessibility`)
- **Route**: `#/tools/accessibility/toolkit`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/accessibility/accessibility-toolkit/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Member tab "Accessibility" inside workspace `browser.toolkit` (views: Tabs [`productivity.tab-manager`], Sessions [`productivity.workspaces`], Bookmarks [`productivity.bookmarks`], History [`browser.history-manager`], Downloads [`browser.download-manager`], Utilities [`browser.toolkit`], Storage [`storage.inspector`], Accessibility [`accessibility.toolkit`], Page Information [`web.page-info`])
- **Search Keywords & Aliases**: accessibility check, a11y audit, alt text check, heading check, accessibility, a11y, alt, headings, aria, contrast, wcag

## What It Does & Functionality
Quick page checks: alt text, headings, link names and language.

- **Supported Formats & Outputs**: JSON, Markdown, Clipboard copy, HTML, CSS, SVG, XML
- **Extension Capabilities**: `SIDE_PANEL`, `CONTENT_SCRIPT`, `PAGE_ACCESS`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Accessibility Quick Check** via scroll Home (`#/`) to the **Design & Accessibility** workbench (color swatch ribbon); if tools are stacked, click **Spread N tool cards** to reveal the grid; or the **Accessibility** tab inside the **Browser Toolkit** workspace (`#/tools/browser/toolkit`); or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Accessibility Quick Check`, `accessibility check`, `a11y audit`, `accessibility`, `a11y`); or the direct tool route `#/tools/accessibility/toolkit`; or **All Tools** (`#/tools`) and filter by **Accessibility** (prefer this over raw category hash URLs).
3. Make sure your active browser tab is a normal `http://` or `https://` web page. If the **Site Access Bar** appears at the top of the tool, click **Grant access** so the extension can read or interact with the active page.
4. Copy or export your output using the supported formats: JSON, Markdown, Clipboard copy, HTML, CSS, SVG, XML.

## Frontend Implementation
- **Files in Tool Directory (17, ~2556 LOC)**: `src/tools/accessibility/accessibility-toolkit/CategoryGrid.tsx`, `src/tools/accessibility/accessibility-toolkit/ExportMenu.tsx`, `src/tools/accessibility/accessibility-toolkit/IssueList.tsx`, `src/tools/accessibility/accessibility-toolkit/IssueRow.tsx`, `src/tools/accessibility/accessibility-toolkit/PageInsights.tsx`, `src/tools/accessibility/accessibility-toolkit/ScoreHero.tsx`, `src/tools/accessibility/accessibility-toolkit/SettingsPanel.tsx`, `src/tools/accessibility/accessibility-toolkit/TestingAidsPanel.tsx`, `src/tools/accessibility/accessibility-toolkit/Tool.tsx`, `src/tools/accessibility/accessibility-toolkit/client.ts`, `src/tools/accessibility/accessibility-toolkit/i18n.ts`, `src/tools/accessibility/accessibility-toolkit/inPage/aids.ts`, `src/tools/accessibility/accessibility-toolkit/inPage/audit.ts`, `src/tools/accessibility/accessibility-toolkit/meta.ts`, `src/tools/accessibility/accessibility-toolkit/prefs.ts` (+2 more)
- **UI Patterns Detected**: search/filter, sorting, empty state, error state
- **Core Dependencies**: `@/core/engines/a11y`, `@/core/engines/a11y/types`, `@/core/registry`, `@/core/storage`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- **Site Access**: Requires active tab origin permission (`optional_host_permissions: <all_urls>`); cannot operate on `chrome://` or browser extension store pages.
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot inspect page**: Ensure the active tab is an `http://` or `https://` page, click **Grant access** in `SiteAccessBar`, and reload the page.
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/accessibility/toolkit`.

## Related Tools & Documents
- **Related Tools**: Tab Manager (`productivity.tab-manager`, `#/tools/productivity/tab-manager`), Tab Sessions (`productivity.workspaces`, `#/tools/productivity/workspaces`), Bookmarks (`productivity.bookmarks`, `#/tools/productivity/bookmarks`), History Manager (`browser.history-manager`, `#/tools/browser/history-manager`), Download Manager (`browser.download-manager`, `#/tools/browser/download-manager`), Browser Toolkit (`browser.toolkit`, `#/tools/browser/toolkit`), Storage Inspector (`storage.inspector`, `#/tools/storage/inspector`), Page Information (`web.page-info`, `#/tools/web/page-info`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
