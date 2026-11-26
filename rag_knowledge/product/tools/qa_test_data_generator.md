---
document_id: tool_qa_test_data_generator
document_type: tool_documentation
module: qa
tool: qa.test-data-generator
tool_name: Test Data Generator
category: qa
subcategory: generators
route: /tools/qa/test-data-generator
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/qa/registry.ts
  - src/tools/qa/test-data-generator/Tool.tsx
  - src/tools/qa/test-data-generator/DatasetTab.tsx
  - src/tools/qa/test-data-generator/EdgeCasesTab.tsx
  - src/tools/qa/test-data-generator/PaymentsTab.tsx
  - src/tools/qa/test-data-generator/ResultPanel.tsx
  - src/tools/qa/test-data-generator/SchemaEditor.tsx
  - src/tools/qa/test-data-generator/i18n.ts
  - src/tools/qa/test-data-generator/presets.ts
  - src/tools/qa/test-data-generator/shared.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Test Data Generator (`qa.test-data-generator`)

## Tool Identity
- **Tool ID**: `qa.test-data-generator`
- **Tool Name**: Test Data Generator
- **Category**: QA (`qa`)
- **Home Workbench (UI label on `#/`)**: **Develop & QA** (`develop-qa`)
- **Route**: `#/tools/qa/test-data-generator`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/qa/test-data-generator/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: faker, test data, fake data, mock data, sample data, test data, fake, generate, name, email, address, mock

## What It Does & Functionality
Generate names, emails, addresses and more as JSON or CSV.

- **Sub-Views / Tabs (3)**: dataset (`dataset`), edge (`edge`), payments (`payments`)
- **Supported Formats & Outputs**: JSON, SQL, Clipboard copy
- **Extension Capabilities**: `SIDE_PANEL`, `COMMAND`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Test Data Generator** via scroll Home (`#/`) to the **Develop & QA** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Test Data Generator`, `faker`, `test data`, `test data`, `fake`); or the direct tool route `#/tools/qa/test-data-generator`; or **All Tools** (`#/tools`) and filter by **QA** (prefer this over raw category hash URLs).
3. Choose a mode or sub-view using the tool tabs: **dataset** (`?tab=dataset`), **edge** (`?tab=edge`), **payments** (`?tab=payments`).
4. Run actions using the toolbar/panel controls such as **NULL**.
5. Copy or export your output using the supported formats: JSON, SQL, Clipboard copy.

### Deep-Link Command Palette Shortcuts
- **JSON format** -> `#/tools/qa/test-data-generator?format=json`
- **CSV format** -> `#/tools/qa/test-data-generator?format=csv`

## Frontend Implementation
- **Files in Tool Directory (9, ~1167 LOC)**: `src/tools/qa/test-data-generator/DatasetTab.tsx`, `src/tools/qa/test-data-generator/EdgeCasesTab.tsx`, `src/tools/qa/test-data-generator/PaymentsTab.tsx`, `src/tools/qa/test-data-generator/ResultPanel.tsx`, `src/tools/qa/test-data-generator/SchemaEditor.tsx`, `src/tools/qa/test-data-generator/Tool.tsx`, `src/tools/qa/test-data-generator/i18n.ts`, `src/tools/qa/test-data-generator/presets.ts`, `src/tools/qa/test-data-generator/shared.ts`
- **Primary Actions / Buttons**: NULL
- **UI Patterns Detected**: search/filter, table view, empty state, error state
- **Core Dependencies**: `@/core/engines/testdata`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/qa/test-data-generator`.

## Related Tools & Documents
- **Related Tools**: Bug Reporter (`qa.bug-reporter`, `#/tools/qa/bug-reporter`), Element Inspector (`qa.element-inspector`, `#/tools/qa/element-inspector`), Selector Generator (`qa.selector-generator`, `#/tools/qa/selector-generator`), Selector Studio (`qa.selector-studio`, `#/tools/qa/selector-studio`), XPath Tester (`qa.xpath-tester`, `#/tools/qa/xpath-tester`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
