---
document_id: tool_text_studio
document_type: tool_documentation
module: text
tool: text.studio
tool_name: Text Studio
category: text
subcategory: clipboard-text
route: /tools/text/studio
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/text/registry.ts
  - src/tools/text/text-studio/Tool.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Text Studio (`text.studio`)

## Tool Identity
- **Tool ID**: `text.studio`
- **Tool Name**: Text Studio
- **Category**: Text (`text`)
- **Home Workbench (UI label on `#/`)**: **Develop & QA** (`develop-qa`)
- **Route**: `#/tools/text/studio`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/text/text-studio/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Hub for workspace `text.studio` (views: Text Tools [`text.studio`], Dummy Data [`text.dummy-data`])
- **Search Keywords & Aliases**: text tools, text workspace, text utilities, text, studio, format, clean, analyze, case, replace, lines, dummy

## What It Does & Functionality
One workspace for formatting code, cleaning and analyzing text, converting case, find and replace, and dummy data.

- **Sub-Views / Tabs (5)**: Format (`format`), Case (`case`), Clean (`clean`), Analyze (`analyze`), Lines (`lines`)
- **Extension Capabilities**: `SIDE_PANEL`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Text Studio** via scroll Home (`#/`) to the **Develop & QA** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Text Studio`, `text tools`, `text workspace`, `text`, `studio`); or the direct tool route `#/tools/text/studio`; or **All Tools** (`#/tools`) and filter by **Text** (prefer this over raw category hash URLs).
3. Choose a mode or sub-view using the tool tabs: **Format** (`?tab=format`), **Case** (`?tab=case`), **Clean** (`?tab=clean`), **Analyze** (`?tab=analyze`), **Lines** (`?tab=lines`).
4. Run actions using the toolbar/panel controls such as **Try example**, **Beautify**, **Clean whitespace**, **Remove duplicates**.

## Frontend Implementation
- **Files in Tool Directory (1, ~87 LOC)**: `src/tools/text/text-studio/Tool.tsx`
- **Primary Actions / Buttons**: Try example, Beautify, Clean whitespace, Remove duplicates
- **UI Patterns Detected**: search/filter
- **Core Dependencies**: `@/core/engines/text`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/text/studio`.

## Related Tools & Documents
- **Related Tools**: Dummy Data (`text.dummy-data`, `#/tools/text/dummy-data`), Text Analyzer (`text.analyzer`, `#/tools/text/analyzer`), Case Converter (`text.case-converter`, `#/tools/text/case-converter`), Diff (`text.diff`, `#/tools/text/diff`), Find & Replace (`text.find-replace`, `#/tools/text/find-replace`), Code Formatter (`text.formatter`, `#/tools/text/formatter`), Line Tools (`text.line-tools`, `#/tools/text/line-tools`), Read Aloud (`text.read-aloud`, `#/tools/text/read-aloud`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
