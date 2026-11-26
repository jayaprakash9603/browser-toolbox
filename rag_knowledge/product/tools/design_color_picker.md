---
document_id: tool_design_color_picker
document_type: tool_documentation
module: design
tool: design.color-picker
tool_name: Color Picker
category: design
subcategory: design
route: /tools/design/color-picker
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/design/registry.ts
  - src/tools/design/color-picker/Tool.tsx
  - src/tools/design/color-picker/eyedropper.ts
  - src/tools/design/color-picker/hooks.ts
  - src/tools/design/color-picker/i18n.ts
  - src/chrome/background/colorPicker/index.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Color Picker (`design.color-picker`)

## Tool Identity
- **Tool ID**: `design.color-picker`
- **Tool Name**: Color Picker
- **Category**: Design (`design`)
- **Home Workbench (UI label on `#/`)**: **Design & Accessibility** (`design-accessibility`)
- **Route**: `#/tools/design/color-picker`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/design/color-picker/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: color picker, eyedropper, pick color, color dropper, color, picker, eyedropper, screen, swatch, loupe, shades, contrast, history

## What It Does & Functionality
Pick colors from any web page with an eyedropper loupe, copy values in multiple formats, and browse history and contrast helpers.

**Problem Solved**: Lets designers and developers sample on-screen colors without leaving the side panel or opening DevTools.

- **Supported Formats & Outputs**: Clipboard copy
- **Extension Capabilities**: `SIDE_PANEL`, `CONTEXT_MENU`, `COMMAND`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Fastest path: **Command Palette** (`Ctrl+K` / `Cmd+K`) → type `Color Picker`, `eyedropper`, or `pick color` → Enter.
2. From Home (`#/`): use the **Popular tools** row, or scroll to the **Design & Accessibility** workbench (color swatch ribbon). If design tool cards are stacked, click **Spread N tool cards** to reveal **Color Picker** in the grid.
3. Direct route: `#/tools/design/color-picker`.
4. On the tool page, start the screen eyedropper / pick actions and copy HEX, RGB, or HSL to the clipboard.
5. Do **not** tell users to open a non-existent "Design & Accessibility" top-level menu item outside Home — navigation is via Home workbench tiles, Popular tools, Command Palette, or the tool route above (not `#/categories/design`).

## Frontend Implementation
- **Files in Tool Directory (4, ~622 LOC)**: `src/tools/design/color-picker/Tool.tsx`, `src/tools/design/color-picker/eyedropper.ts`, `src/tools/design/color-picker/hooks.ts`, `src/tools/design/color-picker/i18n.ts`
- **UI Patterns Detected**: search/filter, empty state, error state
- **Core Dependencies**: `@/core/color-picker/model`, `@/core/color-picker/storage`, `@/core/engines/color`, `@/core/messaging`
- **Feature Dependencies**: `@/features/shortcuts/useShortcutDisplay`

## Backend & Extension Messaging
- **Extension Messages Dispatched**: `COLOR_PICK_SCREEN`, `COLOR_PICK_START`
- **Background / Content Handlers**: `src/chrome/background/colorPicker/index.ts`
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations

### Known Limitations & Implementation Status
- Eyedropper capture requires normal page access on `http://` or `https://` tabs.

## Troubleshooting
- **Tool not visible on Home**: Use Command Palette or `#/tools/design/color-picker`; check that the Design workbench deck is spread, not stacked.

## Related Tools & Documents
- **Related Tools**: Color Converter (`design.color-converter`, `#/tools/design/color-converter`), Contrast Checker (`design.contrast-checker`, `#/tools/design/contrast-checker`), CSS & Color Studio (`design.css-color-studio`, `#/tools/design/css-color-studio`), CSS Generator (`design.css-generator`, `#/tools/design/css-generator`), Draw (`design.draw`, `#/tools/design/draw`), Font Inspector (`design.font-inspector`, `#/tools/design/font-inspector`), Layout Wireframe (`design.layout-wireframe`, `#/tools/design/layout-wireframe`), Palette Generator (`design.palette-generator`, `#/tools/design/palette-generator`)
- **Related Knowledge Docs**: `product/guides/tool_intent_routing.md`, `product/navigation.md`
