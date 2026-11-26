---
document_id: tool_text_diff
document_type: tool_documentation
module: text
tool: text.diff
tool_name: Diff
category: text
subcategory: clipboard-text
route: /tools/text/diff
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/text/registry.ts
  - src/tools/text/text-diff/Tool.tsx
  - src/tools/text/text-diff/DetailPane.tsx
  - src/tools/text/text-diff/DiffText.tsx
  - src/tools/text/text-diff/DiffViewer.tsx
  - src/tools/text/text-diff/Overview.tsx
  - src/tools/text/text-diff/RulesPopover.tsx
  - src/tools/text/text-diff/SourcePane.tsx
  - src/tools/text/text-diff/StatusBar.tsx
  - src/tools/text/text-diff/i18n.ts
  - src/tools/text/text-diff/prefs.ts
  - src/tools/text/text-diff/report.ts
  - src/tools/text/text-diff/styles.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Diff (`text.diff`)

## Tool Identity
- **Tool ID**: `text.diff`
- **Tool Name**: Diff
- **Category**: Text (`text`)
- **Home Workbench (UI label on `#/`)**: **Develop & QA** (`develop-qa`)
- **Route**: `#/tools/text/diff`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/text/text-diff/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: text diff, compare text, compare files, file compare, difference, text comparison, beyond compare, merge text, unified diff, diff, compare, changes, added, removed, merge, patch

## What It Does & Functionality
Compare texts or files side by side: aligned lines, in-line highlights, unimportant-difference rules, section merging and patch or HTML reports.

- **Supported Formats & Outputs**: JSON, HTML, Clipboard copy
- **Extension Capabilities**: `SIDE_PANEL`, `CONTEXT_MENU`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Diff** via scroll Home (`#/`) to the **Develop & QA** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Diff`, `text diff`, `compare text`, `diff`, `compare`); or the direct tool route `#/tools/text/diff`; or **All Tools** (`#/tools`) and filter by **Text** (prefer this over raw category hash URLs).
3. Copy or export your output using the supported formats: JSON, HTML, Clipboard copy.

## Frontend Implementation
- **Files in Tool Directory (12, ~1848 LOC)**: `src/tools/text/text-diff/DetailPane.tsx`, `src/tools/text/text-diff/DiffText.tsx`, `src/tools/text/text-diff/DiffViewer.tsx`, `src/tools/text/text-diff/Overview.tsx`, `src/tools/text/text-diff/RulesPopover.tsx`, `src/tools/text/text-diff/SourcePane.tsx`, `src/tools/text/text-diff/StatusBar.tsx`, `src/tools/text/text-diff/Tool.tsx`, `src/tools/text/text-diff/i18n.ts`, `src/tools/text/text-diff/prefs.ts`, `src/tools/text/text-diff/report.ts`, `src/tools/text/text-diff/styles.ts`
- **UI Patterns Detected**: search/filter, table view, empty state, error state
- **Core Dependencies**: `@/core/engines/diff`, `@/core/payloads`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/text/diff`.

## Related Tools & Documents
- **Related Tools**: Text Analyzer (`text.analyzer`, `#/tools/text/analyzer`), Case Converter (`text.case-converter`, `#/tools/text/case-converter`), Dummy Data (`text.dummy-data`, `#/tools/text/dummy-data`), Find & Replace (`text.find-replace`, `#/tools/text/find-replace`), Code Formatter (`text.formatter`, `#/tools/text/formatter`), Line Tools (`text.line-tools`, `#/tools/text/line-tools`), Read Aloud (`text.read-aloud`, `#/tools/text/read-aloud`), Text Studio (`text.studio`, `#/tools/text/studio`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
