---
document_id: tool_generators_qr_toolkit
document_type: tool_documentation
module: generators
tool: generators.qr-toolkit
tool_name: QR Code Toolkit
category: generators
subcategory: generators
route: /tools/generators/qr-toolkit
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/generators/registry.ts
  - src/tools/generators/qr-toolkit/Tool.tsx
  - src/tools/generators/qr-toolkit/BarcodePanel.tsx
  - src/tools/generators/qr-toolkit/BarcodeStage.tsx
  - src/tools/generators/qr-toolkit/ContentFields.tsx
  - src/tools/generators/qr-toolkit/DecodePanel.tsx
  - src/tools/generators/qr-toolkit/DesignPanel.tsx
  - src/tools/generators/qr-toolkit/QrArt.tsx
  - src/tools/generators/qr-toolkit/QrStage.tsx
  - src/tools/generators/qr-toolkit/barcodeModel.ts
  - src/tools/generators/qr-toolkit/i18n.ts
  - src/tools/generators/qr-toolkit/presetIcons.ts
  - src/tools/generators/qr-toolkit/qrModel.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# QR Code Toolkit (`generators.qr-toolkit`)

## Tool Identity
- **Tool ID**: `generators.qr-toolkit`
- **Tool Name**: QR Code Toolkit
- **Category**: Generators (`generators`)
- **Home Workbench (UI label on `#/`)**: **Files, Media & Utilities** (`files-media`)
- **Route**: `#/tools/generators/qr-toolkit`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/generators/qr-toolkit/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: qr code, qr generator, qr code generator, wifi qr, qr decoder, scan qr, qr, qrcode, qr code, wifi, barcode, generate, decode, scan

## What It Does & Functionality
Generate styled QR codes and linear barcodes (EAN, UPC, Code 128/39), customize colors and logos, and decode QR images.

- **Sub-Views / Tabs (3)**: Generate QR code (`generate`), Decode QR image (`decode`), Linear barcode (`barcode`)
- **Supported Formats & Outputs**: JSON, XML, SVG, PNG / JPEG / WebP, Clipboard copy
- **Extension Capabilities**: `SIDE_PANEL`, `COMMAND`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **QR Code Toolkit** via scroll Home (`#/`) to the **Files, Media & Utilities** workbench; or the **Popular tools** row near the top of Home; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `QR Code Toolkit`, `qr code`, `qr generator`, `qr`, `qrcode`); or the direct tool route `#/tools/generators/qr-toolkit`; or **All Tools** (`#/tools`) and filter by **Generators** (prefer this over raw category hash URLs).
3. Choose a mode or sub-view using the tool tabs: **Generate QR code** (`?tab=generate`), **Decode QR image** (`?tab=decode`), **Linear barcode** (`?tab=barcode`).
4. Provide or paste your input into the available controls (e.g., "https://example.com", "Home-5G", "name@example.com", "+1 555 123 4567", "https://").
5. Run actions using the toolbar/panel controls such as **PNG**, **SVG**.
6. Copy or export your output using the supported formats: JSON, XML, SVG, PNG / JPEG / WebP, Clipboard copy.

### Deep-Link Command Palette Shortcuts
- **Generate QR code** -> `#/tools/generators/qr-toolkit?tab=generate`
- **Decode QR image** -> `#/tools/generators/qr-toolkit?tab=decode`
- **Linear barcode** -> `#/tools/generators/qr-toolkit?tab=barcode`

## Frontend Implementation
- **Files in Tool Directory (12, ~3086 LOC)**: `src/tools/generators/qr-toolkit/BarcodePanel.tsx`, `src/tools/generators/qr-toolkit/BarcodeStage.tsx`, `src/tools/generators/qr-toolkit/ContentFields.tsx`, `src/tools/generators/qr-toolkit/DecodePanel.tsx`, `src/tools/generators/qr-toolkit/DesignPanel.tsx`, `src/tools/generators/qr-toolkit/QrArt.tsx`, `src/tools/generators/qr-toolkit/QrStage.tsx`, `src/tools/generators/qr-toolkit/Tool.tsx`, `src/tools/generators/qr-toolkit/barcodeModel.ts`, `src/tools/generators/qr-toolkit/i18n.ts`, `src/tools/generators/qr-toolkit/presetIcons.ts`, `src/tools/generators/qr-toolkit/qrModel.ts`
- **Primary Actions / Buttons**: PNG, SVG
- **Inputs / Form Controls**: https://example.com, Home-5G, name@example.com, +1 555 123 4567, https://, 48.8584, 2.2945
- **UI Patterns Detected**: search/filter, sorting, empty state, error state
- **Core Dependencies**: `@/core/clipboard/clipboardService`, `@/core/engines/barcode`, `@/core/engines/barcode/parse`, `@/core/engines/capture`, `@/core/engines/codes/decode`, `@/core/engines/image`, `@/core/engines/qrcode`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- **Local Extension Storage Keys**: `tbx.barcode.style`

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/generators/qr-toolkit`.

## Related Tools & Documents
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
