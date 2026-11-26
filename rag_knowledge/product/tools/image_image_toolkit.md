---
document_id: tool_image_image_toolkit
document_type: tool_documentation
module: image
tool: image.image-toolkit
tool_name: Image Toolkit
category: image
subcategory: image
route: /tools/image/image-toolkit
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/image/registry.ts
  - src/tools/image/image-toolkit/Tool.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Image Toolkit (`image.image-toolkit`)

## Tool Identity
- **Tool ID**: `image.image-toolkit`
- **Tool Name**: Image Toolkit
- **Category**: Image (`image`)
- **Home Workbench (UI label on `#/`)**: **Files, Media & Utilities** (`files-media`)
- **Route**: `#/tools/image/image-toolkit`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/image/image-toolkit/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Hub for workspace `image.image-toolkit` (views: Discovery [`web.image-links`], Editing [`image.image-toolkit`])
- **Search Keywords & Aliases**: image resize, image converter, image to base64, compress image, crop image, png to jpg, image, resize, crop, convert, png, jpg, webp, base64, metadata

## What It Does & Functionality
Resize, crop, convert, inspect and encode images locally.

- **Sub-Views / Tabs (5)**: resize (`resize`), crop (`crop`), convert (`convert`), Base64 (`base64`), info (`info`)
- **Supported Formats & Outputs**: PNG / JPEG / WebP
- **Extension Capabilities**: `SIDE_PANEL`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Image Toolkit** via scroll Home (`#/`) to the **Files, Media & Utilities** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Image Toolkit`, `image resize`, `image converter`, `image`, `resize`); or the direct tool route `#/tools/image/image-toolkit`; or **All Tools** (`#/tools`) and filter by **Image** (prefer this over raw category hash URLs).
3. Choose a mode or sub-view using the tool tabs: **resize** (`?tab=resize`), **crop** (`?tab=crop`), **convert** (`?tab=convert`), **Base64** (`?tab=base64`), **info** (`?tab=info`).
4. Copy or export your output using the supported formats: PNG / JPEG / WebP.

### Deep-Link Command Palette Shortcuts
- **Resize** -> `#/tools/image/image-toolkit?tab=resize`
- **Crop** -> `#/tools/image/image-toolkit?tab=crop`
- **Convert** -> `#/tools/image/image-toolkit?tab=convert`
- **Base64** -> `#/tools/image/image-toolkit?tab=base64`
- **Info** -> `#/tools/image/image-toolkit?tab=info`

## Frontend Implementation
- **Files in Tool Directory (1, ~265 LOC)**: `src/tools/image/image-toolkit/Tool.tsx`
- **UI Patterns Detected**: error state
- **Core Dependencies**: `@/core/engines/capture`, `@/core/engines/image`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/image/image-toolkit`.

## Related Tools & Documents
- **Related Tools**: Image Links (`web.image-links`, `#/tools/web/image-links`), Image Downloader (`image.image-downloader`, `#/tools/image/image-downloader`), Save Image As Type (`image.save-as-type`, `#/tools/image/save-as-type`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
