---
document_id: tool_design_palette_generator
document_type: tool_documentation
module: design
tool: design.palette-generator
tool_name: Palette Generator
category: design
subcategory: design
route: /tools/design/palette-generator
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/design/registry.ts
  - src/tools/design/palette-generator/Tool.tsx
  - src/tools/design/palette-generator/ContrastPanel.tsx
  - src/tools/design/palette-generator/ExportPanel.tsx
  - src/tools/design/palette-generator/HarmonyControls.tsx
  - src/tools/design/palette-generator/InspectPanel.tsx
  - src/tools/design/palette-generator/LibraryPanel.tsx
  - src/tools/design/palette-generator/PaletteStage.tsx
  - src/tools/design/palette-generator/PreviewPanel.tsx
  - src/tools/design/palette-generator/ScalesPanel.tsx
  - src/tools/design/palette-generator/i18n.ts
  - src/tools/design/palette-generator/labels.ts
  - src/tools/design/palette-generator/library.ts
  - src/tools/design/palette-generator/paletteModel.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Palette Generator (`design.palette-generator`)

## Tool Identity
- **Tool ID**: `design.palette-generator`
- **Tool Name**: Palette Generator
- **Category**: Design (`design`)
- **Home Workbench (UI label on `#/`)**: **Design & Accessibility** (`design-accessibility`)
- **Route**: `#/tools/design/palette-generator`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/design/palette-generator/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Member tab "Palette Generator" inside workspace `design.css-color-studio` (views: CSS Generation [`design.css-generator`], Contrast [`design.contrast-checker`], Color Conversion [`design.color-converter`], Palette Generator [`design.palette-generator`])
- **Search Keywords & Aliases**: color palette, color scheme, palette generator, color harmony, tailwind colors, color scale, image palette, palette, color, scheme, complementary, analogous, triadic, monochromatic, tailwind, tokens

## What It Does & Functionality
Build harmonious palettes with locks, OKLCH scales, WCAG contrast, color-vision checks, a live UI preview, exports and a curated library.

- **Supported Formats & Outputs**: SVG, JSON, XML, CSS, Clipboard copy
- **Extension Capabilities**: `SIDE_PANEL`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Palette Generator** via scroll Home (`#/`) to the **Design & Accessibility** workbench (color swatch ribbon); if tools are stacked, click **Spread N tool cards** to reveal the grid; or the **Palette Generator** tab inside the **CSS & Color Studio** workspace (`#/tools/design/css-color-studio`); or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Palette Generator`, `color palette`, `color scheme`, `palette`, `color`); or the direct tool route `#/tools/design/palette-generator`; or **All Tools** (`#/tools`) and filter by **Design** (prefer this over raw category hash URLs).
3. Copy or export your output using the supported formats: SVG, JSON, XML, CSS, Clipboard copy.

## Frontend Implementation
- **Files in Tool Directory (15, ~2601 LOC)**: `src/tools/design/palette-generator/ContrastPanel.tsx`, `src/tools/design/palette-generator/ExportPanel.tsx`, `src/tools/design/palette-generator/HarmonyControls.tsx`, `src/tools/design/palette-generator/InspectPanel.tsx`, `src/tools/design/palette-generator/LibraryPanel.tsx`, `src/tools/design/palette-generator/PaletteStage.tsx`, `src/tools/design/palette-generator/PreviewPanel.tsx`, `src/tools/design/palette-generator/ScalesPanel.tsx`, `src/tools/design/palette-generator/Tool.tsx`, `src/tools/design/palette-generator/i18n.ts`, `src/tools/design/palette-generator/labels.ts`, `src/tools/design/palette-generator/library.ts`, `src/tools/design/palette-generator/paletteModel.ts`, `src/tools/design/palette-generator/parts.tsx`, `src/tools/design/palette-generator/usePaletteHistory.ts`
- **UI Patterns Detected**: search/filter, sorting, table view, empty state, error state
- **Core Dependencies**: `@/core/engines/color`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/design/palette-generator`.

## Related Tools & Documents
- **Related Tools**: CSS Generator (`design.css-generator`, `#/tools/design/css-generator`), Contrast Checker (`design.contrast-checker`, `#/tools/design/contrast-checker`), Color Converter (`design.color-converter`, `#/tools/design/color-converter`), Color Picker (`design.color-picker`, `#/tools/design/color-picker`), CSS & Color Studio (`design.css-color-studio`, `#/tools/design/css-color-studio`), Draw (`design.draw`, `#/tools/design/draw`), Font Inspector (`design.font-inspector`, `#/tools/design/font-inspector`), Layout Wireframe (`design.layout-wireframe`, `#/tools/design/layout-wireframe`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
