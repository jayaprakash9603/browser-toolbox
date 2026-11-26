---
document_id: tool_web_image_links
document_type: tool_documentation
module: web
tool: web.image-links
tool_name: Image Links
category: web
subcategory: web
route: /tools/web/image-links
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/web/registry.ts
  - src/tools/web/image-links/Tool.tsx
  - src/tools/web/image-links/ActionBar.tsx
  - src/tools/web/image-links/ImagePreviewDialog.tsx
  - src/tools/web/image-links/components.tsx
  - src/tools/web/image-links/i18n.ts
  - src/tools/web/image-links/utils.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Image Links (`web.image-links`)

## Tool Identity
- **Tool ID**: `web.image-links`
- **Tool Name**: Image Links
- **Category**: Web (`web`)
- **Home Workbench (UI label on `#/`)**: **Web & Security** (`web-security`)
- **Route**: `#/tools/web/image-links`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/web/image-links/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Member tab "Discovery" inside workspace `image.image-toolkit` (views: Discovery [`web.image-links`], Editing [`image.image-toolkit`])
- **Search Keywords & Aliases**: extract images, page images, image urls, image alt, export images, images zip, images, extract, alt, dimensions, urls, preview, zip, download, csv, export

## What It Does & Functionality
Preview every image on the page, audit alt text, export the list, and download images or a ZIP.

- **Supported Formats & Outputs**: JSON, CSV, Excel (XLSX), Markdown, HTML, Clipboard copy
- **Extension Capabilities**: `SIDE_PANEL`, `CONTENT_SCRIPT`, `PAGE_ACCESS`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Image Links** via scroll Home (`#/`) to the **Web & Security** workbench; or the **Discovery** tab inside the **Image Toolkit** workspace (`#/tools/image/image-toolkit`); or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Image Links`, `extract images`, `page images`, `images`, `extract`); or the direct tool route `#/tools/web/image-links`; or **All Tools** (`#/tools`) and filter by **Web** (prefer this over raw category hash URLs).
3. Make sure your active browser tab is a normal `http://` or `https://` web page. If the **Site Access Bar** appears at the top of the tool, click **Grant access** so the extension can read or interact with the active page.
4. Provide or paste your input into the available controls (e.g., "Images/{host}", "{name}-{index}").
5. Copy or export your output using the supported formats: JSON, CSV, Excel (XLSX), Markdown, HTML, Clipboard copy.

## Frontend Implementation
- **Files in Tool Directory (6, ~2239 LOC)**: `src/tools/web/image-links/ActionBar.tsx`, `src/tools/web/image-links/ImagePreviewDialog.tsx`, `src/tools/web/image-links/Tool.tsx`, `src/tools/web/image-links/components.tsx`, `src/tools/web/image-links/i18n.ts`, `src/tools/web/image-links/utils.ts`
- **Inputs / Form Controls**: Images/{host}, {name}-{index}
- **UI Patterns Detected**: search/filter, sorting, loading state, empty state, error state
- **Core Dependencies**: `@/core/engines/imageDownloader`, `@/core/engines/imageLinks`, `@/core/imageDownloadJob`, `@/core/imageLinks/settings`
- **Feature Dependencies**: `@/features/image-download-job/useImageDownloadJob`, `@/features/netmon/download`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- **Site Access**: Requires active tab origin permission (`optional_host_permissions: <all_urls>`); cannot operate on `chrome://` or browser extension store pages.
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot inspect page**: Ensure the active tab is an `http://` or `https://` page, click **Grant access** in `SiteAccessBar`, and reload the page.
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/web/image-links`.

## Related Tools & Documents
- **Related Tools**: Image Toolkit (`image.image-toolkit`, `#/tools/image/image-toolkit`), Copy as Markdown (`web.copy-markdown`, `#/tools/web/copy-markdown`), HTML Bundle Downloader (`web.html-bundle`, `#/tools/web/html-bundle`), Broken Link Checker (`web.link-checker`, `#/tools/web/link-checker`), Link Toolkit (`web.link-toolkit`, `#/tools/web/link-toolkit`), Page Information (`web.page-info`, `#/tools/web/page-info`), Redirect Checker (`web.redirect-tracer`, `#/tools/web/redirect-tracer`), Tech Stack Detective (`web.tech-stack`, `#/tools/web/tech-stack`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
