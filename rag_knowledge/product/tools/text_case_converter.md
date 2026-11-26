---
document_id: tool_text_case_converter
document_type: tool_documentation
module: text
tool: text.case-converter
tool_name: Case Converter
category: text
subcategory: clipboard-text
route: /tools/text/case-converter
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/text/registry.ts
  - src/tools/text/case-converter/Tool.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Case Converter (`text.case-converter`)

## Tool Identity
- **Tool ID**: `text.case-converter`
- **Tool Name**: Case Converter
- **Category**: Text (`text`)
- **Home Workbench (UI label on `#/`)**: **Develop & QA** (`develop-qa`)
- **Route**: `#/tools/text/case-converter`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/text/case-converter/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: uppercase, lowercase, title case, sentence case, constant case, dot case, case, camel, snake, kebab, pascal, upper, lower, title

## What It Does & Functionality
Convert between camelCase, snake_case, Title Case and more.

- **Extension Capabilities**: `SIDE_PANEL`, `CONTEXT_MENU`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Case Converter** via scroll Home (`#/`) to the **Develop & QA** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Case Converter`, `uppercase`, `lowercase`, `case`, `camel`); or the direct tool route `#/tools/text/case-converter`; or **All Tools** (`#/tools`) and filter by **Text** (prefer this over raw category hash URLs).

## Frontend Implementation
- **Files in Tool Directory (1, ~64 LOC)**: `src/tools/text/case-converter/Tool.tsx`
- **UI Patterns Detected**: search/filter
- **Core Dependencies**: `@/core/engines/text`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/text/case-converter`.

## Related Tools & Documents
- **Related Tools**: Text Analyzer (`text.analyzer`, `#/tools/text/analyzer`), Diff (`text.diff`, `#/tools/text/diff`), Dummy Data (`text.dummy-data`, `#/tools/text/dummy-data`), Find & Replace (`text.find-replace`, `#/tools/text/find-replace`), Code Formatter (`text.formatter`, `#/tools/text/formatter`), Line Tools (`text.line-tools`, `#/tools/text/line-tools`), Read Aloud (`text.read-aloud`, `#/tools/text/read-aloud`), Text Studio (`text.studio`, `#/tools/text/studio`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
