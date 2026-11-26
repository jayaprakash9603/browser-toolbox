---
document_id: tool_browser_internet_monitor
document_type: tool_documentation
module: browser
tool: browser.internet-monitor
tool_name: Internet Monitor
category: browser
subcategory: browser
route: /tools/browser/internet-monitor
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/browser/registry.ts
  - src/tools/browser/internet-monitor/Tool.tsx
  - src/tools/browser/internet-monitor/BucketChart.tsx
  - src/tools/browser/internet-monitor/GeneralStatsGrid.tsx
  - src/tools/browser/internet-monitor/HourHeatmap.tsx
  - src/tools/browser/internet-monitor/InsightsPanel.tsx
  - src/tools/browser/internet-monitor/LatencyHistogram.tsx
  - src/tools/browser/internet-monitor/LogTab.tsx
  - src/tools/browser/internet-monitor/MonitorOffCard.tsx
  - src/tools/browser/internet-monitor/RealtimeTab.tsx
  - src/tools/browser/internet-monitor/SettingsTab.tsx
  - src/tools/browser/internet-monitor/Sparkline.tsx
  - src/tools/browser/internet-monitor/SpeedTestCard.tsx
  - src/tools/browser/internet-monitor/StatsTab.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Internet Monitor (`browser.internet-monitor`)

## Tool Identity
- **Tool ID**: `browser.internet-monitor`
- **Tool Name**: Internet Monitor
- **Category**: Browser (`browser`)
- **Home Workbench (UI label on `#/`)**: **Browser Workspace** (`browser`)
- **Route**: `#/tools/browser/internet-monitor`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/browser/internet-monitor/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Hub for workspace `browser.internet-monitor` (views: Monitor [`browser.internet-monitor`], Speed Test [`browser.speed-test`])
- **Search Keywords & Aliases**: internet connection monitor, connection log, network status, downtime tracker, internet, connection, network, wifi, ping, latency, offline, uptime, ip

## What It Does & Functionality
Track connection status, latency, disconnects and downtime with a realtime graph and log.

- **Sub-Views / Tabs (4)**: Realtime (`realtime`), Log (`log`), Stats (`stats`), Settings (`settings`)
- **Supported Formats & Outputs**: JSON, CSV, Excel (XLSX), PDF, SVG, Clipboard copy
- **Extension Capabilities**: `SIDE_PANEL`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Internet Monitor** via scroll Home (`#/`) to the **Browser Workspace** workbench; or the **Popular tools** row near the top of Home; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Internet Monitor`, `internet connection monitor`, `connection log`, `internet`, `connection`); or the direct tool route `#/tools/browser/internet-monitor`; or **All Tools** (`#/tools`) and filter by **Browser** (prefer this over raw category hash URLs).
3. Choose a mode or sub-view using the tool tabs: **Realtime** (`?tab=realtime`), **Log** (`?tab=log`), **Stats** (`?tab=stats`), **Settings** (`?tab=settings`).
4. Provide or paste your input into the available controls (e.g., "https://example.com/favicon.ico").
5. Copy or export your output using the supported formats: JSON, CSV, Excel (XLSX), PDF, SVG, Clipboard copy.

### Deep-Link Command Palette Shortcuts
- **Realtime** -> `#/tools/browser/internet-monitor?tab=realtime`
- **Log** -> `#/tools/browser/internet-monitor?tab=log`
- **Stats** -> `#/tools/browser/internet-monitor?tab=stats`
- **Settings** -> `#/tools/browser/internet-monitor?tab=settings`

## Frontend Implementation
- **Files in Tool Directory (17, ~2032 LOC)**: `src/tools/browser/internet-monitor/BucketChart.tsx`, `src/tools/browser/internet-monitor/GeneralStatsGrid.tsx`, `src/tools/browser/internet-monitor/HourHeatmap.tsx`, `src/tools/browser/internet-monitor/InsightsPanel.tsx`, `src/tools/browser/internet-monitor/LatencyHistogram.tsx`, `src/tools/browser/internet-monitor/LogTab.tsx`, `src/tools/browser/internet-monitor/MonitorOffCard.tsx`, `src/tools/browser/internet-monitor/RealtimeTab.tsx`, `src/tools/browser/internet-monitor/SettingsTab.tsx`, `src/tools/browser/internet-monitor/Sparkline.tsx`, `src/tools/browser/internet-monitor/SpeedTestCard.tsx`, `src/tools/browser/internet-monitor/StatsTab.tsx`, `src/tools/browser/internet-monitor/StatusHero.tsx`, `src/tools/browser/internet-monitor/StatusMixChart.tsx`, `src/tools/browser/internet-monitor/Tool.tsx` (+2 more)
- **Inputs / Form Controls**: https://example.com/favicon.ico
- **UI Patterns Detected**: search/filter, table view, Recharts visualizations, empty state, error state
- **Core Dependencies**: `@/core/netmon`, `@/core/netmon/sounds`, `@/core/speedtest`
- **Feature Dependencies**: `@/features/netmon/components/LatencyChart`, `@/features/netmon/components/StatusBadge`, `@/features/netmon/download`, `@/features/netmon/hooks`, `@/features/netmon/i18n`, `@/features/netmon/routes`, `@/features/netmon/statusStyle`, `@/features/netmon/useLiveStatusLabel`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/browser/internet-monitor`.

## Related Tools & Documents
- **Related Tools**: Speed Test (`browser.speed-test`, `#/tools/browser/speed-test`), Download Manager (`browser.download-manager`, `#/tools/browser/download-manager`), History Manager (`browser.history-manager`, `#/tools/browser/history-manager`), Picture-in-Picture (`browser.picture-in-picture`, `#/tools/browser/picture-in-picture`), Browser Toolkit (`browser.toolkit`, `#/tools/browser/toolkit`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
