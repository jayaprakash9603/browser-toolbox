---
document_id: tool_web_html_bundle
document_type: tool_documentation
module: web
tool: web.html-bundle
tool_name: HTML Bundle Downloader
category: web
subcategory: web
route: /tools/web/html-bundle
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/web/registry.ts
  - src/tools/web/html-bundle/Tool.tsx
  - src/tools/web/html-bundle/BundleHeader.tsx
  - src/tools/web/html-bundle/BundleProgress.tsx
  - src/tools/web/html-bundle/CrawlPanel.tsx
  - src/tools/web/html-bundle/LinkList.tsx
  - src/tools/web/html-bundle/crawlSettings.ts
  - src/tools/web/html-bundle/folderReader.ts
  - src/tools/web/html-bundle/i18n.ts
  - src/tools/web/html-bundle/service.ts
  - src/chrome/background/htmlBundleJob.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# HTML Bundle Downloader (`web.html-bundle`)

## Tool Identity
- **Tool ID**: `web.html-bundle`
- **Tool Name**: HTML Bundle Downloader
- **Category**: Web (`web`)
- **Home Workbench (UI label on `#/`)**: **Web & Security** (`web-security`)
- **Route**: `#/tools/web/html-bundle`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/web/html-bundle/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: save page, download html, html zip, cucumber report, report bundle, offline archive, html, download, zip, archive, cucumber, report, offline, bundle

## What It Does & Functionality
Download the current page and selected linked HTML reports as an offline ZIP with assets.

- **Supported Formats & Outputs**: HTML, Clipboard copy
- **Extension Capabilities**: `SIDE_PANEL`, `CONTENT_SCRIPT`, `PAGE_ACCESS`, `COMMAND`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **HTML Bundle Downloader** via scroll Home (`#/`) to the **Web & Security** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `HTML Bundle Downloader`, `save page`, `download html`, `html`, `download`); or the direct tool route `#/tools/web/html-bundle`; or **All Tools** (`#/tools`) and filter by **Web** (prefer this over raw category hash URLs).
3. Make sure your active browser tab is a normal `http://` or `https://` web page. If the **Site Access Bar** appears at the top of the tool, click **Grant access** so the extension can read or interact with the active page.
4. Copy or export your output using the supported formats: HTML, Clipboard copy.

### Deep-Link Command Palette Shortcuts
- **HTML only** -> `#/tools/web/html-bundle?focus=htmlOnly`
- **Same folder only** -> `#/tools/web/html-bundle?focus=sameFolderOnly`

## Frontend Implementation
- **Files in Tool Directory (9, ~2147 LOC)**: `src/tools/web/html-bundle/BundleHeader.tsx`, `src/tools/web/html-bundle/BundleProgress.tsx`, `src/tools/web/html-bundle/CrawlPanel.tsx`, `src/tools/web/html-bundle/LinkList.tsx`, `src/tools/web/html-bundle/Tool.tsx`, `src/tools/web/html-bundle/crawlSettings.ts`, `src/tools/web/html-bundle/folderReader.ts`, `src/tools/web/html-bundle/i18n.ts`, `src/tools/web/html-bundle/service.ts`
- **UI Patterns Detected**: search/filter, loading state, empty state, error state
- **Core Dependencies**: `@/core/engines/htmlArchive`, `@/core/engines/htmlArchive/crawl`, `@/core/htmlBundleJob`, `@/core/messaging/types`, `@/core/permissions/siteAccess`
- **Feature Dependencies**: `@/features/html-bundle-job/useHtmlBundleJob`

## Backend & Extension Messaging
- **Extension Messages Dispatched**: `CANCEL_HTML_BUNDLE_JOB`, `GET_PAGE_INFO`, `SCAN_HTML_BUNDLE`, `START_HTML_BUNDLE_JOB`, `STOP_HTML_BUNDLE_JOB`
- **Background / Content Handlers**: `src/chrome/background/htmlBundleJob.ts`
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- **Site Access**: Requires active tab origin permission (`optional_host_permissions: <all_urls>`); cannot operate on `chrome://` or browser extension store pages.
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot inspect page**: Ensure the active tab is an `http://` or `https://` page, click **Grant access** in `SiteAccessBar`, and reload the page.
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/web/html-bundle`.

## Related Tools & Documents
- **Related Tools**: Copy as Markdown (`web.copy-markdown`, `#/tools/web/copy-markdown`), Image Links (`web.image-links`, `#/tools/web/image-links`), Broken Link Checker (`web.link-checker`, `#/tools/web/link-checker`), Link Toolkit (`web.link-toolkit`, `#/tools/web/link-toolkit`), Page Information (`web.page-info`, `#/tools/web/page-info`), Redirect Checker (`web.redirect-tracer`, `#/tools/web/redirect-tracer`), Tech Stack Detective (`web.tech-stack`, `#/tools/web/tech-stack`), Web Toolkit (`web.toolkit`, `#/tools/web/toolkit`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
