---
document_id: tool_web_redirect_tracer
document_type: tool_documentation
module: web
tool: web.redirect-tracer
tool_name: Redirect Checker
category: web
subcategory: web
route: /tools/web/redirect-tracer
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/web/registry.ts
  - src/tools/web/redirect-tracer/Tool.tsx
  - src/tools/web/redirect-tracer/ChainCard.tsx
  - src/tools/web/redirect-tracer/SummaryStrip.tsx
  - src/tools/web/redirect-tracer/i18n.ts
  - src/tools/web/redirect-tracer/layout.ts
  - src/tools/web/redirect-tracer/useRedirectScan.ts
  - src/chrome/background/web/linkChecker.ts
  - src/chrome/background/web/redirectTracer.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Redirect Checker (`web.redirect-tracer`)

## Tool Identity
- **Tool ID**: `web.redirect-tracer`
- **Tool Name**: Redirect Checker
- **Category**: Web (`web`)
- **Home Workbench (UI label on `#/`)**: **Web & Security** (`web-security`)
- **Route**: `#/tools/web/redirect-tracer`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/web/redirect-tracer/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Member tab "Redirects" inside workspace `web.toolkit` (views: URL Builder [`web.url-toolkit`], Link Analysis [`web.link-toolkit`], Broken Links [`web.link-checker`], Redirects [`web.redirect-tracer`], UTM Builder [`web.utm-builder`])
- **Search Keywords & Aliases**: redirect path, redirect checker, redirect tracer, redirect, 301, 302, 307, 308, hop, redirect path, canonical, crawl

## What It Does & Functionality
Trace 301/302 chains for a URL and crawl the page to find links that redirect.

- **Extension Capabilities**: `SIDE_PANEL`, `CONTENT_SCRIPT`, `PAGE_ACCESS`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Redirect Checker** via scroll Home (`#/`) to the **Web & Security** workbench; or the **Redirects** tab inside the **Web Toolkit** workspace (`#/tools/web/toolkit`); or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Redirect Checker`, `redirect path`, `redirect checker`, `redirect`, `301`); or the direct tool route `#/tools/web/redirect-tracer`; or **All Tools** (`#/tools`) and filter by **Web** (prefer this over raw category hash URLs).
3. Make sure your active browser tab is a normal `http://` or `https://` web page. If the **Site Access Bar** appears at the top of the tool, click **Grant access** so the extension can read or interact with the active page.

### Deep-Link Command Palette Shortcuts
- **Scan redirects** -> `#/tools/web/redirect-tracer?`

## Frontend Implementation
- **Files in Tool Directory (6, ~991 LOC)**: `src/tools/web/redirect-tracer/ChainCard.tsx`, `src/tools/web/redirect-tracer/SummaryStrip.tsx`, `src/tools/web/redirect-tracer/Tool.tsx`, `src/tools/web/redirect-tracer/i18n.ts`, `src/tools/web/redirect-tracer/layout.ts`, `src/tools/web/redirect-tracer/useRedirectScan.ts`
- **UI Patterns Detected**: search/filter, loading state, empty state
- **Core Dependencies**: `@/core/engines/linkChecker/check`, `@/core/engines/linkChecker/report`, `@/core/engines/links/pageLinks`, `@/core/engines/redirects/chain`, `@/core/engines/redirects/targets`, `@/core/messaging`, `@/core/permissions/siteAccess`, `@/core/web/redirectTrace`

## Backend & Extension Messaging
- **Extension Messages Dispatched**: `GET_PAGE_LINKS`, `LOCATE_PAGE_LINK`, `REDIRECT_TRACE_GET`, `TRACE_HTTP_REDIRECTS`
- **Background / Content Handlers**: `src/chrome/background/web/linkChecker.ts`, `src/chrome/background/web/redirectTracer.ts`
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- **Site Access**: Requires active tab origin permission (`optional_host_permissions: <all_urls>`); cannot operate on `chrome://` or browser extension store pages.
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot inspect page**: Ensure the active tab is an `http://` or `https://` page, click **Grant access** in `SiteAccessBar`, and reload the page.
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/web/redirect-tracer`.

## Related Tools & Documents
- **Related Tools**: URL Toolkit (`web.url-toolkit`, `#/tools/web/url-toolkit`), Link Toolkit (`web.link-toolkit`, `#/tools/web/link-toolkit`), Broken Link Checker (`web.link-checker`, `#/tools/web/link-checker`), UTM Campaign Builder (`web.utm-builder`, `#/tools/web/utm-builder`), Copy as Markdown (`web.copy-markdown`, `#/tools/web/copy-markdown`), HTML Bundle Downloader (`web.html-bundle`, `#/tools/web/html-bundle`), Image Links (`web.image-links`, `#/tools/web/image-links`), Page Information (`web.page-info`, `#/tools/web/page-info`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
