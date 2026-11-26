---
document_id: tool_qa_selector_studio
document_type: tool_documentation
module: qa
tool: qa.selector-studio
tool_name: Selector Studio
category: qa
subcategory: qa
route: /tools/qa/selector-studio
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/qa/registry.ts
  - src/tools/qa/selector-studio/Tool.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Selector Studio (`qa.selector-studio`)

## Tool Identity
- **Tool ID**: `qa.selector-studio`
- **Tool Name**: Selector Studio
- **Category**: QA (`qa`)
- **Home Workbench (UI label on `#/`)**: **Develop & QA** (`develop-qa`)
- **Route**: `#/tools/qa/selector-studio`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/qa/selector-studio/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Hub for workspace `qa.selector-studio` (views: Studio [`qa.selector-studio`], Inspector [`qa.element-inspector`], Generator [`qa.selector-generator`], XPath [`qa.xpath-tester`])
- **Search Keywords & Aliases**: selectorshub, selector studio, locator studio, xpath generator, selector, xpath, css, locator, selenium, playwright, cypress, puppeteer, webdriver, devtools

## What It Does & Functionality
Inspect. Generate. Validate. Automate. Professional XPath and CSS locators.

- **Sub-Views / Tabs (6)**: Recommended (`recommended`), XPath (`xpath`), CSS (`css`), Inspect (`inspect`), Frameworks (`frameworks`), History (`history`)
- **Extension Capabilities**: `SIDE_PANEL`, `CONTEXT_MENU`, `CONTENT_SCRIPT`, `PAGE_ACCESS`, `DEVTOOLS`, `COMMAND`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Selector Studio** via scroll Home (`#/`) to the **Develop & QA** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Selector Studio`, `selectorshub`, `selector studio`, `selector`, `xpath`); or the direct tool route `#/tools/qa/selector-studio`; or **All Tools** (`#/tools`) and filter by **QA** (prefer this over raw category hash URLs).
3. Make sure your active browser tab is a normal `http://` or `https://` web page. If the **Site Access Bar** appears at the top of the tool, click **Grant access** so the extension can read or interact with the active page.
4. Choose a mode or sub-view using the tool tabs: **Recommended** (`?tab=recommended`), **XPath** (`?tab=xpath`), **CSS** (`?tab=css`), **Inspect** (`?tab=inspect`), **Frameworks** (`?tab=frameworks`), **History** (`?tab=history`).

### Deep-Link Command Palette Shortcuts
- **Recommended** -> `#/tools/qa/selector-studio?tab=recommended`
- **XPath** -> `#/tools/qa/selector-studio?tab=xpath`
- **CSS** -> `#/tools/qa/selector-studio?tab=css`
- **Inspect** -> `#/tools/qa/selector-studio?tab=inspect`
- **Styles** -> `#/tools/qa/selector-studio?tab=inspect&inspect=styles`
- **Computed** -> `#/tools/qa/selector-studio?tab=inspect&inspect=computed`
- **Event listeners** -> `#/tools/qa/selector-studio?tab=inspect&inspect=listeners`
- **Frameworks** -> `#/tools/qa/selector-studio?tab=frameworks`
- **History** -> `#/tools/qa/selector-studio?tab=history`

## Frontend Implementation
- **Files in Tool Directory (1, ~21 LOC)**: `src/tools/qa/selector-studio/Tool.tsx`
- **Feature Dependencies**: `@/features/selector-studio/components/SelectorStudioPanelView`, `@/features/selector-studio/i18n`, `@/features/selector-studio/pageClient`, `@/features/selector-studio/useSelectorStudio`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- **Site Access**: Requires active tab origin permission (`optional_host_permissions: <all_urls>`); cannot operate on `chrome://` or browser extension store pages.
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot inspect page**: Ensure the active tab is an `http://` or `https://` page, click **Grant access** in `SiteAccessBar`, and reload the page.
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/qa/selector-studio`.

## Related Tools & Documents
- **Related Tools**: Element Inspector (`qa.element-inspector`, `#/tools/qa/element-inspector`), Selector Generator (`qa.selector-generator`, `#/tools/qa/selector-generator`), XPath Tester (`qa.xpath-tester`, `#/tools/qa/xpath-tester`), Bug Reporter (`qa.bug-reporter`, `#/tools/qa/bug-reporter`), Test Data Generator (`qa.test-data-generator`, `#/tools/qa/test-data-generator`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
