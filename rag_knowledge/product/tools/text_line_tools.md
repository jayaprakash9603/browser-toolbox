---
document_id: tool_text_line_tools
document_type: tool_documentation
module: text
tool: text.line-tools
tool_name: Line Tools
category: text
subcategory: clipboard-text
route: /tools/text/line-tools
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/text/registry.ts
  - src/tools/text/line-tools/Tool.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Line Tools (`text.line-tools`)

## Tool Identity
- **Tool ID**: `text.line-tools`
- **Tool Name**: Line Tools
- **Category**: Text (`text`)
- **Home Workbench (UI label on `#/`)**: **Develop & QA** (`develop-qa`)
- **Route**: `#/tools/text/line-tools` (legacy redirects: `#/tools/text/duplicate-line-remover`, `#/tools/text/sort-lines`)
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/text/line-tools/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: duplicate line remover, remove duplicate lines, sort lines, reverse lines, shuffle lines, line numbers, remove empty lines, lines, dedupe, duplicate, unique, sort, order, reverse, shuffle, number

## What It Does & Functionality
Deduplicate, sort, reverse, shuffle and number lines.

- **Sub-Views / Tabs (6)**: dedupe (`dedupe`), sort (`sort`), reverse (`reverse`), shuffle (`shuffle`), numbering (`numbering`), empty (`empty`)
- **Extension Capabilities**: `SIDE_PANEL`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Line Tools** via scroll Home (`#/`) to the **Develop & QA** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Line Tools`, `duplicate line remover`, `remove duplicate lines`, `lines`, `dedupe`); or the direct tool route `#/tools/text/line-tools`; or **All Tools** (`#/tools`) and filter by **Text** (prefer this over raw category hash URLs).
3. Choose a mode or sub-view using the tool tabs: **dedupe** (`?tab=dedupe`), **sort** (`?tab=sort`), **reverse** (`?tab=reverse`), **shuffle** (`?tab=shuffle`), **numbering** (`?tab=numbering`), **empty** (`?tab=empty`).

### Deep-Link Command Palette Shortcuts
- **Dedupe** -> `#/tools/text/line-tools?tab=dedupe`
- **Sort** -> `#/tools/text/line-tools?tab=sort`
- **Reverse** -> `#/tools/text/line-tools?tab=reverse`
- **Shuffle** -> `#/tools/text/line-tools?tab=shuffle`
- **Numbering** -> `#/tools/text/line-tools?tab=numbering`
- **Remove empty** -> `#/tools/text/line-tools?tab=empty`

## Frontend Implementation
- **Files in Tool Directory (1, ~217 LOC)**: `src/tools/text/line-tools/Tool.tsx`
- **UI Patterns Detected**: empty state
- **Core Dependencies**: `@/core/engines/text`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/text/line-tools`.

## Related Tools & Documents
- **Related Tools**: Text Analyzer (`text.analyzer`, `#/tools/text/analyzer`), Case Converter (`text.case-converter`, `#/tools/text/case-converter`), Diff (`text.diff`, `#/tools/text/diff`), Dummy Data (`text.dummy-data`, `#/tools/text/dummy-data`), Find & Replace (`text.find-replace`, `#/tools/text/find-replace`), Code Formatter (`text.formatter`, `#/tools/text/formatter`), Read Aloud (`text.read-aloud`, `#/tools/text/read-aloud`), Text Studio (`text.studio`, `#/tools/text/studio`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
