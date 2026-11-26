---
document_id: tool_screenshots_recorder
document_type: tool_documentation
module: screenshots
tool: screenshots.recorder
tool_name: Screen Recorder
category: screenshots
subcategory: screenshots
route: /tools/screenshots/recorder
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/screenshots/registry.ts
  - src/tools/screenshots/recorder/Tool.tsx
  - src/tools/screenshots/recorder/i18n.ts
  - src/chrome/background/recorder/index.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Screen Recorder (`screenshots.recorder`)

## Tool Identity
- **Tool ID**: `screenshots.recorder`
- **Tool Name**: Screen Recorder
- **Category**: Screenshots (`screenshots`)
- **Home Workbench (UI label on `#/`)**: **Files, Media & Utilities** (`files-media`)
- **Route**: `#/tools/screenshots/recorder`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/screenshots/recorder/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: record screen, screen recorder, record tab, screencast, my library, record, recorder, screen recording, video, screencast, tutorial, webm, mp4, library, toolbar

## What It Does & Functionality
Record a tab, window, region, or your whole screen with mic and tab audio, then manage videos in My Library.

- **Supported Formats & Outputs**: HTML
- **Extension Capabilities**: `SIDE_PANEL`, `COMMAND`, `SCREEN_CAPTURE`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Screen Recorder** via scroll Home (`#/`) to the **Files, Media & Utilities** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Screen Recorder`, `record screen`, `screen recorder`, `record`, `recorder`); or the direct tool route `#/tools/screenshots/recorder`; or **All Tools** (`#/tools`) and filter by **Screenshots** (prefer this over raw category hash URLs).
3. Copy or export your output using the supported formats: HTML.

## Frontend Implementation
- **Files in Tool Directory (2, ~401 LOC)**: `src/tools/screenshots/recorder/Tool.tsx`, `src/tools/screenshots/recorder/i18n.ts`
- **UI Patterns Detected**: search/filter, empty state, error state
- **Core Dependencies**: `@/core/messaging/messageService`, `@/core/messaging/types`, `@/core/permissions/siteAccess`, `@/core/recorder/format`, `@/core/recorder/mime`, `@/core/recorder/settings`, `@/core/recorder/types`, `@/core/screenshot/restricted`
- **Feature Dependencies**: `@/features/recorder/useRecorder`, `@/features/site-access/useActiveTabAccess`

## Backend & Extension Messaging
- **Extension Messages Dispatched**: `RECORDER_REQUEST_MIC`, `RECORDER_START`, `RECORDER_STOP`
- **Background / Content Handlers**: `src/chrome/background/recorder/index.ts`
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/screenshots/recorder`.

## Related Tools & Documents
- **Related Tools**: Page Capture (`screenshots.capture`, `#/tools/screenshots/capture`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
