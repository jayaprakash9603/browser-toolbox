---
document_id: tool_qa_xpath_tester
document_type: tool_documentation
module: qa
tool: qa.xpath-tester
tool_name: XPath Tester
category: qa
subcategory: qa
route: /tools/qa/xpath-tester
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/qa/registry.ts
  - src/tools/qa/xpath-tester/Tool.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# XPath Tester (`qa.xpath-tester`)

## Tool Identity
- **Tool ID**: `qa.xpath-tester`
- **Tool Name**: XPath Tester
- **Category**: QA (`qa`)
- **Home Workbench (UI label on `#/`)**: **Develop & QA** (`develop-qa`)
- **Route**: `#/tools/qa/xpath-tester`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/qa/xpath-tester/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Member tab "XPath" inside workspace `qa.selector-studio` (views: Studio [`qa.selector-studio`], Inspector [`qa.element-inspector`], Generator [`qa.selector-generator`], XPath [`qa.xpath-tester`])
- **Search Keywords & Aliases**: xpath tester, xpath evaluator, test xpath, xpath, test, evaluate, match, dom, query

## What It Does & Functionality
Evaluate an XPath on the current page and see matching elements.

- **Extension Capabilities**: `SIDE_PANEL`, `CONTENT_SCRIPT`, `PAGE_ACCESS`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **XPath Tester** via scroll Home (`#/`) to the **Develop & QA** workbench; or the **XPath** tab inside the **Selector Studio** workspace (`#/tools/qa/selector-studio`); or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `XPath Tester`, `xpath tester`, `xpath evaluator`, `xpath`, `test`); or the direct tool route `#/tools/qa/xpath-tester`; or **All Tools** (`#/tools`) and filter by **QA** (prefer this over raw category hash URLs).
3. Make sure your active browser tab is a normal `http://` or `https://` web page. If the **Site Access Bar** appears at the top of the tool, click **Grant access** so the extension can read or interact with the active page.
4. Provide or paste your input into the available controls (e.g., "//div[@id='main']").

## Frontend Implementation
- **Files in Tool Directory (1, ~108 LOC)**: `src/tools/qa/xpath-tester/Tool.tsx`
- **Inputs / Form Controls**: //div[@id='main']
- **UI Patterns Detected**: error state

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- **Site Access**: Requires active tab origin permission (`optional_host_permissions: <all_urls>`); cannot operate on `chrome://` or browser extension store pages.
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot inspect page**: Ensure the active tab is an `http://` or `https://` page, click **Grant access** in `SiteAccessBar`, and reload the page.
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/qa/xpath-tester`.

## Related Tools & Documents
- **Related Tools**: Selector Studio (`qa.selector-studio`, `#/tools/qa/selector-studio`), Element Inspector (`qa.element-inspector`, `#/tools/qa/element-inspector`), Selector Generator (`qa.selector-generator`, `#/tools/qa/selector-generator`), Bug Reporter (`qa.bug-reporter`, `#/tools/qa/bug-reporter`), Test Data Generator (`qa.test-data-generator`, `#/tools/qa/test-data-generator`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
