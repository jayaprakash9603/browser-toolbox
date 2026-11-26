---
document_id: tool_developer_regex_toolkit
document_type: tool_documentation
module: developer
tool: developer.regex-toolkit
tool_name: Regex Toolkit
category: developer
subcategory: developer
route: /tools/developer/regex-toolkit
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/developer/registry.ts
  - src/tools/developer/regex-toolkit/Tool.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Regex Toolkit (`developer.regex-toolkit`)

## Tool Identity
- **Tool ID**: `developer.regex-toolkit`
- **Tool Name**: Regex Toolkit
- **Category**: Developer (`developer`)
- **Home Workbench (UI label on `#/`)**: **Develop & QA** (`develop-qa`)
- **Route**: `#/tools/developer/regex-toolkit`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/developer/regex-toolkit/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Member tab "Regex" inside workspace `developer.formatter-studio` (views: Detect [`developer.formatter-studio`], JSON [`developer.json-toolkit`], XML [`developer.xml-toolkit`], YAML [`developer.yaml-toolkit`], SQL [`developer.sql-toolkit`], Regex [`developer.regex-toolkit`], UUID [`developer.id-toolkit`])
- **Search Keywords & Aliases**: regex tester, regular expression, regex101, regex replace, regex patterns, regex, regexp, pattern, match, replace, groups, test

## What It Does & Functionality
Test, replace and explain regular expressions with a pattern library.

- **Sub-Views / Tabs (3)**: test (`test`), replace (`replace`), library (`library`)
- **Extension Capabilities**: `SIDE_PANEL`, `CONTEXT_MENU`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Regex Toolkit** via scroll Home (`#/`) to the **Develop & QA** workbench; or the **Regex** tab inside the **Developer Formatter Studio** workspace (`#/tools/developer/formatter-studio`); or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Regex Toolkit`, `regex tester`, `regular expression`, `regex`, `regexp`); or the direct tool route `#/tools/developer/regex-toolkit`; or **All Tools** (`#/tools`) and filter by **Developer** (prefer this over raw category hash URLs).
3. Choose a mode or sub-view using the tool tabs: **test** (`?tab=test`), **replace** (`?tab=replace`), **library** (`?tab=library`).

### Deep-Link Command Palette Shortcuts
- **Test** -> `#/tools/developer/regex-toolkit?tab=test`
- **Replace** -> `#/tools/developer/regex-toolkit?tab=replace`
- **Library** -> `#/tools/developer/regex-toolkit?tab=library`

## Frontend Implementation
- **Files in Tool Directory (1, ~196 LOC)**: `src/tools/developer/regex-toolkit/Tool.tsx`
- **UI Patterns Detected**: empty state, error state
- **Core Dependencies**: `@/core/engines/regex`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/developer/regex-toolkit`.

## Related Tools & Documents
- **Related Tools**: Developer Formatter Studio (`developer.formatter-studio`, `#/tools/developer/formatter-studio`), JSON Toolkit (`developer.json-toolkit`, `#/tools/developer/json-toolkit`), XML Toolkit (`developer.xml-toolkit`, `#/tools/developer/xml-toolkit`), YAML Toolkit (`developer.yaml-toolkit`, `#/tools/developer/yaml-toolkit`), SQL Toolkit (`developer.sql-toolkit`, `#/tools/developer/sql-toolkit`), UUID / ID Toolkit (`developer.id-toolkit`, `#/tools/developer/id-toolkit`), React DevTools (`developer.react-devtools`, `#/tools/developer/react-devtools`), Timestamp Toolkit (`developer.timestamp-toolkit`, `#/tools/developer/timestamp-toolkit`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
