---
document_id: tool_developer_sql_toolkit
document_type: tool_documentation
module: developer
tool: developer.sql-toolkit
tool_name: SQL Toolkit
category: developer
subcategory: developer
route: /tools/developer/sql-toolkit
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/developer/registry.ts
  - src/tools/developer/sql-toolkit/Tool.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# SQL Toolkit (`developer.sql-toolkit`)

## Tool Identity
- **Tool ID**: `developer.sql-toolkit`
- **Tool Name**: SQL Toolkit
- **Category**: Developer (`developer`)
- **Home Workbench (UI label on `#/`)**: **Develop & QA** (`develop-qa`)
- **Route**: `#/tools/developer/sql-toolkit`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/developer/sql-toolkit/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Member tab "SQL" inside workspace `developer.formatter-studio` (views: Detect [`developer.formatter-studio`], JSON [`developer.json-toolkit`], XML [`developer.xml-toolkit`], YAML [`developer.yaml-toolkit`], SQL [`developer.sql-toolkit`], Regex [`developer.regex-toolkit`], UUID [`developer.id-toolkit`])
- **Search Keywords & Aliases**: sql formatter, sql beautifier, sql minifier, query formatter, sql, format, minify, query, dialect, database

## What It Does & Functionality
Format and minify SQL across dialects.

- **Sub-Views / Tabs (2)**: format (`format`), minify (`minify`)
- **Supported Formats & Outputs**: SQL
- **Extension Capabilities**: `SIDE_PANEL`, `CONTEXT_MENU`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **SQL Toolkit** via scroll Home (`#/`) to the **Develop & QA** workbench; or the **SQL** tab inside the **Developer Formatter Studio** workspace (`#/tools/developer/formatter-studio`); or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `SQL Toolkit`, `sql formatter`, `sql beautifier`, `sql`, `format`); or the direct tool route `#/tools/developer/sql-toolkit`; or **All Tools** (`#/tools`) and filter by **Developer** (prefer this over raw category hash URLs).
3. Choose a mode or sub-view using the tool tabs: **format** (`?tab=format`), **minify** (`?tab=minify`).
4. Copy or export your output using the supported formats: SQL.

### Deep-Link Command Palette Shortcuts
- **Format** -> `#/tools/developer/sql-toolkit?tab=format`
- **Minify** -> `#/tools/developer/sql-toolkit?tab=minify`

## Frontend Implementation
- **Files in Tool Directory (1, ~102 LOC)**: `src/tools/developer/sql-toolkit/Tool.tsx`
- **Core Dependencies**: `@/core/engines/sql`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/developer/sql-toolkit`.

## Related Tools & Documents
- **Related Tools**: Developer Formatter Studio (`developer.formatter-studio`, `#/tools/developer/formatter-studio`), JSON Toolkit (`developer.json-toolkit`, `#/tools/developer/json-toolkit`), XML Toolkit (`developer.xml-toolkit`, `#/tools/developer/xml-toolkit`), YAML Toolkit (`developer.yaml-toolkit`, `#/tools/developer/yaml-toolkit`), Regex Toolkit (`developer.regex-toolkit`, `#/tools/developer/regex-toolkit`), UUID / ID Toolkit (`developer.id-toolkit`, `#/tools/developer/id-toolkit`), React DevTools (`developer.react-devtools`, `#/tools/developer/react-devtools`), Timestamp Toolkit (`developer.timestamp-toolkit`, `#/tools/developer/timestamp-toolkit`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
