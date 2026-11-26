---
document_id: tool_api_http_interceptor
document_type: tool_documentation
module: api
tool: api.http-interceptor
tool_name: HTTP Interceptor
category: api
subcategory: api
route: /tools/api/http-interceptor
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/api/registry.ts
  - src/tools/api/http-interceptor/Tool.tsx
  - src/tools/api/http-interceptor/CaptureStatusBar.tsx
  - src/tools/api/http-interceptor/CollectionsTab.tsx
  - src/tools/api/http-interceptor/ConfirmDestructiveDialog.tsx
  - src/tools/api/http-interceptor/CopyMenu.tsx
  - src/tools/api/http-interceptor/ExplorerTab.tsx
  - src/tools/api/http-interceptor/FinderTab.tsx
  - src/tools/api/http-interceptor/GraphqlPanel.tsx
  - src/tools/api/http-interceptor/JsonTree.tsx
  - src/tools/api/http-interceptor/JsonViewer.tsx
  - src/tools/api/http-interceptor/KvEditor.tsx
  - src/tools/api/http-interceptor/LibraryTab.tsx
  - src/tools/api/http-interceptor/MethodBadge.tsx
  - src/chrome/background/interceptor/index.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# HTTP Interceptor (`api.http-interceptor`)

## Tool Identity
- **Tool ID**: `api.http-interceptor`
- **Tool Name**: HTTP Interceptor
- **Category**: API & HTTP (`api`)
- **Home Workbench (UI label on `#/`)**: **Develop & QA** (`develop-qa`)
- **Route**: `#/tools/api/http-interceptor`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/api/http-interceptor/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: http interceptor, requestly, mock api, modify headers, network log, requestly, interceptor, mock, redirect, headers, network, graphql, xhr, fetch

## What It Does & Functionality
Live HTTP(S) traffic interceptor, request/response modifier, API endpoint discoverer, and replay explorer working across the Side Panel and Chrome DevTools.

**Problem Solved**: Helps developers inspect, mock, modify, and replay browser network requests without configuring an external MITM proxy.

- **Sub-Views / Tabs (7)**: Rules (`rules`), Network (`network`), API Finder (`finder`), API Explorer (`explorer`), Collections (`collections`), Library (`library`), Settings (`settings`)
- **Supported Formats & Outputs**: JSON, Clipboard copy, XML, HTML, CSS, SVG
- **Extension Capabilities**: `SIDE_PANEL`, `DEVTOOLS`, `PAGE_ACCESS`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **HTTP Interceptor** from the **Develop & QA** Home section, Command Palette (`Ctrl+K` -> `HTTP Interceptor`), DevTools (`devtools.html`), or route `#/tools/api/http-interceptor`.
2. Enable capture for the active tab (granting Site Access / optional permissions when requested) to record live `fetch` and `XHR` traffic via `public/interceptor/scripts/`.
3. Define rewrite/mock rules, filter discovered endpoints, inspect headers/payloads, or replay requests.

### Deep-Link Command Palette Shortcuts
- **Rules** -> `#/tools/api/http-interceptor?tab=rules`
- **Network** -> `#/tools/api/http-interceptor?tab=network`
- **API Finder** -> `#/tools/api/http-interceptor?tab=finder`
- **API Explorer** -> `#/tools/api/http-interceptor?tab=explorer`
- **Collections** -> `#/tools/api/http-interceptor?tab=collections`
- **Library** -> `#/tools/api/http-interceptor?tab=library`
- **Settings** -> `#/tools/api/http-interceptor?tab=settings`

## Frontend Implementation
- **Files in Tool Directory (28, ~4611 LOC)**: `src/tools/api/http-interceptor/CaptureStatusBar.tsx`, `src/tools/api/http-interceptor/CollectionsTab.tsx`, `src/tools/api/http-interceptor/ConfirmDestructiveDialog.tsx`, `src/tools/api/http-interceptor/CopyMenu.tsx`, `src/tools/api/http-interceptor/ExplorerTab.tsx`, `src/tools/api/http-interceptor/FinderTab.tsx`, `src/tools/api/http-interceptor/GraphqlPanel.tsx`, `src/tools/api/http-interceptor/JsonTree.tsx`, `src/tools/api/http-interceptor/JsonViewer.tsx`, `src/tools/api/http-interceptor/KvEditor.tsx`, `src/tools/api/http-interceptor/LibraryTab.tsx`, `src/tools/api/http-interceptor/MethodBadge.tsx`, `src/tools/api/http-interceptor/NetworkInspector.tsx`, `src/tools/api/http-interceptor/NetworkTab.tsx`, `src/tools/api/http-interceptor/QuickRuleDialog.tsx` (+13 more)
- **UI Sections / Headings**: GraphQL
- **Primary Actions / Buttons**: Copy value, Save, Remove, Deep intercept, Close, Redirect to a different URL, Replace host, Replace part of URL, Delay request, Cancel request, Add query param, Remove all query params, Edit Response Body, Add header
- **Inputs / Form Controls**: https://api.example.com/v1/resource, Paste bearer token…, Username, Password, Header / param name, Value, Header, Filter, Destination URL, Host to replace
- **Dialogs / Drawers**: (Preview Mode)
- **UI Patterns Detected**: search/filter, sorting, table view, loading state, empty state, error state
- **Core Dependencies**: `@/core/constants`, `@/core/engines/api`, `@/core/engines/json`, `@/core/interceptor`, `@/core/interceptor/apiCollections`, `@/core/interceptor/apiExplorer`, `@/core/interceptor/apiFinder`, `@/core/interceptor/apiFinderTypes`, `@/core/interceptor/apiHistory`, `@/core/interceptor/captureStatus`, `@/core/interceptor/graphql`, `@/core/interceptor/importers/charles`
- **Feature Dependencies**: `@/features/interceptor/ApiWorkspaceContext`, `@/features/interceptor/curl`, `@/features/interceptor/hooks`, `@/features/interceptor/networkModel`, `@/features/interceptor/networkStatus`, `@/features/interceptor/openInRequestBuilder`, `@/features/interceptor/quickRules`, `@/features/interceptor/routes`

## Backend & Extension Messaging
- **Extension Messages Dispatched**: `INTERCEPTOR_SYNC`, `INTERCEPTOR_TEST_RULE`
- **Background / Content Handlers**: `src/chrome/background/interceptor/index.ts`
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- **Site Access**: Requires active tab origin permission (`optional_host_permissions: <all_urls>`); cannot operate on `chrome://` or browser extension store pages.

### Known Limitations & Implementation Status
- Requires content-script injection (`main.js` / `isolated.js`) and page access on the inspected tab.
- **Not for form filling**: HTTP Interceptor records and edits network traffic; it does **not** apply saved user profile values into HTML form fields. Use **Form Autofill** (`#/tools/productivity/form-autofill`) for that.
- There is **no** separate "Form Data" tool in One Panel — do not confuse with Form Autofill.

## Troubleshooting
- **No requests captured**: Grant Site Access for the active tab, enable capture, and reload the page so the main-world fetch/XHR hook attaches before requests fire.

## Related Tools & Documents
- **Related Tools**: API Request Builder (`api.request-builder`, `#/tools/api/request-builder`)
- **Related Knowledge Docs**: `product/tools/api_request_builder.md`, `product/integrations/chrome_extension_apis.md`
