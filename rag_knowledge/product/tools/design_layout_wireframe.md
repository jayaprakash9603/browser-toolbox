---
document_id: tool_design_layout_wireframe
document_type: tool_documentation
module: design
tool: design.layout-wireframe
tool_name: Layout Wireframe
category: design
subcategory: design
route: /tools/design/layout-wireframe
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/design/registry.ts
  - src/tools/design/layout-wireframe/Tool.tsx
  - src/tools/design/layout-wireframe/i18n.ts
  - src/chrome/background/elementInspector.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Layout Wireframe (`design.layout-wireframe`)

## Tool Identity
- **Tool ID**: `design.layout-wireframe`
- **Tool Name**: Layout Wireframe
- **Category**: Design (`design`)
- **Home Workbench (UI label on `#/`)**: **Design & Accessibility** (`design-accessibility`)
- **Route**: `#/tools/design/layout-wireframe`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/design/layout-wireframe/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: layout wireframe, css outline, page inspector, visual editor, pesticide, outline, wireframe, layout, debug, inspect, inspector, css, box model, edit, move, resize

## What It Does & Functionality
Outline the page, hover to see any element’s CSS, and select elements to edit, move or resize them live.

- **Supported Formats & Outputs**: CSS, Clipboard copy
- **Extension Capabilities**: `SIDE_PANEL`, `CONTENT_SCRIPT`, `PAGE_ACCESS`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Layout Wireframe** via scroll Home (`#/`) to the **Design & Accessibility** workbench (color swatch ribbon); if tools are stacked, click **Spread N tool cards** to reveal the grid; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Layout Wireframe`, `layout wireframe`, `css outline`, `pesticide`, `outline`); or the direct tool route `#/tools/design/layout-wireframe`; or **All Tools** (`#/tools`) and filter by **Design** (prefer this over raw category hash URLs).
3. Make sure your active browser tab is a normal `http://` or `https://` web page. If the **Site Access Bar** appears at the top of the tool, click **Grant access** so the extension can read or interact with the active page.
4. Copy or export your output using the supported formats: CSS, Clipboard copy.

### Deep-Link Command Palette Shortcuts
- **Wireframe** -> `#/tools/design/layout-wireframe?`

## Frontend Implementation
- **Files in Tool Directory (2, ~366 LOC)**: `src/tools/design/layout-wireframe/Tool.tsx`, `src/tools/design/layout-wireframe/i18n.ts`
- **UI Patterns Detected**: search/filter, empty state, error state
- **Core Dependencies**: `@/core/clipboard`, `@/core/constants`, `@/core/messaging/messageService`, `@/core/messaging/types`, `@/core/storage`

## Backend & Extension Messaging
- **Extension Messages Dispatched**: `PAGE_INSPECTOR_ACTION`, `PAGE_INSPECTOR_GET`, `PAGE_INSPECTOR_PANEL_SET`, `PAGE_INSPECTOR_SET`
- **Background / Content Handlers**: `src/chrome/background/elementInspector.ts`
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- **Site Access**: Requires active tab origin permission (`optional_host_permissions: <all_urls>`); cannot operate on `chrome://` or browser extension store pages.
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot inspect page**: Ensure the active tab is an `http://` or `https://` page, click **Grant access** in `SiteAccessBar`, and reload the page.
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/design/layout-wireframe`.

## Related Tools & Documents
- **Related Tools**: Color Converter (`design.color-converter`, `#/tools/design/color-converter`), Color Picker (`design.color-picker`, `#/tools/design/color-picker`), Contrast Checker (`design.contrast-checker`, `#/tools/design/contrast-checker`), CSS & Color Studio (`design.css-color-studio`, `#/tools/design/css-color-studio`), CSS Generator (`design.css-generator`, `#/tools/design/css-generator`), Draw (`design.draw`, `#/tools/design/draw`), Font Inspector (`design.font-inspector`, `#/tools/design/font-inspector`), Palette Generator (`design.palette-generator`, `#/tools/design/palette-generator`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
