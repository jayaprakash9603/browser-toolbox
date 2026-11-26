---
document_id: tool_screenshots_capture
document_type: tool_documentation
module: screenshots
tool: screenshots.capture
tool_name: Page Capture
category: screenshots
subcategory: screenshots
route: /tools/screenshots/capture
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/screenshots/registry.ts
  - src/tools/screenshots/capture/Tool.tsx
  - src/tools/screenshots/capture/ModeGrid.tsx
  - src/tools/screenshots/capture/QuickOptions.tsx
  - src/tools/screenshots/capture/RecentCaptures.tsx
  - src/tools/screenshots/capture/RunStatus.tsx
  - src/tools/screenshots/capture/TargetHero.tsx
  - src/tools/screenshots/capture/UrlBatch.tsx
  - src/tools/screenshots/capture/i18n.ts
  - src/tools/screenshots/capture/modes.ts
  - src/tools/screenshots/capture/useCaptureRun.ts
  - src/tools/screenshots/capture/useCaptureTarget.ts
  - src/chrome/background/screenshot/index.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Page Capture (`screenshots.capture`)

## Tool Identity
- **Tool ID**: `screenshots.capture`
- **Tool Name**: Page Capture
- **Category**: Screenshots (`screenshots`)
- **Home Workbench (UI label on `#/`)**: **Files, Media & Utilities** (`files-media`)
- **Route**: `#/tools/screenshots/capture`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/screenshots/capture/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: capture toolkit, take screenshot, screenshot, capture screen, annotate screenshot, page capture, screenshot, capture, screen, annotate, arrow, blur, scrolling, full page

## What It Does & Functionality
Capture the visible area, a selection, an element or a full scrolling page, then annotate with shapes, text, highlight and blur.

- **Supported Formats & Outputs**: Clipboard copy, SVG
- **Extension Capabilities**: `SIDE_PANEL`, `COMMAND`, `SCREEN_CAPTURE`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Page Capture** via scroll Home (`#/`) to the **Files, Media & Utilities** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Page Capture`, `capture toolkit`, `take screenshot`, `screenshot`, `capture`); or the direct tool route `#/tools/screenshots/capture`; or **All Tools** (`#/tools`) and filter by **Screenshots** (prefer this over raw category hash URLs).
3. Copy or export your output using the supported formats: Clipboard copy, SVG.

### Deep-Link Command Palette Shortcuts
- **Visible area** -> `#/tools/screenshots/capture?focus=capture-visible`
- **Select area** -> `#/tools/screenshots/capture?focus=capture-area`
- **Full page** -> `#/tools/screenshots/capture?focus=capture-full`

## Frontend Implementation
- **Files in Tool Directory (11, ~1422 LOC)**: `src/tools/screenshots/capture/ModeGrid.tsx`, `src/tools/screenshots/capture/QuickOptions.tsx`, `src/tools/screenshots/capture/RecentCaptures.tsx`, `src/tools/screenshots/capture/RunStatus.tsx`, `src/tools/screenshots/capture/TargetHero.tsx`, `src/tools/screenshots/capture/Tool.tsx`, `src/tools/screenshots/capture/UrlBatch.tsx`, `src/tools/screenshots/capture/i18n.ts`, `src/tools/screenshots/capture/modes.ts`, `src/tools/screenshots/capture/useCaptureRun.ts`, `src/tools/screenshots/capture/useCaptureTarget.ts`
- **UI Patterns Detected**: search/filter, empty state, error state
- **Core Dependencies**: `@/core/messaging/messageService`, `@/core/screenshot/export`, `@/core/screenshot/history`, `@/core/screenshot/restricted`, `@/core/screenshot/settings`, `@/core/screenshot/types`, `@/core/screenshot/urlList`, `@/core/screenshot/viewerUrl`
- **Feature Dependencies**: `@/features/captureEditor/CaptureEditorApp`, `@/features/captureEditor/ScreenshotOptions`, `@/features/shortcuts/useShortcutDisplay`

## Backend & Extension Messaging
- **Extension Messages Dispatched**: `SCREENSHOT_MENU_OPEN`, `SCREENSHOT_START`
- **Background / Content Handlers**: `src/chrome/background/screenshot/index.ts`
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/screenshots/capture`.

## Related Tools & Documents
- **Related Tools**: Screen Recorder (`screenshots.recorder`, `#/tools/screenshots/recorder`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
