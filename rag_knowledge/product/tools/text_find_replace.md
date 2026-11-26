---
document_id: tool_text_find_replace
document_type: tool_documentation
module: text
tool: text.find-replace
tool_name: "Find & Replace"
category: text
subcategory: clipboard-text
route: /tools/text/find-replace
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/text/registry.ts
  - src/tools/text/find-replace/Tool.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Find & Replace (`text.find-replace`)

## Tool Identity
- **Tool ID**: `text.find-replace`
- **Tool Name**: Find & Replace
- **Category**: Text (`text`)
- **Home Workbench (UI label on `#/`)**: **Develop & QA** (`develop-qa`)
- **Route**: `#/tools/text/find-replace`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/text/find-replace/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: search and replace, substitute, sed, find, replace, search, regex

## What It Does & Functionality
Find and replace with regex, case and whole-word options.

- **Extension Capabilities**: `SIDE_PANEL`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Find & Replace** via scroll Home (`#/`) to the **Develop & QA** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Find & Replace`, `search and replace`, `substitute`, `find`, `replace`); or the direct tool route `#/tools/text/find-replace`; or **All Tools** (`#/tools`) and filter by **Text** (prefer this over raw category hash URLs).

### Deep-Link Command Palette Shortcuts
- **Case sensitive** -> `#/tools/text/find-replace?focus=caseSensitive`
- **Whole word** -> `#/tools/text/find-replace?focus=wholeWord`
- **Regex** -> `#/tools/text/find-replace?focus=regex`

## Frontend Implementation
- **Files in Tool Directory (1, ~100 LOC)**: `src/tools/text/find-replace/Tool.tsx`
- **UI Patterns Detected**: search/filter
- **Core Dependencies**: `@/core/engines/text`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/text/find-replace`.

## Related Tools & Documents
- **Related Tools**: Text Analyzer (`text.analyzer`, `#/tools/text/analyzer`), Case Converter (`text.case-converter`, `#/tools/text/case-converter`), Diff (`text.diff`, `#/tools/text/diff`), Dummy Data (`text.dummy-data`, `#/tools/text/dummy-data`), Code Formatter (`text.formatter`, `#/tools/text/formatter`), Line Tools (`text.line-tools`, `#/tools/text/line-tools`), Read Aloud (`text.read-aloud`, `#/tools/text/read-aloud`), Text Studio (`text.studio`, `#/tools/text/studio`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
