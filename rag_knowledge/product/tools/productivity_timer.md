---
document_id: tool_productivity_timer
document_type: tool_documentation
module: productivity
tool: productivity.timer
tool_name: Timer
category: productivity
subcategory: productivity
route: /tools/productivity/timer
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/productivity/registry.ts
  - src/tools/productivity/timer/Tool.tsx
  - src/chrome/background/timer/index.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Timer (`productivity.timer`)

## Tool Identity
- **Tool ID**: `productivity.timer`
- **Tool Name**: Timer
- **Category**: Productivity (`productivity`)
- **Home Workbench (UI label on `#/`)**: **Productivity** (`productivity`)
- **Route**: `#/tools/productivity/timer`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/productivity/timer/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Member tab "Timer" inside workspace `datetime.toolkit` (views: Date & Time [`datetime.toolkit`], Timer [`productivity.timer`])
- **Search Keywords & Aliases**: timer, countdown timer, stopwatch, pomodoro timer, focus timer, timer, countdown, stopwatch, pomodoro, focus

## What It Does & Functionality
Countdown, stopwatch and Pomodoro. Keeps running when the panel is closed.

- **Sub-Views / Tabs (3)**: countdown (`countdown`), stopwatch (`stopwatch`), pomodoro (`pomodoro`)
- **Extension Capabilities**: `SIDE_PANEL`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Timer** via scroll Home (`#/`) to the **Productivity** workbench; or the **Timer** tab inside the **Date & Time Toolkit** workspace (`#/tools/datetime/toolkit`); or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Timer`, `timer`, `countdown timer`, `timer`, `countdown`); or the direct tool route `#/tools/productivity/timer`; or **All Tools** (`#/tools`) and filter by **Productivity** (prefer this over raw category hash URLs).
3. Choose a mode or sub-view using the tool tabs: **countdown** (`?tab=countdown`), **stopwatch** (`?tab=stopwatch`), **pomodoro** (`?tab=pomodoro`).

### Deep-Link Command Palette Shortcuts
- **Countdown** -> `#/tools/productivity/timer?tab=countdown`
- **Stopwatch** -> `#/tools/productivity/timer?tab=stopwatch`
- **Pomodoro** -> `#/tools/productivity/timer?tab=pomodoro`

## Frontend Implementation
- **Files in Tool Directory (1, ~516 LOC)**: `src/tools/productivity/timer/Tool.tsx`
- **UI Patterns Detected**: search/filter
- **Core Dependencies**: `@/core/messaging`, `@/core/timer/model`, `@/core/timer/storage`

## Backend & Extension Messaging
- **Extension Messages Dispatched**: `TIMER_RECONCILE`
- **Background / Content Handlers**: `src/chrome/background/timer/index.ts`
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/productivity/timer`.

## Related Tools & Documents
- **Related Tools**: Date & Time Toolkit (`datetime.toolkit`, `#/tools/datetime/toolkit`), Admin console (`admin.console`, `#/admin`), Bookmarks (`productivity.bookmarks`, `#/tools/productivity/bookmarks`), Form Autofill (`productivity.form-autofill`, `#/tools/productivity/form-autofill`), Notes (`productivity.notes`, `#/tools/productivity/notes`), Reading List (`productivity.reading-list`, `#/tools/productivity/reading-list`), Snippets (`productivity.snippets`, `#/tools/productivity/snippets`), Tab Manager (`productivity.tab-manager`, `#/tools/productivity/tab-manager`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
