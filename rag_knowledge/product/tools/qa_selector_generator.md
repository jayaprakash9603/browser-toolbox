---
document_id: tool_qa_selector_generator
document_type: tool_documentation
module: qa
tool: qa.selector-generator
tool_name: Selector Generator
category: qa
subcategory: qa
route: /tools/qa/selector-generator
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/qa/registry.ts
  - src/tools/qa/selector-generator/Tool.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Selector Generator (`qa.selector-generator`)

## Tool Identity
- **Tool ID**: `qa.selector-generator`
- **Tool Name**: Selector Generator
- **Category**: QA (`qa`)
- **Home Workbench (UI label on `#/`)**: **Develop & QA** (`develop-qa`)
- **Route**: `#/tools/qa/selector-generator`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/qa/selector-generator/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Member tab "Generator" inside workspace `qa.selector-studio` (views: Studio [`qa.selector-studio`], Inspector [`qa.element-inspector`], Generator [`qa.selector-generator`], XPath [`qa.xpath-tester`])
- **Search Keywords & Aliases**: css selector, xpath generator, selector builder, locator, selenium locator, css, selector, xpath, generate, locator, element

## What It Does & Functionality
Generate CSS and XPath selectors for any page element.

- **Supported Formats & Outputs**: CSS
- **Extension Capabilities**: `SIDE_PANEL`, `CONTEXT_MENU`, `CONTENT_SCRIPT`, `PAGE_ACCESS`, `DEVTOOLS`, `COMMAND`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Selector Generator** via scroll Home (`#/`) to the **Develop & QA** workbench; or the **Generator** tab inside the **Selector Studio** workspace (`#/tools/qa/selector-studio`); or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Selector Generator`, `css selector`, `xpath generator`, `css`, `selector`); or the direct tool route `#/tools/qa/selector-generator`; or **All Tools** (`#/tools`) and filter by **QA** (prefer this over raw category hash URLs).
3. Make sure your active browser tab is a normal `http://` or `https://` web page. If the **Site Access Bar** appears at the top of the tool, click **Grant access** so the extension can read or interact with the active page.
4. Copy or export your output using the supported formats: CSS.

## Frontend Implementation
- **Files in Tool Directory (1, ~98 LOC)**: `src/tools/qa/selector-generator/Tool.tsx`
- **UI Patterns Detected**: search/filter
- **Core Dependencies**: `@/core/engines/selector`

## Backend & Extension Messaging
- **Extension Messages Dispatched**: `PICK_ELEMENT_START`
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- **Site Access**: Requires active tab origin permission (`optional_host_permissions: <all_urls>`); cannot operate on `chrome://` or browser extension store pages.
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot inspect page**: Ensure the active tab is an `http://` or `https://` page, click **Grant access** in `SiteAccessBar`, and reload the page.
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/qa/selector-generator`.

## Related Tools & Documents
- **Related Tools**: Selector Studio (`qa.selector-studio`, `#/tools/qa/selector-studio`), Element Inspector (`qa.element-inspector`, `#/tools/qa/element-inspector`), XPath Tester (`qa.xpath-tester`, `#/tools/qa/xpath-tester`), Bug Reporter (`qa.bug-reporter`, `#/tools/qa/bug-reporter`), Test Data Generator (`qa.test-data-generator`, `#/tools/qa/test-data-generator`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
