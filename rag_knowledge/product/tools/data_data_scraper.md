---
document_id: tool_data_data_scraper
document_type: tool_documentation
module: data
tool: data.data-scraper
tool_name: Data Scraper
category: data
subcategory: data
route: /tools/data/data-scraper
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/data/registry.ts
  - src/tools/data/data-scraper/Tool.tsx
  - src/tools/data/data-scraper/CandidatesPanel.tsx
  - src/tools/data/data-scraper/ColumnDialog.tsx
  - src/tools/data/data-scraper/ExportBar.tsx
  - src/tools/data/data-scraper/ExtractorToolbar.tsx
  - src/tools/data/data-scraper/HistoryView.tsx
  - src/tools/data/data-scraper/QualityDialog.tsx
  - src/tools/data/data-scraper/ResultsWorkspace.tsx
  - src/tools/data/data-scraper/SelectorCard.tsx
  - src/tools/data/data-scraper/TemplatesView.tsx
  - src/tools/data/data-scraper/i18n.ts
  - src/tools/data/data-scraper/persistence.ts
  - src/tools/data/data-scraper/service.ts
  - src/chrome/background/scraper/job.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Data Scraper (`data.data-scraper`)

## Tool Identity
- **Tool ID**: `data.data-scraper`
- **Tool Name**: Data Scraper
- **Category**: Data Conversion (`data`)
- **Home Workbench (UI label on `#/`)**: **Web & Security** (`web-security`)
- **Route**: `#/tools/data/data-scraper`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/data/data-scraper/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: instant data scraper, data miner, table to csv, export to excel, scrape, scraper, instant data scraper, web scraper, table, csv, excel, xlsx, pagination, crawl

## What It Does & Functionality
Visual web table and list scraper with automatic heuristic detection, point-and-click CSS selector picking, pagination support, and CSV/Excel/JSON export.

**Problem Solved**: Extracts structured datasets from web pages directly into spreadsheets without writing custom scraping scripts.

- **Supported Formats & Outputs**: HTML, CSS, JSON, CSV, Excel (XLSX), Clipboard copy
- **Extension Capabilities**: `SIDE_PANEL`, `PAGE_ACCESS`, `CONTENT_SCRIPT`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Navigate to the web page you want to scrape, then open **Data Scraper** from the **Web & Security** Home section, Command Palette (`Ctrl+K` -> `Data Scraper`), or route `#/tools/data/data-scraper`.
2. Grant Site Access on the `SiteAccessBar` if prompted so the page inspector script can read DOM elements.
3. Run automatic table/list detection or use the point-and-click picker to select repeating items and columns, configure pagination if needed, preview extracted rows, and export to CSV, Excel, or JSON.

### Deep-Link Command Palette Shortcuts
- **Auto-detect grid** -> `#/tools/data/data-scraper?`
- **Export dataset** -> `#/tools/data/data-scraper?`

## Frontend Implementation
- **Files in Tool Directory (14, ~2828 LOC)**: `src/tools/data/data-scraper/CandidatesPanel.tsx`, `src/tools/data/data-scraper/ColumnDialog.tsx`, `src/tools/data/data-scraper/ExportBar.tsx`, `src/tools/data/data-scraper/ExtractorToolbar.tsx`, `src/tools/data/data-scraper/HistoryView.tsx`, `src/tools/data/data-scraper/QualityDialog.tsx`, `src/tools/data/data-scraper/ResultsWorkspace.tsx`, `src/tools/data/data-scraper/SelectorCard.tsx`, `src/tools/data/data-scraper/TemplatesView.tsx`, `src/tools/data/data-scraper/Tool.tsx`, `src/tools/data/data-scraper/i18n.ts`, `src/tools/data/data-scraper/persistence.ts`, `src/tools/data/data-scraper/service.ts`, `src/tools/data/data-scraper/useScraperJob.ts`
- **UI Sections / Headings**: Extraction history, Saved scraping templates
- **Primary Actions / Buttons**: Hide candidates, Click, Cancel, Save column, CSV, XLSX, TSV, JSON, Clear history, Save template, Re-export, Re-run, Delete, View data
- **Inputs / Form Controls**: Column label, Extract, Data type, Attribute name, data-id, Child CSS selector, Transforms, Find, Replace with, Prefix text
- **Dialogs / Drawers**: Configure column, Data quality audit
- **UI Patterns Detected**: search/filter, sorting, table view, empty state, error state
- **Core Dependencies**: `@/core/constants`, `@/core/messaging`, `@/core/permissions/siteAccess`, `@/core/registry`, `@/core/scraper`
- **Feature Dependencies**: `@/features/netmon/download`

## Backend & Extension Messaging
- **Extension Messages Dispatched**: `SCRAPER_CLEAR`, `SCRAPER_DETECT`, `SCRAPER_EXTRACT`, `SCRAPER_HIGHLIGHT`, `SCRAPER_JOB_CANCEL`, `SCRAPER_JOB_GET`, `SCRAPER_JOB_PAUSE`, `SCRAPER_JOB_RESUME`, `SCRAPER_JOB_START`, `SCRAPER_JOB_STOP`, `SCRAPER_PICK_CANCEL`, `SCRAPER_PICK_START`, `SCRAPER_SUGGEST_NEXT`, `SCRAPER_TEST_SELECTOR`
- **Background / Content Handlers**: `src/chrome/background/scraper/job.ts`
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- **Site Access**: Requires active tab origin permission (`optional_host_permissions: <all_urls>`); cannot operate on `chrome://` or browser extension store pages.

### Known Limitations & Implementation Status
- Requires active page access (`PAGE_ACCESS`, `CONTENT_SCRIPT`) and cannot scrape restricted `chrome://` or browser store pages.

## Troubleshooting
- **Scraper cannot connect to the tab**: Grant Site Access in the top bar and refresh the target page before starting selection.

## Related Tools & Documents
- **Related Tools**: Universal Converter (`data.universal-converter`, `#/tools/data/universal-converter`)
- **Related Knowledge Docs**: `product/workflows/browser_extension_workflows.md`, `product/navigation.md`
