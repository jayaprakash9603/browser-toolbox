---
document_id: tool_web_link_checker
document_type: tool_documentation
module: web
tool: web.link-checker
tool_name: Broken Link Checker
category: web
subcategory: web
route: /tools/web/link-checker
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/web/registry.ts
  - src/tools/web/link-checker/Tool.tsx
  - src/tools/web/link-checker/DiscoverProgress.tsx
  - src/tools/web/link-checker/ExportMenu.tsx
  - src/tools/web/link-checker/FilterChips.tsx
  - src/tools/web/link-checker/ResultList.tsx
  - src/tools/web/link-checker/ResultRow.tsx
  - src/tools/web/link-checker/ScanHero.tsx
  - src/tools/web/link-checker/ScanProgress.tsx
  - src/tools/web/link-checker/SettingsPanel.tsx
  - src/tools/web/link-checker/SiteCrawlPanel.tsx
  - src/tools/web/link-checker/SummaryPanel.tsx
  - src/tools/web/link-checker/crawlService.ts
  - src/tools/web/link-checker/crawlSettings.ts
  - src/chrome/background/web/linkChecker.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Broken Link Checker (`web.link-checker`)

## Tool Identity
- **Tool ID**: `web.link-checker`
- **Tool Name**: Broken Link Checker
- **Category**: Web (`web`)
- **Home Workbench (UI label on `#/`)**: **Web & Security** (`web-security`)
- **Route**: `#/tools/web/link-checker`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/web/link-checker/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Member tab "Broken Links" inside workspace `web.toolkit` (views: URL Builder [`web.url-toolkit`], Link Analysis [`web.link-toolkit`], Broken Links [`web.link-checker`], Redirects [`web.redirect-tracer`], UTM Builder [`web.utm-builder`])
- **Search Keywords & Aliases**: link status, dead links, broken links, 404, link checker, checkbot

## What It Does & Functionality
Check HTTP status of links on the current page.

- **Supported Formats & Outputs**: JSON, CSV, Excel (XLSX), Markdown, Clipboard copy, SVG
- **Extension Capabilities**: `SIDE_PANEL`, `CONTENT_SCRIPT`, `PAGE_ACCESS`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Broken Link Checker** via scroll Home (`#/`) to the **Web & Security** workbench; or the **Broken Links** tab inside the **Web Toolkit** workspace (`#/tools/web/toolkit`); or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Broken Link Checker`, `link status`, `dead links`, `broken links`, `404`); or the direct tool route `#/tools/web/link-checker`; or **All Tools** (`#/tools`) and filter by **Web** (prefer this over raw category hash URLs).
3. Make sure your active browser tab is a normal `http://` or `https://` web page. If the **Site Access Bar** appears at the top of the tool, click **Grant access** so the extension can read or interact with the active page.
4. Copy or export your output using the supported formats: JSON, CSV, Excel (XLSX), Markdown, Clipboard copy, SVG.

### Deep-Link Command Palette Shortcuts
- **Check links** -> `#/tools/web/link-checker?`

## Frontend Implementation
- **Files in Tool Directory (18, ~2942 LOC)**: `src/tools/web/link-checker/DiscoverProgress.tsx`, `src/tools/web/link-checker/ExportMenu.tsx`, `src/tools/web/link-checker/FilterChips.tsx`, `src/tools/web/link-checker/ResultList.tsx`, `src/tools/web/link-checker/ResultRow.tsx`, `src/tools/web/link-checker/ScanHero.tsx`, `src/tools/web/link-checker/ScanProgress.tsx`, `src/tools/web/link-checker/SettingsPanel.tsx`, `src/tools/web/link-checker/SiteCrawlPanel.tsx`, `src/tools/web/link-checker/SummaryPanel.tsx`, `src/tools/web/link-checker/Tool.tsx`, `src/tools/web/link-checker/crawlService.ts`, `src/tools/web/link-checker/crawlSettings.ts`, `src/tools/web/link-checker/i18n.ts`, `src/tools/web/link-checker/meta.ts` (+3 more)
- **UI Patterns Detected**: search/filter, sorting, loading state, empty state, error state
- **Core Dependencies**: `@/core/engines/htmlArchive`, `@/core/engines/htmlArchive/crawl`, `@/core/engines/linkChecker/check`, `@/core/engines/linkChecker/discover`, `@/core/engines/linkChecker/report`, `@/core/engines/links/graph`, `@/core/engines/links/pageLinks`, `@/core/messaging`, `@/core/messaging/types`, `@/core/permissions/siteAccess`

## Backend & Extension Messaging
- **Extension Messages Dispatched**: `CHECK_HTTP_URLS`, `CLEAR_PAGE_LINK_MARKS`, `CRAWL_SITE_FOR_LINKS`, `GET_PAGE_LINKS`, `LOCATE_PAGE_LINK`, `MARK_PAGE_LINKS`, `PAUSE_LINK_CRAWL`, `STOP_LINK_CRAWL`
- **Background / Content Handlers**: `src/chrome/background/web/linkChecker.ts`
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- **Site Access**: Requires active tab origin permission (`optional_host_permissions: <all_urls>`); cannot operate on `chrome://` or browser extension store pages.
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot inspect page**: Ensure the active tab is an `http://` or `https://` page, click **Grant access** in `SiteAccessBar`, and reload the page.
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/web/link-checker`.

## Related Tools & Documents
- **Related Tools**: URL Toolkit (`web.url-toolkit`, `#/tools/web/url-toolkit`), Link Toolkit (`web.link-toolkit`, `#/tools/web/link-toolkit`), Redirect Checker (`web.redirect-tracer`, `#/tools/web/redirect-tracer`), UTM Campaign Builder (`web.utm-builder`, `#/tools/web/utm-builder`), Copy as Markdown (`web.copy-markdown`, `#/tools/web/copy-markdown`), HTML Bundle Downloader (`web.html-bundle`, `#/tools/web/html-bundle`), Image Links (`web.image-links`, `#/tools/web/image-links`), Page Information (`web.page-info`, `#/tools/web/page-info`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
