---
document_id: tool_web_tech_stack
document_type: tool_documentation
module: web
tool: web.tech-stack
tool_name: Tech Stack Detective
category: web
subcategory: web
route: /tools/web/tech-stack
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/web/registry.ts
  - src/tools/web/tech-stack/Tool.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Tech Stack Detective (`web.tech-stack`)

## Tool Identity
- **Tool ID**: `web.tech-stack`
- **Tool Name**: Tech Stack Detective
- **Category**: Web (`web`)
- **Home Workbench (UI label on `#/`)**: **Web & Security** (`web-security`)
- **Route**: `#/tools/web/tech-stack`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/web/tech-stack/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: technology lookup, stack detector, wappalyzer, tech stack, react, wordpress, shopify, framework, builtwith, technology profiler, cms detector, what runs

## What It Does & Functionality
Find the CMS, frameworks, analytics, CDN, hosting and more behind the active page, and export them to CSV.

- **Extension Capabilities**: `SIDE_PANEL`, `CONTENT_SCRIPT`, `PAGE_ACCESS`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Tech Stack Detective** via scroll Home (`#/`) to the **Web & Security** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Tech Stack Detective`, `technology lookup`, `stack detector`, `wappalyzer`, `tech stack`); or the direct tool route `#/tools/web/tech-stack`; or **All Tools** (`#/tools`) and filter by **Web** (prefer this over raw category hash URLs).
3. Make sure your active browser tab is a normal `http://` or `https://` web page. If the **Site Access Bar** appears at the top of the tool, click **Grant access** so the extension can read or interact with the active page.

### Deep-Link Command Palette Shortcuts
- **Scan page** -> `#/tools/web/tech-stack?`

## Frontend Implementation
- **Files in Tool Directory (1, ~15 LOC)**: `src/tools/web/tech-stack/Tool.tsx`
- **Feature Dependencies**: `@/features/tech-stack/components/TechStackView`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- **Site Access**: Requires active tab origin permission (`optional_host_permissions: <all_urls>`); cannot operate on `chrome://` or browser extension store pages.
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot inspect page**: Ensure the active tab is an `http://` or `https://` page, click **Grant access** in `SiteAccessBar`, and reload the page.
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/web/tech-stack`.

## Related Tools & Documents
- **Related Tools**: Copy as Markdown (`web.copy-markdown`, `#/tools/web/copy-markdown`), HTML Bundle Downloader (`web.html-bundle`, `#/tools/web/html-bundle`), Image Links (`web.image-links`, `#/tools/web/image-links`), Broken Link Checker (`web.link-checker`, `#/tools/web/link-checker`), Link Toolkit (`web.link-toolkit`, `#/tools/web/link-toolkit`), Page Information (`web.page-info`, `#/tools/web/page-info`), Redirect Checker (`web.redirect-tracer`, `#/tools/web/redirect-tracer`), Web Toolkit (`web.toolkit`, `#/tools/web/toolkit`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
