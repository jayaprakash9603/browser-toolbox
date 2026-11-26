---
document_id: tool_design_responsive_viewer
document_type: tool_documentation
module: design
tool: design.responsive-viewer
tool_name: Responsive Viewer
category: design
subcategory: design
route: /tools/design/responsive-viewer
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/design/registry.ts
  - src/tools/design/responsive-viewer/Tool.tsx
  - src/tools/design/responsive-viewer/ControlsFold.tsx
  - src/tools/design/responsive-viewer/CustomBuilder.tsx
  - src/tools/design/responsive-viewer/DeviceCard.tsx
  - src/tools/design/responsive-viewer/DevicePicker.tsx
  - src/tools/design/responsive-viewer/DeviceViewer.tsx
  - src/tools/design/responsive-viewer/Studio.tsx
  - src/tools/design/responsive-viewer/annotations.tsx
  - src/tools/design/responsive-viewer/catalog-mockups.generated.ts
  - src/tools/design/responsive-viewer/catalog.ts
  - src/tools/design/responsive-viewer/chassis.ts
  - src/tools/design/responsive-viewer/devices.ts
  - src/tools/design/responsive-viewer/emulate.ts
  - src/chrome/background/recorder/index.ts
  - src/chrome/background/responsiveViewer/emulation.ts
  - src/chrome/background/responsiveViewer/messages.ts
  - src/chrome/background/responsiveViewerFraming.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Responsive Viewer (`design.responsive-viewer`)

## Tool Identity
- **Tool ID**: `design.responsive-viewer`
- **Tool Name**: Responsive Viewer
- **Category**: Design (`design`)
- **Home Workbench (UI label on `#/`)**: **Design & Accessibility** (`design-accessibility`)
- **Route**: `#/tools/design/responsive-viewer`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/design/responsive-viewer/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: responsive viewer, device preview, mobile simulator, responsive, viewport, mobile, simulator, iframe, devices, breakpoint, tablet, rotate, device frame, iphone, android

## What It Does & Functionality
Local Mobile Simulator and multi-device viewport previewer with realistic device frames, rotation, side-by-side comparison, screenshots, and screen recording — running 100% locally without cloud devices.

**Problem Solved**: Lets designers and developers test responsive layouts, touch emulation, and mobile frames on any web page directly inside Chrome without external device farms.

- **Supported Formats & Outputs**: SVG, PNG / JPEG / WebP, CSS, JSON, Clipboard copy, WebM / Video, GIF, PDF, HTML
- **Extension Capabilities**: `SIDE_PANEL`, `CONTEXT_MENU`, `COMMAND`, `SCREEN_CAPTURE`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **Responsive Viewer** from the **Design & Accessibility** Home section, Command Palette (`Ctrl+K` -> `Responsive Viewer` / `mobile simulator`), or route `#/tools/design/responsive-viewer`.
2. You can also launch the simulator directly from any HTTP(S) page via the in-page trigger (`src/simulator-host/content/in-page-trigger.ts`), the context menu, or the global `open-mobile-simulator` shortcut.
3. Choose a phone/tablet frame, toggle portrait/landscape rotation, compare multiple viewports in Studio mode, or capture screenshots and recordings locally.

### Deep-Link Command Palette Shortcuts
- **Responsive preview** -> `#/tools/design/responsive-viewer?`
- **Open Mobile Simulator** -> `#/tools/design/responsive-viewer?studio=1`

## Frontend Implementation
- **Files in Tool Directory (26, ~6021 LOC)**: `src/tools/design/responsive-viewer/ControlsFold.tsx`, `src/tools/design/responsive-viewer/CustomBuilder.tsx`, `src/tools/design/responsive-viewer/DeviceCard.tsx`, `src/tools/design/responsive-viewer/DevicePicker.tsx`, `src/tools/design/responsive-viewer/DeviceViewer.tsx`, `src/tools/design/responsive-viewer/Studio.tsx`, `src/tools/design/responsive-viewer/Tool.tsx`, `src/tools/design/responsive-viewer/annotations.tsx`, `src/tools/design/responsive-viewer/catalog-mockups.generated.ts`, `src/tools/design/responsive-viewer/catalog.ts`, `src/tools/design/responsive-viewer/chassis.ts`, `src/tools/design/responsive-viewer/devices.ts`, `src/tools/design/responsive-viewer/emulate.ts`, `src/tools/design/responsive-viewer/frames.tsx`, `src/tools/design/responsive-viewer/framing.ts` (+11 more)
- **UI Patterns Detected**: search/filter, sorting, empty state, error state
- **Core Dependencies**: `@/core/engines/capture`, `@/core/messaging`, `@/core/permissions/siteAccess`, `@/core/recorder/mime`, `@/core/recorder/settings`, `@/core/recorder/types`, `@/core/screenshot/export`
- **Feature Dependencies**: `@/features/recorder/useRecorder`

## Backend & Extension Messaging
- **Extension Messages Dispatched**: `RECORDER_PAUSE`, `RECORDER_RESUME`, `RECORDER_START`, `RECORDER_STOP`, `RV_EMULATE_START`, `RV_EMULATE_STOP`, `RV_FRAMING_SET`, `SIMULATOR_OPEN_OVERLAY`
- **Background / Content Handlers**: `src/chrome/background/recorder/index.ts`, `src/chrome/background/responsiveViewer/emulation.ts`, `src/chrome/background/responsiveViewer/messages.ts`, `src/chrome/background/responsiveViewerFraming.ts`
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- **Local Extension Storage Keys**: `tbx.rv.controlsFolded`

## Permissions, Integrations & Limitations

### Known Limitations & Implementation Status
- Sites that send strict `X-Frame-Options` or restrictive CORP/CSP framing headers may still block embedded iframe previews even when framing rules are active.
- Built on the frozen upstream Mobile Simulator core (`vendor/mobile-simulator/**`), customized strictly through One Panel host overrides in `src/simulator-host/` and `src/chrome/background/responsiveViewer/`.

## Troubleshooting
- **Blank iframe inside device frame**: The target website blocks iframe embedding via CSP `frame-ancestors` or `X-Frame-Options`; test using the standalone simulator tab (`simulator.html`) or on localhost.

## Related Tools & Documents
- **Related Tools**: Color Converter (`design.color-converter`, `#/tools/design/color-converter`), Color Picker (`design.color-picker`, `#/tools/design/color-picker`), Contrast Checker (`design.contrast-checker`, `#/tools/design/contrast-checker`), CSS & Color Studio (`design.css-color-studio`, `#/tools/design/css-color-studio`), CSS Generator (`design.css-generator`, `#/tools/design/css-generator`), Draw (`design.draw`, `#/tools/design/draw`), Font Inspector (`design.font-inspector`, `#/tools/design/font-inspector`), Layout Wireframe (`design.layout-wireframe`, `#/tools/design/layout-wireframe`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/integrations/chrome_extension_apis.md`
