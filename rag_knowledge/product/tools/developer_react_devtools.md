---
document_id: tool_developer_react_devtools
document_type: tool_documentation
module: developer
tool: developer.react-devtools
tool_name: React DevTools
category: developer
subcategory: developer
route: /tools/developer/react-devtools
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/developer/registry.ts
  - src/tools/developer/react-devtools/Tool.tsx
  - src/tools/developer/react-devtools/i18n.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# React DevTools (`developer.react-devtools`)

## Tool Identity
- **Tool ID**: `developer.react-devtools`
- **Tool Name**: React DevTools
- **Category**: Developer (`developer`)
- **Home Workbench (UI label on `#/`)**: **Develop & QA** (`develop-qa`)
- **Route**: `#/tools/developer/react-devtools`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/developer/react-devtools/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: react developer tools, react inspector, react profiler, react, devtools, components, profiler, debug, inspect, hooks

## What It Does & Functionality
Inspect and profile React apps from Chrome DevTools with toolbox styling.

- **Supported Formats & Outputs**: JSON
- **Extension Capabilities**: `SIDE_PANEL`, `DEVTOOLS`, `PAGE_ACCESS`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **React DevTools** via scroll Home (`#/`) to the **Develop & QA** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `React DevTools`, `react developer tools`, `react inspector`, `react`, `devtools`); or the direct tool route `#/tools/developer/react-devtools`; or **All Tools** (`#/tools`) and filter by **Developer** (prefer this over raw category hash URLs).
3. Make sure your active browser tab is a normal `http://` or `https://` web page. If the **Site Access Bar** appears at the top of the tool, click **Grant access** so the extension can read or interact with the active page.
4. Copy or export your output using the supported formats: JSON.

## Frontend Implementation
- **Files in Tool Directory (2, ~104 LOC)**: `src/tools/developer/react-devtools/Tool.tsx`, `src/tools/developer/react-devtools/i18n.ts`
- **Core Dependencies**: `@/core/reactDevtools/constants`
- **Feature Dependencies**: `@/features/developer/useReactDevtoolsSettings`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- **Site Access**: Requires active tab origin permission (`optional_host_permissions: <all_urls>`); cannot operate on `chrome://` or browser extension store pages.
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot inspect page**: Ensure the active tab is an `http://` or `https://` page, click **Grant access** in `SiteAccessBar`, and reload the page.
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/developer/react-devtools`.

## Related Tools & Documents
- **Related Tools**: Developer Formatter Studio (`developer.formatter-studio`, `#/tools/developer/formatter-studio`), UUID / ID Toolkit (`developer.id-toolkit`, `#/tools/developer/id-toolkit`), JSON Toolkit (`developer.json-toolkit`, `#/tools/developer/json-toolkit`), Regex Toolkit (`developer.regex-toolkit`, `#/tools/developer/regex-toolkit`), SQL Toolkit (`developer.sql-toolkit`, `#/tools/developer/sql-toolkit`), Timestamp Toolkit (`developer.timestamp-toolkit`, `#/tools/developer/timestamp-toolkit`), XML Toolkit (`developer.xml-toolkit`, `#/tools/developer/xml-toolkit`), YAML Toolkit (`developer.yaml-toolkit`, `#/tools/developer/yaml-toolkit`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
