---
document_id: tool_text_dummy_data
document_type: tool_documentation
module: text
tool: text.dummy-data
tool_name: Dummy Data
category: text
subcategory: generators
route: /tools/text/dummy-data
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/text/registry.ts
  - src/tools/text/dummy-data/Tool.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Dummy Data (`text.dummy-data`)

## Tool Identity
- **Tool ID**: `text.dummy-data`
- **Tool Name**: Dummy Data
- **Category**: Text (`text`)
- **Home Workbench (UI label on `#/`)**: **Develop & QA** (`develop-qa`)
- **Route**: `#/tools/text/dummy-data` (legacy redirects: `#/tools/text/lorem-ipsum`)
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/text/dummy-data/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Member tab "Dummy Data" inside workspace `text.studio` (views: Text Tools [`text.studio`], Dummy Data [`text.dummy-data`])
- **Search Keywords & Aliases**: lorem ipsum, random text, random words, random sentences, fake text, placeholder text, lorem, ipsum, placeholder, dummy, random, generate, text

## What It Does & Functionality
Generate lorem ipsum, random text, names, emails, and UUIDs with HTML, Markdown, or JSON export.

- **Supported Formats & Outputs**: JSON, Markdown, HTML
- **Extension Capabilities**: `SIDE_PANEL`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Dummy Data** via scroll Home (`#/`) to the **Develop & QA** workbench; or the **Dummy Data** tab inside the **Text Studio** workspace (`#/tools/text/studio`); or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Dummy Data`, `lorem ipsum`, `random text`, `lorem`, `ipsum`); or the direct tool route `#/tools/text/dummy-data`; or **All Tools** (`#/tools`) and filter by **Text** (prefer this over raw category hash URLs).
3. Copy or export your output using the supported formats: JSON, Markdown, HTML.

### Deep-Link Command Palette Shortcuts
- **Paragraphs** -> `#/tools/text/dummy-data?mode=paragraphs`
- **Sentences** -> `#/tools/text/dummy-data?mode=sentences`
- **Words** -> `#/tools/text/dummy-data?mode=words`
- **Lorem ipsum** -> `#/tools/text/dummy-data?variant=lorem`
- **Random** -> `#/tools/text/dummy-data?variant=random`

## Frontend Implementation
- **Files in Tool Directory (1, ~380 LOC)**: `src/tools/text/dummy-data/Tool.tsx`
- **UI Patterns Detected**: empty state
- **Core Dependencies**: `@/core/engines/text`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/text/dummy-data`.

## Related Tools & Documents
- **Related Tools**: Text Studio (`text.studio`, `#/tools/text/studio`), Text Analyzer (`text.analyzer`, `#/tools/text/analyzer`), Case Converter (`text.case-converter`, `#/tools/text/case-converter`), Diff (`text.diff`, `#/tools/text/diff`), Find & Replace (`text.find-replace`, `#/tools/text/find-replace`), Code Formatter (`text.formatter`, `#/tools/text/formatter`), Line Tools (`text.line-tools`, `#/tools/text/line-tools`), Read Aloud (`text.read-aloud`, `#/tools/text/read-aloud`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
