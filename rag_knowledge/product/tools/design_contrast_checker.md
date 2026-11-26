---
document_id: tool_design_contrast_checker
document_type: tool_documentation
module: design
tool: design.contrast-checker
tool_name: Contrast Checker
category: design
subcategory: design
route: /tools/design/contrast-checker
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/design/registry.ts
  - src/tools/design/contrast-checker/Tool.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Contrast Checker (`design.contrast-checker`)

## Tool Identity
- **Tool ID**: `design.contrast-checker`
- **Tool Name**: Contrast Checker
- **Category**: Design (`design`)
- **Home Workbench (UI label on `#/`)**: **Design & Accessibility** (`design-accessibility`)
- **Route**: `#/tools/design/contrast-checker`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/design/contrast-checker/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Member tab "Contrast" inside workspace `design.css-color-studio` (views: CSS Generation [`design.css-generator`], Contrast [`design.contrast-checker`], Color Conversion [`design.color-converter`], Palette Generator [`design.palette-generator`])
- **Search Keywords & Aliases**: contrast checker, wcag contrast, color contrast, accessibility contrast, contrast, wcag, accessibility, aa, aaa, color, ratio

## What It Does & Functionality
WCAG contrast ratio between foreground and background colors.

- **Extension Capabilities**: `SIDE_PANEL`, `CONTEXT_MENU`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Contrast Checker** via scroll Home (`#/`) to the **Design & Accessibility** workbench (color swatch ribbon); if tools are stacked, click **Spread N tool cards** to reveal the grid; or the **Contrast** tab inside the **CSS & Color Studio** workspace (`#/tools/design/css-color-studio`); or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Contrast Checker`, `contrast checker`, `wcag contrast`, `contrast`, `wcag`); or the direct tool route `#/tools/design/contrast-checker`; or **All Tools** (`#/tools`) and filter by **Design** (prefer this over raw category hash URLs).
3. Provide or paste your input into the available controls (e.g., "#1e293b").

## Frontend Implementation
- **Files in Tool Directory (1, ~99 LOC)**: `src/tools/design/contrast-checker/Tool.tsx`
- **Inputs / Form Controls**: #1e293b
- **Core Dependencies**: `@/core/engines/color`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/design/contrast-checker`.

## Related Tools & Documents
- **Related Tools**: CSS Generator (`design.css-generator`, `#/tools/design/css-generator`), Color Converter (`design.color-converter`, `#/tools/design/color-converter`), Palette Generator (`design.palette-generator`, `#/tools/design/palette-generator`), Color Picker (`design.color-picker`, `#/tools/design/color-picker`), CSS & Color Studio (`design.css-color-studio`, `#/tools/design/css-color-studio`), Draw (`design.draw`, `#/tools/design/draw`), Font Inspector (`design.font-inspector`, `#/tools/design/font-inspector`), Layout Wireframe (`design.layout-wireframe`, `#/tools/design/layout-wireframe`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
