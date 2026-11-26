---
document_id: tool_browser_history_manager
document_type: tool_documentation
module: browser
tool: browser.history-manager
tool_name: History Manager
category: browser
subcategory: browser
route: /tools/browser/history-manager
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/browser/registry.ts
  - src/tools/browser/history-manager/Tool.tsx
  - src/tools/browser/history-manager/CleanupDialog.tsx
  - src/tools/browser/history-manager/ClosedTab.tsx
  - src/tools/browser/history-manager/DomainRankList.tsx
  - src/tools/browser/history-manager/HistoryFiltersPanel.tsx
  - src/tools/browser/history-manager/HistoryRow.tsx
  - src/tools/browser/history-manager/HistorySkeletons.tsx
  - src/tools/browser/history-manager/HistoryStatsHero.tsx
  - src/tools/browser/history-manager/HistoryVirtualList.tsx
  - src/tools/browser/history-manager/InsightsCharts.tsx
  - src/tools/browser/history-manager/InsightsTab.tsx
  - src/tools/browser/history-manager/OverviewTab.tsx
  - src/tools/browser/history-manager/SitesTab.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# History Manager (`browser.history-manager`)

## Tool Identity
- **Tool ID**: `browser.history-manager`
- **Tool Name**: History Manager
- **Category**: Browser (`browser`)
- **Home Workbench (UI label on `#/`)**: **Browser Workspace** (`browser`)
- **Route**: `#/tools/browser/history-manager`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/browser/history-manager/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Member tab "History" inside workspace `browser.toolkit` (views: Tabs [`productivity.tab-manager`], Sessions [`productivity.workspaces`], Bookmarks [`productivity.bookmarks`], History [`browser.history-manager`], Downloads [`browser.download-manager`], Utilities [`browser.toolkit`], Storage [`storage.inspector`], Accessibility [`accessibility.toolkit`], Page Information [`web.page-info`])
- **Search Keywords & Aliases**: browser history, history search, visit log, history manager, history, browsing, timeline, visits, analytics, export, cleanup, recent, domain, search

## What It Does & Functionality
Search, analyze, export and clean your browsing history with timeline, site groups and insights.

- **Sub-Views / Tabs (5)**: Overview (`overview`), Timeline (`timeline`), Sites (`sites`), Insights (`insights`), Closed (`closed`)
- **Supported Formats & Outputs**: PDF, JSON, CSV, HTML, Clipboard copy
- **Extension Capabilities**: `SIDE_PANEL`, `CONTEXT_MENU`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **History Manager** via scroll Home (`#/`) to the **Browser Workspace** workbench; or the **History** tab inside the **Browser Toolkit** workspace (`#/tools/browser/toolkit`); or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `History Manager`, `browser history`, `history search`, `history`, `browsing`); or the direct tool route `#/tools/browser/history-manager`; or **All Tools** (`#/tools`) and filter by **Browser** (prefer this over raw category hash URLs).
3. Grant optional browser permission(s) when prompted: `history`.
4. Choose a mode or sub-view using the tool tabs: **Overview** (`?tab=overview`), **Timeline** (`?tab=timeline`), **Sites** (`?tab=sites`), **Insights** (`?tab=insights`), **Closed** (`?tab=closed`).
5. Run actions using the toolbar/panel controls such as **Actions**, **Export**, **···**.
6. Copy or export your output using the supported formats: PDF, JSON, CSV, HTML, Clipboard copy.

### Deep-Link Command Palette Shortcuts
- **Overview** -> `#/tools/browser/history-manager?tab=overview`
- **Timeline** -> `#/tools/browser/history-manager?tab=timeline`
- **Sites** -> `#/tools/browser/history-manager?tab=sites`
- **Insights** -> `#/tools/browser/history-manager?tab=insights`
- **Closed** -> `#/tools/browser/history-manager?tab=closed`

## Frontend Implementation
- **Files in Tool Directory (19, ~1993 LOC)**: `src/tools/browser/history-manager/CleanupDialog.tsx`, `src/tools/browser/history-manager/ClosedTab.tsx`, `src/tools/browser/history-manager/DomainRankList.tsx`, `src/tools/browser/history-manager/HistoryFiltersPanel.tsx`, `src/tools/browser/history-manager/HistoryRow.tsx`, `src/tools/browser/history-manager/HistorySkeletons.tsx`, `src/tools/browser/history-manager/HistoryStatsHero.tsx`, `src/tools/browser/history-manager/HistoryVirtualList.tsx`, `src/tools/browser/history-manager/InsightsCharts.tsx`, `src/tools/browser/history-manager/InsightsTab.tsx`, `src/tools/browser/history-manager/OverviewTab.tsx`, `src/tools/browser/history-manager/SitesTab.tsx`, `src/tools/browser/history-manager/TimelineTab.tsx`, `src/tools/browser/history-manager/Tool.tsx`, `src/tools/browser/history-manager/hooks.ts` (+4 more)
- **Primary Actions / Buttons**: Actions, Export, ···
- **UI Patterns Detected**: search/filter, sorting, Recharts visualizations, loading state, empty state, error state
- **Core Dependencies**: `@/core/constants`, `@/core/history-manager`, `@/core/storage/storageService`
- **Feature Dependencies**: `@/features/netmon/download`, `@/features/site-access/PermissionNotice`, `@/features/site-access/usePermissionGranted`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- **Optional Permissions**: `history`
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/browser/history-manager`.

## Related Tools & Documents
- **Related Tools**: Tab Manager (`productivity.tab-manager`, `#/tools/productivity/tab-manager`), Tab Sessions (`productivity.workspaces`, `#/tools/productivity/workspaces`), Bookmarks (`productivity.bookmarks`, `#/tools/productivity/bookmarks`), Download Manager (`browser.download-manager`, `#/tools/browser/download-manager`), Browser Toolkit (`browser.toolkit`, `#/tools/browser/toolkit`), Storage Inspector (`storage.inspector`, `#/tools/storage/inspector`), Accessibility Quick Check (`accessibility.toolkit`, `#/tools/accessibility/toolkit`), Page Information (`web.page-info`, `#/tools/web/page-info`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
