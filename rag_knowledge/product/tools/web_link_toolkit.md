---
document_id: tool_web_link_toolkit
document_type: tool_documentation
module: web
tool: web.link-toolkit
tool_name: Link Toolkit
category: web
subcategory: web
route: /tools/web/link-toolkit
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/web/registry.ts
  - src/tools/web/link-toolkit/Tool.tsx
  - src/tools/web/link-toolkit/AnchorPanel.tsx
  - src/tools/web/link-toolkit/EdgeTable.tsx
  - src/tools/web/link-toolkit/ExportMenu.tsx
  - src/tools/web/link-toolkit/GraphWorkspace.tsx
  - src/tools/web/link-toolkit/HealthPanel.tsx
  - src/tools/web/link-toolkit/InternalLinksPanel.tsx
  - src/tools/web/link-toolkit/LinkGroups.tsx
  - src/tools/web/link-toolkit/LinkOverview.tsx
  - src/tools/web/link-toolkit/LinkRow.tsx
  - src/tools/web/link-toolkit/LinkVisuals.tsx
  - src/tools/web/link-toolkit/OverviewPanel.tsx
  - src/tools/web/link-toolkit/PageInspector.tsx
  - src/chrome/background/web/linkChecker.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Link Toolkit (`web.link-toolkit`)

## Tool Identity
- **Tool ID**: `web.link-toolkit`
- **Tool Name**: Link Toolkit
- **Category**: Web (`web`)
- **Home Workbench (UI label on `#/`)**: **Web & Security** (`web-security`)
- **Route**: `#/tools/web/link-toolkit`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/web/link-toolkit/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Member tab "Link Analysis" inside workspace `web.toolkit` (views: URL Builder [`web.url-toolkit`], Link Analysis [`web.link-toolkit`], Broken Links [`web.link-checker`], Redirects [`web.redirect-tracer`], UTM Builder [`web.utm-builder`])
- **Search Keywords & Aliases**: extract links, page links, all links, link extractor, link graph, link analysis, links, extract, internal, external, urls, page, graph, crawl, anchors, orphans

## What It Does & Functionality
Map page and site links as a graph, with health, anchors, and crawl.

- **Sub-Views / Tabs (7)**: Overview (`overview`), Graph (`graph`), Internal (`internal`), External (`external`), Anchors (`anchors`), Health (`health`), Settings (`settings`)
- **Supported Formats & Outputs**: JSON, CSV, Excel (XLSX), Clipboard copy
- **Extension Capabilities**: `SIDE_PANEL`, `CONTENT_SCRIPT`, `PAGE_ACCESS`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Link Toolkit** via scroll Home (`#/`) to the **Web & Security** workbench; or the **Link Analysis** tab inside the **Web Toolkit** workspace (`#/tools/web/toolkit`); or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Link Toolkit`, `extract links`, `page links`, `links`, `extract`); or the direct tool route `#/tools/web/link-toolkit`; or **All Tools** (`#/tools`) and filter by **Web** (prefer this over raw category hash URLs).
3. Make sure your active browser tab is a normal `http://` or `https://` web page. If the **Site Access Bar** appears at the top of the tool, click **Grant access** so the extension can read or interact with the active page.
4. Choose a mode or sub-view using the tool tabs: **Overview** (`?tab=overview`), **Graph** (`?tab=graph`), **Internal** (`?tab=internal`), **External** (`?tab=external`), **Anchors** (`?tab=anchors`), **Health** (`?tab=health`), **Settings** (`?tab=settings`).
5. Copy or export your output using the supported formats: JSON, CSV, Excel (XLSX), Clipboard copy.

### Deep-Link Command Palette Shortcuts
- **Overview** -> `#/tools/web/link-toolkit?tab=overview`
- **Graph** -> `#/tools/web/link-toolkit?tab=graph`
- **Internal** -> `#/tools/web/link-toolkit?tab=internal`
- **External** -> `#/tools/web/link-toolkit?tab=external`
- **Anchors** -> `#/tools/web/link-toolkit?tab=anchors`
- **Health** -> `#/tools/web/link-toolkit?tab=health`
- **Settings** -> `#/tools/web/link-toolkit?tab=settings`
- **All links** -> `#/tools/web/link-toolkit?tab=internal&filter=all`
- **Internal** -> `#/tools/web/link-toolkit?tab=internal&filter=internal`
- **External** -> `#/tools/web/link-toolkit?tab=internal&filter=external`

## Frontend Implementation
- **Files in Tool Directory (22, ~3390 LOC)**: `src/tools/web/link-toolkit/AnchorPanel.tsx`, `src/tools/web/link-toolkit/EdgeTable.tsx`, `src/tools/web/link-toolkit/ExportMenu.tsx`, `src/tools/web/link-toolkit/GraphWorkspace.tsx`, `src/tools/web/link-toolkit/HealthPanel.tsx`, `src/tools/web/link-toolkit/InternalLinksPanel.tsx`, `src/tools/web/link-toolkit/LinkGroups.tsx`, `src/tools/web/link-toolkit/LinkOverview.tsx`, `src/tools/web/link-toolkit/LinkRow.tsx`, `src/tools/web/link-toolkit/LinkVisuals.tsx`, `src/tools/web/link-toolkit/OverviewPanel.tsx`, `src/tools/web/link-toolkit/PageInspector.tsx`, `src/tools/web/link-toolkit/SettingsPanel.tsx`, `src/tools/web/link-toolkit/SphereGraph.tsx`, `src/tools/web/link-toolkit/Tool.tsx` (+7 more)
- **UI Patterns Detected**: search/filter, sorting, Recharts visualizations, loading state, empty state, error state
- **Core Dependencies**: `@/core/engines/htmlArchive`, `@/core/engines/htmlArchive/crawl`, `@/core/engines/linkChecker/check`, `@/core/engines/linkChecker/discover`, `@/core/engines/linkChecker/report`, `@/core/engines/links/anchorIntel`, `@/core/engines/links/graph`, `@/core/engines/links/graphLayout`, `@/core/engines/links/pageLinks`, `@/core/messaging`, `@/core/permissions/siteAccess`

## Backend & Extension Messaging
- **Extension Messages Dispatched**: `CHECK_HTTP_URLS`, `GET_PAGE_LINKS`, `LOCATE_PAGE_LINK`, `TRACE_HTTP_REDIRECTS`
- **Background / Content Handlers**: `src/chrome/background/web/linkChecker.ts`
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- **Site Access**: Requires active tab origin permission (`optional_host_permissions: <all_urls>`); cannot operate on `chrome://` or browser extension store pages.
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot inspect page**: Ensure the active tab is an `http://` or `https://` page, click **Grant access** in `SiteAccessBar`, and reload the page.
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/web/link-toolkit`.

## Related Tools & Documents
- **Related Tools**: URL Toolkit (`web.url-toolkit`, `#/tools/web/url-toolkit`), Broken Link Checker (`web.link-checker`, `#/tools/web/link-checker`), Redirect Checker (`web.redirect-tracer`, `#/tools/web/redirect-tracer`), UTM Campaign Builder (`web.utm-builder`, `#/tools/web/utm-builder`), Copy as Markdown (`web.copy-markdown`, `#/tools/web/copy-markdown`), HTML Bundle Downloader (`web.html-bundle`, `#/tools/web/html-bundle`), Image Links (`web.image-links`, `#/tools/web/image-links`), Page Information (`web.page-info`, `#/tools/web/page-info`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
