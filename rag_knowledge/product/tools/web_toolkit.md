---
document_id: tool_web_toolkit
document_type: tool_documentation
module: web
tool: web.toolkit
tool_name: Web Toolkit
category: web
subcategory: web
route: /tools/web/toolkit
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/web/registry.ts
  - src/tools/web/web-toolkit/Tool.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Web Toolkit (`web.toolkit`)

## Tool Identity
- **Tool ID**: `web.toolkit`
- **Tool Name**: Web Toolkit
- **Category**: Web (`web`)
- **Home Workbench (UI label on `#/`)**: **Web & Security** (`web-security`)
- **Route**: `#/tools/web/toolkit`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/web/web-toolkit/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Hub for workspace `web.toolkit` (views: URL Builder [`web.url-toolkit`], Link Analysis [`web.link-toolkit`], Broken Links [`web.link-checker`], Redirects [`web.redirect-tracer`], UTM Builder [`web.utm-builder`])
- **Search Keywords & Aliases**: web tools, link tools, url tools, web, url, link, redirect, utm, broken links, campaign

## What It Does & Functionality
URLs, links, broken-link checks, redirect tracing and UTM campaign links in one workspace.

- **Extension Capabilities**: `SIDE_PANEL`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Web Toolkit** via scroll Home (`#/`) to the **Web & Security** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Web Toolkit`, `web tools`, `link tools`, `web`, `url`); or the direct tool route `#/tools/web/toolkit`; or **All Tools** (`#/tools`) and filter by **Web** (prefer this over raw category hash URLs).

## Frontend Implementation
- **Files in Tool Directory (1, ~14 LOC)**: `src/tools/web/web-toolkit/Tool.tsx`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/web/toolkit`.

## Related Tools & Documents
- **Related Tools**: URL Toolkit (`web.url-toolkit`, `#/tools/web/url-toolkit`), Link Toolkit (`web.link-toolkit`, `#/tools/web/link-toolkit`), Broken Link Checker (`web.link-checker`, `#/tools/web/link-checker`), Redirect Checker (`web.redirect-tracer`, `#/tools/web/redirect-tracer`), UTM Campaign Builder (`web.utm-builder`, `#/tools/web/utm-builder`), Copy as Markdown (`web.copy-markdown`, `#/tools/web/copy-markdown`), HTML Bundle Downloader (`web.html-bundle`, `#/tools/web/html-bundle`), Image Links (`web.image-links`, `#/tools/web/image-links`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
