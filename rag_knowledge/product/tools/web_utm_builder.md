---
document_id: tool_web_utm_builder
document_type: tool_documentation
module: web
tool: web.utm-builder
tool_name: UTM Campaign Builder
category: web
subcategory: web
route: /tools/web/utm-builder
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/web/registry.ts
  - src/tools/web/utm-builder/Tool.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# UTM Campaign Builder (`web.utm-builder`)

## Tool Identity
- **Tool ID**: `web.utm-builder`
- **Tool Name**: UTM Campaign Builder
- **Category**: Web (`web`)
- **Home Workbench (UI label on `#/`)**: **Web & Security** (`web-security`)
- **Route**: `#/tools/web/utm-builder`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/web/utm-builder/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Member tab "UTM Builder" inside workspace `web.toolkit` (views: URL Builder [`web.url-toolkit`], Link Analysis [`web.link-toolkit`], Broken Links [`web.link-checker`], Redirects [`web.redirect-tracer`], UTM Builder [`web.utm-builder`])
- **Search Keywords & Aliases**: utm builder, campaign url, utm, campaign, marketing, qr, tracking url

## What It Does & Functionality
Build campaign URLs with UTM parameters and QR preview.

- **Extension Capabilities**: `SIDE_PANEL`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **UTM Campaign Builder** via scroll Home (`#/`) to the **Web & Security** workbench; or the **UTM Builder** tab inside the **Web Toolkit** workspace (`#/tools/web/toolkit`); or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `UTM Campaign Builder`, `utm builder`, `campaign url`, `utm`, `campaign`); or the direct tool route `#/tools/web/utm-builder`; or **All Tools** (`#/tools`) and filter by **Web** (prefer this over raw category hash URLs).
3. Provide or paste your input into the available controls (e.g., "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content").

### Deep-Link Command Palette Shortcuts
- **UTM builder** -> `#/tools/web/utm-builder?`

## Frontend Implementation
- **Files in Tool Directory (1, ~61 LOC)**: `src/tools/web/utm-builder/Tool.tsx`
- **Inputs / Form Controls**: utm_source, utm_medium, utm_campaign, utm_term, utm_content

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/web/utm-builder`.

## Related Tools & Documents
- **Related Tools**: URL Toolkit (`web.url-toolkit`, `#/tools/web/url-toolkit`), Link Toolkit (`web.link-toolkit`, `#/tools/web/link-toolkit`), Broken Link Checker (`web.link-checker`, `#/tools/web/link-checker`), Redirect Checker (`web.redirect-tracer`, `#/tools/web/redirect-tracer`), Copy as Markdown (`web.copy-markdown`, `#/tools/web/copy-markdown`), HTML Bundle Downloader (`web.html-bundle`, `#/tools/web/html-bundle`), Image Links (`web.image-links`, `#/tools/web/image-links`), Page Information (`web.page-info`, `#/tools/web/page-info`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
