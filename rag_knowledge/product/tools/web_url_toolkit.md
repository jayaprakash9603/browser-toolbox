---
document_id: tool_web_url_toolkit
document_type: tool_documentation
module: web
tool: web.url-toolkit
tool_name: URL Toolkit
category: web
subcategory: web
route: /tools/web/url-toolkit
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/web/registry.ts
  - src/tools/web/url-toolkit/Tool.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# URL Toolkit (`web.url-toolkit`)

## Tool Identity
- **Tool ID**: `web.url-toolkit`
- **Tool Name**: URL Toolkit
- **Category**: Web (`web`)
- **Home Workbench (UI label on `#/`)**: **Web & Security** (`web-security`)
- **Route**: `#/tools/web/url-toolkit`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/web/url-toolkit/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Member tab "URL Builder" inside workspace `web.toolkit` (views: URL Builder [`web.url-toolkit`], Link Analysis [`web.link-toolkit`], Broken Links [`web.link-checker`], Redirects [`web.redirect-tracer`], UTM Builder [`web.utm-builder`])
- **Search Keywords & Aliases**: url parser, url encoder, query string, url decoder, utm remover, clean url, url, parse, encode, decode, query, params, clean, utm

## What It Does & Functionality
Parse, encode, decode and clean URLs with a query-param editor.

- **Sub-Views / Tabs (3)**: parse (`parse`), encode (`encode`), clean (`clean`)
- **Extension Capabilities**: `SIDE_PANEL`, `CONTEXT_MENU`, `COMMAND`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **URL Toolkit** via scroll Home (`#/`) to the **Web & Security** workbench; or the **URL Builder** tab inside the **Web Toolkit** workspace (`#/tools/web/toolkit`); or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `URL Toolkit`, `url parser`, `url encoder`, `url`, `parse`); or the direct tool route `#/tools/web/url-toolkit`; or **All Tools** (`#/tools`) and filter by **Web** (prefer this over raw category hash URLs).
3. Choose a mode or sub-view using the tool tabs: **parse** (`?tab=parse`), **encode** (`?tab=encode`), **clean** (`?tab=clean`).

### Deep-Link Command Palette Shortcuts
- **Parse** -> `#/tools/web/url-toolkit?tab=parse`
- **Encode** -> `#/tools/web/url-toolkit?tab=encode`
- **Clean** -> `#/tools/web/url-toolkit?tab=clean`

## Frontend Implementation
- **Files in Tool Directory (1, ~230 LOC)**: `src/tools/web/url-toolkit/Tool.tsx`
- **Core Dependencies**: `@/core/engines/url`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/web/url-toolkit`.

## Related Tools & Documents
- **Related Tools**: Link Toolkit (`web.link-toolkit`, `#/tools/web/link-toolkit`), Broken Link Checker (`web.link-checker`, `#/tools/web/link-checker`), Redirect Checker (`web.redirect-tracer`, `#/tools/web/redirect-tracer`), UTM Campaign Builder (`web.utm-builder`, `#/tools/web/utm-builder`), Copy as Markdown (`web.copy-markdown`, `#/tools/web/copy-markdown`), HTML Bundle Downloader (`web.html-bundle`, `#/tools/web/html-bundle`), Image Links (`web.image-links`, `#/tools/web/image-links`), Page Information (`web.page-info`, `#/tools/web/page-info`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
