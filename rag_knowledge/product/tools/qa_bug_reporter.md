---
document_id: tool_qa_bug_reporter
document_type: tool_documentation
module: qa
tool: qa.bug-reporter
tool_name: Bug Reporter
category: qa
subcategory: qa
route: /tools/qa/bug-reporter
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/qa/registry.ts
  - src/tools/qa/bug-reporter/Tool.tsx
  - src/tools/qa/bug-reporter/ReadinessMeter.tsx
  - src/tools/qa/bug-reporter/SeverityPicker.tsx
  - src/tools/qa/bug-reporter/environment.ts
  - src/tools/qa/bug-reporter/fields.tsx
  - src/tools/qa/bug-reporter/i18n.ts
  - src/tools/qa/bug-reporter/report.ts
  - src/tools/qa/bug-reporter/state.ts
  - src/tools/qa/bug-reporter/tones.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Bug Reporter (`qa.bug-reporter`)

## Tool Identity
- **Tool ID**: `qa.bug-reporter`
- **Tool Name**: Bug Reporter
- **Category**: QA (`qa`)
- **Home Workbench (UI label on `#/`)**: **Develop & QA** (`develop-qa`)
- **Route**: `#/tools/qa/bug-reporter`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/qa/bug-reporter/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: bug report, file a bug, defect report, issue template, bug, report, defect, issue, expected, actual, steps

## What It Does & Functionality
Capture page context and write a copyable bug report.

- **Supported Formats & Outputs**: JSON, Markdown, PNG / JPEG / WebP
- **Extension Capabilities**: `SIDE_PANEL`, `PAGE_ACCESS`, `SCREEN_CAPTURE`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Bug Reporter** via scroll Home (`#/`) to the **Develop & QA** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Bug Reporter`, `bug report`, `file a bug`, `bug`, `report`); or the direct tool route `#/tools/qa/bug-reporter`; or **All Tools** (`#/tools`) and filter by **QA** (prefer this over raw category hash URLs).
3. Make sure your active browser tab is a normal `http://` or `https://` web page. If the **Site Access Bar** appears at the top of the tool, click **Grant access** so the extension can read or interact with the active page.
4. Copy or export your output using the supported formats: JSON, Markdown, PNG / JPEG / WebP.

## Frontend Implementation
- **Files in Tool Directory (9, ~1885 LOC)**: `src/tools/qa/bug-reporter/ReadinessMeter.tsx`, `src/tools/qa/bug-reporter/SeverityPicker.tsx`, `src/tools/qa/bug-reporter/Tool.tsx`, `src/tools/qa/bug-reporter/environment.ts`, `src/tools/qa/bug-reporter/fields.tsx`, `src/tools/qa/bug-reporter/i18n.ts`, `src/tools/qa/bug-reporter/report.ts`, `src/tools/qa/bug-reporter/state.ts`, `src/tools/qa/bug-reporter/tones.ts`
- **UI Patterns Detected**: search/filter, loading state, empty state, error state
- **Core Dependencies**: `@/core/constants`, `@/core/storage`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- **Site Access**: Requires active tab origin permission (`optional_host_permissions: <all_urls>`); cannot operate on `chrome://` or browser extension store pages.
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot inspect page**: Ensure the active tab is an `http://` or `https://` page, click **Grant access** in `SiteAccessBar`, and reload the page.
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/qa/bug-reporter`.

## Related Tools & Documents
- **Related Tools**: Element Inspector (`qa.element-inspector`, `#/tools/qa/element-inspector`), Selector Generator (`qa.selector-generator`, `#/tools/qa/selector-generator`), Selector Studio (`qa.selector-studio`, `#/tools/qa/selector-studio`), Test Data Generator (`qa.test-data-generator`, `#/tools/qa/test-data-generator`), XPath Tester (`qa.xpath-tester`, `#/tools/qa/xpath-tester`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
