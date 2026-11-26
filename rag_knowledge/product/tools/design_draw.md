---
document_id: tool_design_draw
document_type: tool_documentation
module: design
tool: design.draw
tool_name: Draw
category: design
subcategory: design
route: /tools/design/draw
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/design/registry.ts
  - src/tools/design/draw/Tool.tsx
  - src/tools/design/draw/DrawCanvas.tsx
  - src/tools/design/draw/DrawSidebar.tsx
  - src/tools/design/draw/NameDialog.tsx
  - src/tools/design/draw/OverlayToolbar.tsx
  - src/tools/design/draw/PreviewCard.tsx
  - src/tools/design/draw/exportFile.ts
  - src/tools/design/draw/i18n.ts
  - src/tools/design/draw/importFile.ts
  - src/tools/design/draw/logic.ts
  - src/tools/design/draw/overlayToolbarMount.ts
  - src/tools/design/draw/pageDrawHost.ts
  - src/tools/design/draw/pageScrollCamera.ts
  - src/chrome/background/pageDraw/index.ts
  - src/chrome/background/recorder/index.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Draw (`design.draw`)

## Tool Identity
- **Tool ID**: `design.draw`
- **Tool Name**: Draw
- **Category**: Design (`design`)
- **Home Workbench (UI label on `#/`)**: **Design & Accessibility** (`design-accessibility`)
- **Route**: `#/tools/design/draw`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/design/draw/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: excalidraw, whiteboard, sketch, diagram, draw on page, draw, excalidraw, whiteboard, diagram, sketch, canvas, board, annotate, overlay

## What It Does & Functionality
Sketch on a whiteboard or on any web page with Excalidraw. Everything stays on this device.

- **Supported Formats & Outputs**: JSON, CSS, SVG, PNG / JPEG / WebP, XML
- **Extension Capabilities**: `SIDE_PANEL`, `CONTENT_SCRIPT`, `PAGE_ACCESS`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Draw** via scroll Home (`#/`) to the **Design & Accessibility** workbench (color swatch ribbon); if tools are stacked, click **Spread N tool cards** to reveal the grid; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Draw`, `excalidraw`, `whiteboard`, `draw`, `excalidraw`); or the direct tool route `#/tools/design/draw`; or **All Tools** (`#/tools`) and filter by **Design** (prefer this over raw category hash URLs).
3. Make sure your active browser tab is a normal `http://` or `https://` web page. If the **Site Access Bar** appears at the top of the tool, click **Grant access** so the extension can read or interact with the active page.
4. Copy or export your output using the supported formats: JSON, CSS, SVG, PNG / JPEG / WebP, XML.

## Frontend Implementation
- **Files in Tool Directory (20, ~4054 LOC)**: `src/tools/design/draw/DrawCanvas.tsx`, `src/tools/design/draw/DrawSidebar.tsx`, `src/tools/design/draw/NameDialog.tsx`, `src/tools/design/draw/OverlayToolbar.tsx`, `src/tools/design/draw/PreviewCard.tsx`, `src/tools/design/draw/Tool.tsx`, `src/tools/design/draw/exportFile.ts`, `src/tools/design/draw/i18n.ts`, `src/tools/design/draw/importFile.ts`, `src/tools/design/draw/logic.ts`, `src/tools/design/draw/overlayToolbarMount.ts`, `src/tools/design/draw/pageDrawHost.ts`, `src/tools/design/draw/pageScrollCamera.ts`, `src/tools/design/draw/samples.ts`, `src/tools/design/draw/scene.ts` (+5 more)
- **UI Patterns Detected**: search/filter, sorting, empty state, error state
- **Core Dependencies**: `@/core/draw`, `@/core/draw/pageDrawSettings`, `@/core/draw/pageDrawState`, `@/core/messaging`, `@/core/messaging/messageService`, `@/core/recorder/format`, `@/core/recorder/session`, `@/core/recorder/types`

## Backend & Extension Messaging
- **Extension Messages Dispatched**: `PAGE_DRAW_PANEL_GET`, `PAGE_DRAW_PANEL_SET`, `RECORDER_DISCARD`, `RECORDER_RESTART`, `RECORDER_SET_MIC_MUTED`, `RECORDER_STATUS`, `RECORDER_STOP`
- **Background / Content Handlers**: `src/chrome/background/pageDraw/index.ts`, `src/chrome/background/recorder/index.ts`
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- **Site Access**: Requires active tab origin permission (`optional_host_permissions: <all_urls>`); cannot operate on `chrome://` or browser extension store pages.
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot inspect page**: Ensure the active tab is an `http://` or `https://` page, click **Grant access** in `SiteAccessBar`, and reload the page.
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/design/draw`.

## Related Tools & Documents
- **Related Tools**: Color Converter (`design.color-converter`, `#/tools/design/color-converter`), Color Picker (`design.color-picker`, `#/tools/design/color-picker`), Contrast Checker (`design.contrast-checker`, `#/tools/design/contrast-checker`), CSS & Color Studio (`design.css-color-studio`, `#/tools/design/css-color-studio`), CSS Generator (`design.css-generator`, `#/tools/design/css-generator`), Font Inspector (`design.font-inspector`, `#/tools/design/font-inspector`), Layout Wireframe (`design.layout-wireframe`, `#/tools/design/layout-wireframe`), Palette Generator (`design.palette-generator`, `#/tools/design/palette-generator`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
