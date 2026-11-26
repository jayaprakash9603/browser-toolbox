---
document_id: tool_image_save_as_type
document_type: tool_documentation
module: image
tool: image.save-as-type
tool_name: Save Image As Type
category: image
subcategory: image
route: /tools/image/save-as-type
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/image/registry.ts
  - src/tools/image/save-as-type/Tool.tsx
  - src/tools/image/save-as-type/FormatList.tsx
  - src/tools/image/save-as-type/MenuPreview.tsx
  - src/tools/image/save-as-type/OutputPanel.tsx
  - src/tools/image/save-as-type/SavingPanel.tsx
  - src/tools/image/save-as-type/StatusBar.tsx
  - src/tools/image/save-as-type/TryItPanel.tsx
  - src/tools/image/save-as-type/formatMeta.ts
  - src/tools/image/save-as-type/i18n.ts
  - src/tools/image/save-as-type/parts.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Save Image As Type (`image.save-as-type`)

## Tool Identity
- **Tool ID**: `image.save-as-type`
- **Tool Name**: Save Image As Type
- **Category**: Image (`image`)
- **Home Workbench (UI label on `#/`)**: **Files, Media & Utilities** (`files-media`)
- **Route**: `#/tools/image/save-as-type`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/image/save-as-type/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: save image as type, image format converter, save as jpg, save as png, save image, download image, jpg, png, pdf, webp, gif, convert, context menu, resize, quality, compress

## What It Does & Functionality
Right-click any image and save as JPG, PNG, WebP, GIF, or PDF — converted locally, with menu order, a one-click format, quality, resize, file naming and a live size comparison.

- **Supported Formats & Outputs**: PDF, PNG / JPEG / WebP
- **Extension Capabilities**: `CONTEXT_MENU`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Save Image As Type** via scroll Home (`#/`) to the **Files, Media & Utilities** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Save Image As Type`, `save image as type`, `image format converter`, `save image`, `download image`); or the direct tool route `#/tools/image/save-as-type`; or **All Tools** (`#/tools`) and filter by **Image** (prefer this over raw category hash URLs).
3. Copy or export your output using the supported formats: PDF, PNG / JPEG / WebP.

## Frontend Implementation
- **Files in Tool Directory (10, ~1333 LOC)**: `src/tools/image/save-as-type/FormatList.tsx`, `src/tools/image/save-as-type/MenuPreview.tsx`, `src/tools/image/save-as-type/OutputPanel.tsx`, `src/tools/image/save-as-type/SavingPanel.tsx`, `src/tools/image/save-as-type/StatusBar.tsx`, `src/tools/image/save-as-type/Tool.tsx`, `src/tools/image/save-as-type/TryItPanel.tsx`, `src/tools/image/save-as-type/formatMeta.ts`, `src/tools/image/save-as-type/i18n.ts`, `src/tools/image/save-as-type/parts.tsx`
- **UI Patterns Detected**: search/filter, loading state, error state
- **Core Dependencies**: `@/core/imageConvert`
- **Feature Dependencies**: `@/features/image/useSaveImageAsSettings`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- **Local Extension Storage Keys**: `tbx.save-image-as.details`

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/image/save-as-type`.

## Related Tools & Documents
- **Related Tools**: Image Downloader (`image.image-downloader`, `#/tools/image/image-downloader`), Image Toolkit (`image.image-toolkit`, `#/tools/image/image-toolkit`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
