---
document_id: tool_text_analyzer
document_type: tool_documentation
module: text
tool: text.analyzer
tool_name: Text Analyzer
category: text
subcategory: clipboard-text
route: /tools/text/analyzer
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/text/registry.ts
  - src/tools/text/text-analyzer/Tool.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Text Analyzer (`text.analyzer`)

## Tool Identity
- **Tool ID**: `text.analyzer`
- **Tool Name**: Text Analyzer
- **Category**: Text (`text`)
- **Home Workbench (UI label on `#/`)**: **Develop & QA** (`develop-qa`)
- **Route**: `#/tools/text/analyzer` (legacy redirects: `#/tools/text/word-counter`, `#/tools/text/line-counter`)
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/text/text-analyzer/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: word count, count words, character count, line count, word counter, line counter, text statistics, wc, word, count, characters, lines, sentences, paragraphs, reading time, statistics

## What It Does & Functionality
Words, characters, lines, sentences, reading time and readability metrics.

- **Sub-Views / Tabs (2)**: metrics (`metrics`), lines (`lines`)
- **Extension Capabilities**: `SIDE_PANEL`, `CONTEXT_MENU`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Text Analyzer** via scroll Home (`#/`) to the **Develop & QA** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Text Analyzer`, `word count`, `count words`, `word`, `count`); or the direct tool route `#/tools/text/analyzer`; or **All Tools** (`#/tools`) and filter by **Text** (prefer this over raw category hash URLs).
3. Choose a mode or sub-view using the tool tabs: **metrics** (`?tab=metrics`), **lines** (`?tab=lines`).

### Deep-Link Command Palette Shortcuts
- **Metrics** -> `#/tools/text/analyzer?tab=metrics`
- **Lines** -> `#/tools/text/analyzer?tab=lines`

## Frontend Implementation
- **Files in Tool Directory (1, ~81 LOC)**: `src/tools/text/text-analyzer/Tool.tsx`
- **Core Dependencies**: `@/core/engines/text`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/text/analyzer`.

## Related Tools & Documents
- **Related Tools**: Case Converter (`text.case-converter`, `#/tools/text/case-converter`), Diff (`text.diff`, `#/tools/text/diff`), Dummy Data (`text.dummy-data`, `#/tools/text/dummy-data`), Find & Replace (`text.find-replace`, `#/tools/text/find-replace`), Code Formatter (`text.formatter`, `#/tools/text/formatter`), Line Tools (`text.line-tools`, `#/tools/text/line-tools`), Read Aloud (`text.read-aloud`, `#/tools/text/read-aloud`), Text Studio (`text.studio`, `#/tools/text/studio`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
