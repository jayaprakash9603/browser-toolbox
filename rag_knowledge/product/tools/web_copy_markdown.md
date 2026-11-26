---
document_id: tool_web_copy_markdown
document_type: tool_documentation
module: web
tool: web.copy-markdown
tool_name: Copy as Markdown
category: web
subcategory: web
route: /tools/web/copy-markdown
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/web/registry.ts
  - src/tools/web/copy-markdown/Tool.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Copy as Markdown (`web.copy-markdown`)

## Tool Identity
- **Tool ID**: `web.copy-markdown`
- **Tool Name**: Copy as Markdown
- **Category**: Web (`web`)
- **Home Workbench (UI label on `#/`)**: **Web & Security** (`web-security`)
- **Route**: `#/tools/web/copy-markdown`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/web/copy-markdown/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: html to markdown, copy markdown, markdown, copy, clip, notion, obsidian

## What It Does & Functionality
Convert page selection or article content to Markdown.

- **Supported Formats & Outputs**: Markdown
- **Extension Capabilities**: `SIDE_PANEL`, `CONTENT_SCRIPT`, `PAGE_ACCESS`, `CONTEXT_MENU`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Copy as Markdown** via scroll Home (`#/`) to the **Web & Security** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Copy as Markdown`, `html to markdown`, `copy markdown`, `markdown`, `copy`); or the direct tool route `#/tools/web/copy-markdown`; or **All Tools** (`#/tools`) and filter by **Web** (prefer this over raw category hash URLs).
3. Make sure your active browser tab is a normal `http://` or `https://` web page. If the **Site Access Bar** appears at the top of the tool, click **Grant access** so the extension can read or interact with the active page.
4. Copy or export your output using the supported formats: Markdown.

### Deep-Link Command Palette Shortcuts
- **Copy article** -> `#/tools/web/copy-markdown?`

## Frontend Implementation
- **Files in Tool Directory (1, ~54 LOC)**: `src/tools/web/copy-markdown/Tool.tsx`
- **UI Patterns Detected**: empty state
- **Core Dependencies**: `@/core/payloads`

## Backend & Extension Messaging
- **Extension Messages Dispatched**: `GET_MARKDOWN_FROM_PAGE`
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- **Site Access**: Requires active tab origin permission (`optional_host_permissions: <all_urls>`); cannot operate on `chrome://` or browser extension store pages.
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot inspect page**: Ensure the active tab is an `http://` or `https://` page, click **Grant access** in `SiteAccessBar`, and reload the page.
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/web/copy-markdown`.

## Related Tools & Documents
- **Related Tools**: HTML Bundle Downloader (`web.html-bundle`, `#/tools/web/html-bundle`), Image Links (`web.image-links`, `#/tools/web/image-links`), Broken Link Checker (`web.link-checker`, `#/tools/web/link-checker`), Link Toolkit (`web.link-toolkit`, `#/tools/web/link-toolkit`), Page Information (`web.page-info`, `#/tools/web/page-info`), Redirect Checker (`web.redirect-tracer`, `#/tools/web/redirect-tracer`), Tech Stack Detective (`web.tech-stack`, `#/tools/web/tech-stack`), Web Toolkit (`web.toolkit`, `#/tools/web/toolkit`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
