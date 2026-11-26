---
document_id: tool_datetime_toolkit
document_type: tool_documentation
module: datetime
tool: datetime.toolkit
tool_name: "Date & Time Toolkit"
category: datetime
subcategory: datetime
route: /tools/datetime/toolkit
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/datetime/registry.ts
  - src/tools/datetime/datetime-toolkit/Tool.tsx
  - src/tools/datetime/datetime-toolkit/CalculatorPanel.tsx
  - src/tools/datetime/datetime-toolkit/CronPanel.tsx
  - src/tools/datetime/datetime-toolkit/TimestampPanel.tsx
  - src/tools/datetime/datetime-toolkit/ZonesPanel.tsx
  - src/tools/datetime/datetime-toolkit/dateModel.ts
  - src/tools/datetime/datetime-toolkit/i18n.ts
  - src/tools/datetime/datetime-toolkit/parts.tsx
  - src/tools/datetime/datetime-toolkit/useNow.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Date & Time Toolkit (`datetime.toolkit`)

## Tool Identity
- **Tool ID**: `datetime.toolkit`
- **Tool Name**: Date & Time Toolkit
- **Category**: Date & Time (`datetime`)
- **Home Workbench (UI label on `#/`)**: **Productivity** (`productivity`)
- **Route**: `#/tools/datetime/toolkit` (legacy redirects: `#/tools/developer/timestamp-toolkit`)
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/datetime/datetime-toolkit/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Hub for workspace `datetime.toolkit` (views: Date & Time [`datetime.toolkit`], Timer [`productivity.timer`])
- **Search Keywords & Aliases**: date calculator, timezone converter, cron parser, cron expression, date difference, working days, unix timestamp, timestamp converter, date, time, timezone, cron, working days, difference, add days, timestamp

## What It Does & Functionality
Convert timestamps, calculate dates, compare time zones and preview cron schedules.

- **Sub-Views / Tabs (4)**: timestamp (`timestamp`), calc (`calc`), zones (`zones`), cron (`cron`)
- **Supported Formats & Outputs**: SQL, Clipboard copy
- **Extension Capabilities**: `SIDE_PANEL`, `CONTEXT_MENU`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Date & Time Toolkit** via scroll Home (`#/`) to the **Productivity** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Date & Time Toolkit`, `date calculator`, `timezone converter`, `date`, `time`); or the direct tool route `#/tools/datetime/toolkit`; or **All Tools** (`#/tools`) and filter by **Date & Time** (prefer this over raw category hash URLs).
3. Choose a mode or sub-view using the tool tabs: **timestamp** (`?tab=timestamp`), **calc** (`?tab=calc`), **zones** (`?tab=zones`), **cron** (`?tab=cron`).
4. Provide or paste your input into the available controls (e.g., "*/15 9-17 * * 1-5").
5. Copy or export your output using the supported formats: SQL, Clipboard copy.

### Deep-Link Command Palette Shortcuts
- **Timestamp** -> `#/tools/datetime/toolkit?tab=timestamp`
- **Calculator** -> `#/tools/datetime/toolkit?tab=calc`
- **Time zones** -> `#/tools/datetime/toolkit?tab=zones`
- **Cron** -> `#/tools/datetime/toolkit?tab=cron`
- **Timestamp to date** -> `#/tools/datetime/toolkit?tab=timestamp&subtab=toDate`
- **Date to timestamp** -> `#/tools/datetime/toolkit?tab=timestamp&subtab=toTimestamp`
- **Now** -> `#/tools/datetime/toolkit?tab=timestamp&subtab=now`

## Frontend Implementation
- **Files in Tool Directory (9, ~2011 LOC)**: `src/tools/datetime/datetime-toolkit/CalculatorPanel.tsx`, `src/tools/datetime/datetime-toolkit/CronPanel.tsx`, `src/tools/datetime/datetime-toolkit/TimestampPanel.tsx`, `src/tools/datetime/datetime-toolkit/Tool.tsx`, `src/tools/datetime/datetime-toolkit/ZonesPanel.tsx`, `src/tools/datetime/datetime-toolkit/dateModel.ts`, `src/tools/datetime/datetime-toolkit/i18n.ts`, `src/tools/datetime/datetime-toolkit/parts.tsx`, `src/tools/datetime/datetime-toolkit/useNow.ts`
- **Inputs / Form Controls**: */15 9-17 * * 1-5
- **UI Patterns Detected**: search/filter, sorting, empty state, error state
- **Core Dependencies**: `@/core/clipboard`, `@/core/engines/date`, `@/core/engines/timezone`, `@/core/payloads`, `@/core/storage`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/datetime/toolkit`.

## Related Tools & Documents
- **Related Tools**: Timer (`productivity.timer`, `#/tools/productivity/timer`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
