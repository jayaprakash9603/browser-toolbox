---
document_id: tool_seo_toolkit
document_type: tool_documentation
module: seo
tool: seo.toolkit
tool_name: SEO Toolkit
category: seo
subcategory: seo
route: /tools/seo/toolkit
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/seo/registry.ts
  - src/tools/seo/seo-toolkit/Tool.tsx
  - src/tools/seo/seo-toolkit/SeoLoadingSkeleton.tsx
  - src/tools/seo/seo-toolkit/components.tsx
  - src/tools/seo/seo-toolkit/highlight.ts
  - src/tools/seo/seo-toolkit/pagespeed.ts
  - src/tools/seo/seo-toolkit/tabs/AdvancedTab.tsx
  - src/tools/seo/seo-toolkit/tabs/ContentTab.tsx
  - src/tools/seo/seo-toolkit/tabs/HeadingsTab.tsx
  - src/tools/seo/seo-toolkit/tabs/ImagesTab.tsx
  - src/tools/seo/seo-toolkit/tabs/IssuesTab.tsx
  - src/tools/seo/seo-toolkit/tabs/LinksTab.tsx
  - src/tools/seo/seo-toolkit/tabs/OverviewTab.tsx
  - src/tools/seo/seo-toolkit/tabs/PerformanceTab.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# SEO Toolkit (`seo.toolkit`)

## Tool Identity
- **Tool ID**: `seo.toolkit`
- **Tool Name**: SEO Toolkit
- **Category**: SEO (`seo`)
- **Home Workbench (UI label on `#/`)**: **Web & Security** (`web-security`)
- **Route**: `#/tools/seo/toolkit`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/seo/seo-toolkit/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: seo analyzer, seo audit, page seo, meta analyzer, heading structure, detailed seo, on-page seo, seo, meta, headings, links, open graph, alt, title, description, canonical

## What It Does & Functionality
Full on-page SEO audit: meta, indexability, content, links, images, schema, hreflang, social and PageSpeed.

- **Sub-Views / Tabs (13)**: schema (`schema`), hreflang (`hreflang`), Open Graph (`og`), X / Twitter (`twitter`), Overview (`overview`), Content (`content`), Headings (`headings`), Links (`links`), Images (`images`), Social (`social`), Speed (`performance`), Issues (`issues`), Advanced (`advanced`)
- **Supported Formats & Outputs**: SVG, JSON, XML
- **Extension Capabilities**: `SIDE_PANEL`, `CONTENT_SCRIPT`, `PAGE_ACCESS`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **SEO Toolkit** via scroll Home (`#/`) to the **Web & Security** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `SEO Toolkit`, `seo analyzer`, `seo audit`, `seo`, `meta`); or the direct tool route `#/tools/seo/toolkit`; or **All Tools** (`#/tools`) and filter by **SEO** (prefer this over raw category hash URLs).
3. Make sure your active browser tab is a normal `http://` or `https://` web page. If the **Site Access Bar** appears at the top of the tool, click **Grant access** so the extension can read or interact with the active page.
4. Choose a mode or sub-view using the tool tabs: **schema** (`?tab=schema`), **hreflang** (`?tab=hreflang`), **Open Graph** (`?tab=og`), **X / Twitter** (`?tab=twitter`), **Overview** (`?tab=overview`), **Content** (`?tab=content`), **Headings** (`?tab=headings`), **Links** (`?tab=links`), **Images** (`?tab=images`), **Social** (`?tab=social`), **Speed** (`?tab=performance`), **Issues** (`?tab=issues`), **Advanced** (`?tab=advanced`).
5. Copy or export your output using the supported formats: SVG, JSON, XML.

### Deep-Link Command Palette Shortcuts
- **Overview** -> `#/tools/seo/toolkit?tab=overview`
- **Content** -> `#/tools/seo/toolkit?tab=content`
- **Headings** -> `#/tools/seo/toolkit?tab=headings`
- **Links** -> `#/tools/seo/toolkit?tab=links`
- **Images** -> `#/tools/seo/toolkit?tab=images`
- **Schema** -> `#/tools/seo/toolkit?tab=schema`
- **Social** -> `#/tools/seo/toolkit?tab=social`
- **Speed** -> `#/tools/seo/toolkit?tab=performance`
- **Issues** -> `#/tools/seo/toolkit?tab=issues`
- **Advanced** -> `#/tools/seo/toolkit?tab=advanced`

## Frontend Implementation
- **Files in Tool Directory (16, ~1327 LOC)**: `src/tools/seo/seo-toolkit/SeoLoadingSkeleton.tsx`, `src/tools/seo/seo-toolkit/Tool.tsx`, `src/tools/seo/seo-toolkit/components.tsx`, `src/tools/seo/seo-toolkit/highlight.ts`, `src/tools/seo/seo-toolkit/pagespeed.ts`, `src/tools/seo/seo-toolkit/tabs/AdvancedTab.tsx`, `src/tools/seo/seo-toolkit/tabs/ContentTab.tsx`, `src/tools/seo/seo-toolkit/tabs/HeadingsTab.tsx`, `src/tools/seo/seo-toolkit/tabs/ImagesTab.tsx`, `src/tools/seo/seo-toolkit/tabs/IssuesTab.tsx`, `src/tools/seo/seo-toolkit/tabs/LinksTab.tsx`, `src/tools/seo/seo-toolkit/tabs/OverviewTab.tsx`, `src/tools/seo/seo-toolkit/tabs/PerformanceTab.tsx`, `src/tools/seo/seo-toolkit/tabs/SchemaTab.tsx`, `src/tools/seo/seo-toolkit/tabs/SocialTab.tsx` (+1 more)
- **UI Patterns Detected**: search/filter, loading state, empty state, error state
- **Core Dependencies**: `@/core/engines/seo`, `@/core/engines/seo/types`, `@/core/messaging/types`

## Backend & Extension Messaging
- **Extension Messages Dispatched**: `SEO_CLEAR_HIGHLIGHT`, `SEO_HIGHLIGHT`
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- **Site Access**: Requires active tab origin permission (`optional_host_permissions: <all_urls>`); cannot operate on `chrome://` or browser extension store pages.
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot inspect page**: Ensure the active tab is an `http://` or `https://` page, click **Grant access** in `SiteAccessBar`, and reload the page.
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/seo/toolkit`.

## Related Tools & Documents
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
