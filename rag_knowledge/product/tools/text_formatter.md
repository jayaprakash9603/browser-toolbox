---
document_id: tool_text_formatter
document_type: tool_documentation
module: text
tool: text.formatter
tool_name: Code Formatter
category: text
subcategory: clipboard-text
route: /tools/text/formatter
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/text/registry.ts
  - src/tools/text/text-formatter/Tool.tsx
  - src/tools/text/text-formatter/FormatLanguageSelect.tsx
  - src/tools/text/text-formatter/formatters/css/formatter.ts
  - src/tools/text/text-formatter/formatters/html/formatter.ts
  - src/tools/text/text-formatter/formatters/javascript/formatter.ts
  - src/tools/text/text-formatter/formatters/json/formatter.ts
  - src/tools/text/text-formatter/formatters/markdown/formatter.ts
  - src/tools/text/text-formatter/formatters/plain-text/formatter.ts
  - src/tools/text/text-formatter/formatters/registry.ts
  - src/tools/text/text-formatter/formatters/types.ts
  - src/tools/text/text-formatter/formatters/typescript/formatter.ts
  - src/tools/text/text-formatter/formatters/xml/formatter.ts
  - src/tools/text/text-formatter/logic.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Code Formatter (`text.formatter`)

## Tool Identity
- **Tool ID**: `text.formatter`
- **Tool Name**: Code Formatter
- **Category**: Text (`text`)
- **Home Workbench (UI label on `#/`)**: **Develop & QA** (`develop-qa`)
- **Route**: `#/tools/text/formatter` (legacy redirects: `#/tools/text/markdown-formatter`, `#/tools/text/html-formatter`, `#/tools/text/css-formatter`, `#/tools/text/javascript-formatter`)
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/text/text-formatter/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: prettier, beautifier, minifier, pretty print, code formatter, format, beautify, minify, javascript, typescript, html, xml, css, markdown, text

## What It Does & Functionality
Format and minify JavaScript, TypeScript, HTML, XML, CSS and Markdown (use JSON Toolkit for JSON).

- **Supported Formats & Outputs**: CSS, HTML, SVG, JSON, Markdown, XML
- **Extension Capabilities**: `SIDE_PANEL`, `CONTEXT_MENU`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Code Formatter** via scroll Home (`#/`) to the **Develop & QA** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Code Formatter`, `prettier`, `beautifier`, `format`, `beautify`); or the direct tool route `#/tools/text/formatter`; or **All Tools** (`#/tools`) and filter by **Text** (prefer this over raw category hash URLs).
3. Copy or export your output using the supported formats: CSS, HTML, SVG, JSON, Markdown, XML.

## Frontend Implementation
- **Files in Tool Directory (13, ~542 LOC)**: `src/tools/text/text-formatter/FormatLanguageSelect.tsx`, `src/tools/text/text-formatter/Tool.tsx`, `src/tools/text/text-formatter/formatters/css/formatter.ts`, `src/tools/text/text-formatter/formatters/html/formatter.ts`, `src/tools/text/text-formatter/formatters/javascript/formatter.ts`, `src/tools/text/text-formatter/formatters/json/formatter.ts`, `src/tools/text/text-formatter/formatters/markdown/formatter.ts`, `src/tools/text/text-formatter/formatters/plain-text/formatter.ts`, `src/tools/text/text-formatter/formatters/registry.ts`, `src/tools/text/text-formatter/formatters/types.ts`, `src/tools/text/text-formatter/formatters/typescript/formatter.ts`, `src/tools/text/text-formatter/formatters/xml/formatter.ts`, `src/tools/text/text-formatter/logic.ts`
- **UI Patterns Detected**: search/filter, error state
- **Core Dependencies**: `@/core/errors`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/text/formatter`.

## Related Tools & Documents
- **Related Tools**: Text Analyzer (`text.analyzer`, `#/tools/text/analyzer`), Case Converter (`text.case-converter`, `#/tools/text/case-converter`), Diff (`text.diff`, `#/tools/text/diff`), Dummy Data (`text.dummy-data`, `#/tools/text/dummy-data`), Find & Replace (`text.find-replace`, `#/tools/text/find-replace`), Line Tools (`text.line-tools`, `#/tools/text/line-tools`), Read Aloud (`text.read-aloud`, `#/tools/text/read-aloud`), Text Studio (`text.studio`, `#/tools/text/studio`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
