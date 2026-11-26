---
document_id: tool_text_whitespace_cleaner
document_type: tool_documentation
module: text
tool: text.whitespace-cleaner
tool_name: Text Cleaner
category: text
subcategory: clipboard-text
route: /tools/text/whitespace-cleaner
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/text/registry.ts
  - src/tools/text/whitespace-cleaner/Tool.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Text Cleaner (`text.whitespace-cleaner`)

## Tool Identity
- **Tool ID**: `text.whitespace-cleaner`
- **Tool Name**: Text Cleaner
- **Category**: Text (`text`)
- **Home Workbench (UI label on `#/`)**: **Develop & QA** (`develop-qa`)
- **Route**: `#/tools/text/whitespace-cleaner`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/text/whitespace-cleaner/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: text cleaner, clean text, strip spaces, remove blank lines, normalize line breaks, whitespace, spaces, trim, blank lines, clean, normalize, leading, trailing

## What It Does & Functionality
Trim, clean and normalize whitespace, spaces and line breaks.

- **Extension Capabilities**: `SIDE_PANEL`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Text Cleaner** via scroll Home (`#/`) to the **Develop & QA** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Text Cleaner`, `text cleaner`, `clean text`, `whitespace`, `spaces`); or the direct tool route `#/tools/text/whitespace-cleaner`; or **All Tools** (`#/tools`) and filter by **Text** (prefer this over raw category hash URLs).

### Deep-Link Command Palette Shortcuts
- **Trim every line** -> `#/tools/text/whitespace-cleaner?focus=trimEveryLine`
- **Collapse spaces** -> `#/tools/text/whitespace-cleaner?focus=collapseMultipleSpaces`
- **Normalize line breaks** -> `#/tools/text/whitespace-cleaner?focus=normalizeLineBreaks`
- **Remove blank lines** -> `#/tools/text/whitespace-cleaner?focus=removeBlankLines`

## Frontend Implementation
- **Files in Tool Directory (1, ~78 LOC)**: `src/tools/text/whitespace-cleaner/Tool.tsx`
- **UI Patterns Detected**: search/filter
- **Core Dependencies**: `@/core/engines/text`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/text/whitespace-cleaner`.

## Related Tools & Documents
- **Related Tools**: Text Analyzer (`text.analyzer`, `#/tools/text/analyzer`), Case Converter (`text.case-converter`, `#/tools/text/case-converter`), Diff (`text.diff`, `#/tools/text/diff`), Dummy Data (`text.dummy-data`, `#/tools/text/dummy-data`), Find & Replace (`text.find-replace`, `#/tools/text/find-replace`), Code Formatter (`text.formatter`, `#/tools/text/formatter`), Line Tools (`text.line-tools`, `#/tools/text/line-tools`), Read Aloud (`text.read-aloud`, `#/tools/text/read-aloud`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
