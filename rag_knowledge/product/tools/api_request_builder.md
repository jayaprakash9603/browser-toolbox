---
document_id: tool_api_request_builder
document_type: tool_documentation
module: api
tool: api.request-builder
tool_name: API Request Builder
category: api
subcategory: api
route: /tools/api/request-builder
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/api/registry.ts
  - src/tools/api/request-builder/Tool.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# API Request Builder (`api.request-builder`)

## Tool Identity
- **Tool ID**: `api.request-builder`
- **Tool Name**: API Request Builder
- **Category**: API & HTTP (`api`)
- **Home Workbench (UI label on `#/`)**: **Develop & QA** (`develop-qa`)
- **Route**: `#/tools/api/request-builder` (legacy redirects: `#/tools/qa/api-request-builder`)
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/api/request-builder/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: api client, http client, rest client, request builder, postman, api, http, request, rest, client, endpoint, response, history

## What It Does & Functionality
Full-featured HTTP & REST API client embedded in One Panel (powered by the local `postman-lite` host) with request tabs, headers/auth/body editors, collections, environments, and response inspection.

**Problem Solved**: Allows testing REST endpoints directly inside the browser side panel without switching to a separate desktop HTTP client.

- **Extension Capabilities**: `SIDE_PANEL`, `COMMAND`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **API Request Builder** from the **Develop & QA** Home section, Command Palette (`Ctrl+K` -> `API Request Builder` / `postman` / `http`), or route `#/tools/api/request-builder` (legacy route `#/tools/qa/api-request-builder` also redirects here).
2. Select an HTTP method (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`), enter a target URL, configure query params, headers, auth, or JSON/form body, and click **Send**.
3. Inspect status code, timing, response headers, and formatted response body, and save requests to local collections stored via `apiClientStorage.ts`.

### Deep-Link Command Palette Shortcuts
- **New HTTP request** -> `#/tools/api/request-builder?`

## Frontend Implementation
- **Files in Tool Directory (1, ~63 LOC)**: `src/tools/api/request-builder/Tool.tsx`
- **Feature Dependencies**: `@/features/api-client/ToolboxApiClient`, `@/features/api-client/apiClientHostChrome`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- **Optional Permissions**: `optional HTTP(S) host access`

### Known Limitations & Implementation Status
- Cross-origin requests rely on extension fetch / host permissions; restricted browser headers may be controlled by Chromium.

## Troubleshooting
- **CORS or network error on external API**: Ensure the extension has host permission for the target origin and check whether the target server is reachable from your browser.

## Related Tools & Documents
- **Related Tools**: HTTP Interceptor (`api.http-interceptor`, `#/tools/api/http-interceptor`)
- **Related Knowledge Docs**: `product/tools/api_http_interceptor.md`, `product/navigation.md`
