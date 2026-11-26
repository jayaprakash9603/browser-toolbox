---
document_id: tool_browser_speed_test
document_type: tool_documentation
module: browser
tool: browser.speed-test
tool_name: Speed Test
category: browser
subcategory: browser
route: /tools/browser/speed-test
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/browser/registry.ts
  - src/tools/browser/speed-test/Tool.tsx
  - src/tools/browser/speed-test/HistoryPanel.tsx
  - src/tools/browser/speed-test/ThroughputChart.tsx
  - src/tools/browser/speed-test/i18n.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Speed Test (`browser.speed-test`)

## Tool Identity
- **Tool ID**: `browser.speed-test`
- **Tool Name**: Speed Test
- **Category**: Browser (`browser`)
- **Home Workbench (UI label on `#/`)**: **Browser Workspace** (`browser`)
- **Route**: `#/tools/browser/speed-test`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/browser/speed-test/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Member tab "Speed Test" inside workspace `browser.internet-monitor` (views: Monitor [`browser.internet-monitor`], Speed Test [`browser.speed-test`])
- **Search Keywords & Aliases**: internet speed test, speed check, download speed, upload speed, bandwidth test, net speed, speed, speedtest, bandwidth, download, upload, ping, jitter, mbps, internet, network

## What It Does & Functionality
Measure your download and upload speed, ping and jitter with an animated gauge and history.

- **Extension Capabilities**: `SIDE_PANEL`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Speed Test** via scroll Home (`#/`) to the **Browser Workspace** workbench; or the **Speed Test** tab inside the **Internet Monitor** workspace (`#/tools/browser/internet-monitor`); or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Speed Test`, `internet speed test`, `speed check`, `speed`, `speedtest`); or the direct tool route `#/tools/browser/speed-test`; or **All Tools** (`#/tools`) and filter by **Browser** (prefer this over raw category hash URLs).

### Deep-Link Command Palette Shortcuts
- **Run speed test** -> `#/tools/browser/speed-test?`

## Frontend Implementation
- **Files in Tool Directory (4, ~551 LOC)**: `src/tools/browser/speed-test/HistoryPanel.tsx`, `src/tools/browser/speed-test/ThroughputChart.tsx`, `src/tools/browser/speed-test/Tool.tsx`, `src/tools/browser/speed-test/i18n.ts`
- **UI Patterns Detected**: search/filter, table view, Recharts visualizations, empty state, error state
- **Core Dependencies**: `@/core/speedtest`
- **Feature Dependencies**: `@/features/speedtest/components/SpeedGauge`, `@/features/speedtest/style`, `@/features/speedtest/useNetworkInfo`, `@/features/speedtest/useSpeedTest`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/browser/speed-test`.

## Related Tools & Documents
- **Related Tools**: Internet Monitor (`browser.internet-monitor`, `#/tools/browser/internet-monitor`), Download Manager (`browser.download-manager`, `#/tools/browser/download-manager`), History Manager (`browser.history-manager`, `#/tools/browser/history-manager`), Picture-in-Picture (`browser.picture-in-picture`, `#/tools/browser/picture-in-picture`), Browser Toolkit (`browser.toolkit`, `#/tools/browser/toolkit`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
