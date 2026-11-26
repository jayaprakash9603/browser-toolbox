---
document_id: tool_design_css_generator
document_type: tool_documentation
module: design
tool: design.css-generator
tool_name: CSS Generator
category: design
subcategory: design
route: /tools/design/css-generator
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/design/registry.ts
  - src/tools/design/css-generator/Tool.tsx
  - src/tools/design/css-generator/LibraryDialog.tsx
  - src/tools/design/css-generator/Preview.tsx
  - src/tools/design/css-generator/catalog.ts
  - src/tools/design/css-generator/editors.tsx
  - src/tools/design/css-generator/effectEditors.tsx
  - src/tools/design/css-generator/effects.ts
  - src/tools/design/css-generator/fields.tsx
  - src/tools/design/css-generator/generators.ts
  - src/tools/design/css-generator/i18n.ts
  - src/tools/design/css-generator/library.ts
  - src/tools/design/css-generator/stage.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# CSS Generator (`design.css-generator`)

## Tool Identity
- **Tool ID**: `design.css-generator`
- **Tool Name**: CSS Generator
- **Category**: Design (`design`)
- **Home Workbench (UI label on `#/`)**: **Design & Accessibility** (`design-accessibility`)
- **Route**: `#/tools/design/css-generator`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/design/css-generator/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Member tab "CSS Generation" inside workspace `design.css-color-studio` (views: CSS Generation [`design.css-generator`], Contrast [`design.contrast-checker`], Color Conversion [`design.color-converter`], Palette Generator [`design.palette-generator`])
- **Search Keywords & Aliases**: gradient generator, ui style generator, css loader generator, css button generator, animated background, box shadow, border radius, glassmorphism, css generator, text shadow generator, clip path generator, css animation generator, flexbox generator, grid generator, css, gradient

## What It Does & Functionality
Generate complete UI styles (liquid glass, neumorphism, claymorphism, brutalism and more), animated backgrounds, button, hover, text and loader effects, plus gradients, shadows, shapes, animations and layouts. Save styles to a library and export them as one stylesheet.

- **Sub-Views / Tabs (18)**: UI styles (`ui-style`), Background effects (`background`), Button effects (`button`), Card hover effects (`hover`), Loaders (`loader`), Text effects (`text-effect`), Gradient (`gradient`), Glassmorphism (`glass`), Box shadow (`shadow`), Text shadow (`text-shadow`), Filters (`filter`), Border radius (`radius`), Border (`border`), Clip path (`clip-path`), Transform (`transform`), Animation (`animation`), Flexbox (`flexbox`), Grid (`grid`)
- **Supported Formats & Outputs**: CSS, XML, SVG, JSON
- **Extension Capabilities**: `SIDE_PANEL`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **CSS Generator** via scroll Home (`#/`) to the **Design & Accessibility** workbench (color swatch ribbon); if tools are stacked, click **Spread N tool cards** to reveal the grid; or the **CSS Generation** tab inside the **CSS & Color Studio** workspace (`#/tools/design/css-color-studio`); or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `CSS Generator`, `gradient generator`, `ui style generator`, `css`, `gradient`); or the direct tool route `#/tools/design/css-generator`; or **All Tools** (`#/tools`) and filter by **Design** (prefer this over raw category hash URLs).
3. Choose a mode or sub-view using the tool tabs: **UI styles** (`?tab=ui-style`), **Background effects** (`?tab=background`), **Button effects** (`?tab=button`), **Card hover effects** (`?tab=hover`), **Loaders** (`?tab=loader`), **Text effects** (`?tab=text-effect`), **Gradient** (`?tab=gradient`), **Glassmorphism** (`?tab=glass`), **Box shadow** (`?tab=shadow`), **Text shadow** (`?tab=text-shadow`), **Filters** (`?tab=filter`), **Border radius** (`?tab=radius`), **Border** (`?tab=border`), **Clip path** (`?tab=clip-path`), **Transform** (`?tab=transform`), **Animation** (`?tab=animation`), **Flexbox** (`?tab=flexbox`), **Grid** (`?tab=grid`).
4. Copy or export your output using the supported formats: CSS, XML, SVG, JSON.

### Deep-Link Command Palette Shortcuts
- **UI styles** -> `#/tools/design/css-generator?tab=ui-style`
- **Background effects** -> `#/tools/design/css-generator?tab=background`
- **Button effects** -> `#/tools/design/css-generator?tab=button`
- **Card hover effects** -> `#/tools/design/css-generator?tab=hover`
- **Loaders** -> `#/tools/design/css-generator?tab=loader`
- **Text effects** -> `#/tools/design/css-generator?tab=text-effect`
- **Gradient** -> `#/tools/design/css-generator?tab=gradient`
- **Glassmorphism** -> `#/tools/design/css-generator?tab=glass`
- **Box shadow** -> `#/tools/design/css-generator?tab=shadow`
- **Text shadow** -> `#/tools/design/css-generator?tab=text-shadow`
- **Filters** -> `#/tools/design/css-generator?tab=filter`
- **Border radius** -> `#/tools/design/css-generator?tab=radius`

## Frontend Implementation
- **Files in Tool Directory (12, ~4265 LOC)**: `src/tools/design/css-generator/LibraryDialog.tsx`, `src/tools/design/css-generator/Preview.tsx`, `src/tools/design/css-generator/Tool.tsx`, `src/tools/design/css-generator/catalog.ts`, `src/tools/design/css-generator/editors.tsx`, `src/tools/design/css-generator/effectEditors.tsx`, `src/tools/design/css-generator/effects.ts`, `src/tools/design/css-generator/fields.tsx`, `src/tools/design/css-generator/generators.ts`, `src/tools/design/css-generator/i18n.ts`, `src/tools/design/css-generator/library.ts`, `src/tools/design/css-generator/stage.ts`
- **UI Patterns Detected**: search/filter, sorting, loading state, empty state, error state
- **Core Dependencies**: `@/core/clipboard`, `@/core/constants`, `@/core/storage`
- **Feature Dependencies**: `@/features/netmon/download`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/design/css-generator`.

## Related Tools & Documents
- **Related Tools**: Contrast Checker (`design.contrast-checker`, `#/tools/design/contrast-checker`), Color Converter (`design.color-converter`, `#/tools/design/color-converter`), Palette Generator (`design.palette-generator`, `#/tools/design/palette-generator`), Color Picker (`design.color-picker`, `#/tools/design/color-picker`), CSS & Color Studio (`design.css-color-studio`, `#/tools/design/css-color-studio`), Draw (`design.draw`, `#/tools/design/draw`), Font Inspector (`design.font-inspector`, `#/tools/design/font-inspector`), Layout Wireframe (`design.layout-wireframe`, `#/tools/design/layout-wireframe`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
