---
document_id: tool_design_font_inspector
document_type: tool_documentation
module: design
tool: design.font-inspector
tool_name: Font Inspector
category: design
subcategory: design
route: /tools/design/font-inspector
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/design/registry.ts
  - src/tools/design/font-inspector/Tool.tsx
  - src/tools/design/font-inspector/i18n.ts
  - src/chrome/background/fontInspector.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Font Inspector (`design.font-inspector`)

## Tool Identity
- **Tool ID**: `design.font-inspector`
- **Tool Name**: Font Inspector
- **Category**: Design (`design`)
- **Home Workbench (UI label on `#/`)**: **Design & Accessibility** (`design-accessibility`)
- **Route**: `#/tools/design/font-inspector`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/design/font-inspector/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: font inspector, what font, whatfont, font, typography, inspector

## What It Does & Functionality
Hover any text on the page to see font family, size, weight, and line height.

- **Extension Capabilities**: `SIDE_PANEL`, `CONTENT_SCRIPT`, `PAGE_ACCESS`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Font Inspector** via scroll Home (`#/`) to the **Design & Accessibility** workbench (color swatch ribbon); if tools are stacked, click **Spread N tool cards** to reveal the grid; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Font Inspector`, `font inspector`, `what font`, `whatfont`, `font`); or the direct tool route `#/tools/design/font-inspector`; or **All Tools** (`#/tools`) and filter by **Design** (prefer this over raw category hash URLs).
3. Make sure your active browser tab is a normal `http://` or `https://` web page. If the **Site Access Bar** appears at the top of the tool, click **Grant access** so the extension can read or interact with the active page.

### Deep-Link Command Palette Shortcuts
- **Font inspector** -> `#/tools/design/font-inspector?`

## Frontend Implementation
- **Files in Tool Directory (2, ~82 LOC)**: `src/tools/design/font-inspector/Tool.tsx`, `src/tools/design/font-inspector/i18n.ts`
- **Core Dependencies**: `@/core/design/fontInspectorState`, `@/core/messaging/messageService`

## Backend & Extension Messaging
- **Extension Messages Dispatched**: `FONT_INSPECTOR_PANEL_GET`, `FONT_INSPECTOR_PANEL_SET`
- **Background / Content Handlers**: `src/chrome/background/fontInspector.ts`
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- **Site Access**: Requires active tab origin permission (`optional_host_permissions: <all_urls>`); cannot operate on `chrome://` or browser extension store pages.
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot inspect page**: Ensure the active tab is an `http://` or `https://` page, click **Grant access** in `SiteAccessBar`, and reload the page.
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/design/font-inspector`.

## Related Tools & Documents
- **Related Tools**: Color Converter (`design.color-converter`, `#/tools/design/color-converter`), Color Picker (`design.color-picker`, `#/tools/design/color-picker`), Contrast Checker (`design.contrast-checker`, `#/tools/design/contrast-checker`), CSS & Color Studio (`design.css-color-studio`, `#/tools/design/css-color-studio`), CSS Generator (`design.css-generator`, `#/tools/design/css-generator`), Draw (`design.draw`, `#/tools/design/draw`), Layout Wireframe (`design.layout-wireframe`, `#/tools/design/layout-wireframe`), Palette Generator (`design.palette-generator`, `#/tools/design/palette-generator`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
