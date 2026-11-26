---
document_id: tool_image_image_downloader
document_type: tool_documentation
module: image
tool: image.image-downloader
tool_name: Image Downloader
category: image
subcategory: image
route: /tools/image/image-downloader
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/image/registry.ts
  - src/tools/image/image-downloader/Tool.tsx
  - src/tools/image/image-downloader/i18n.ts
  - src/tools/image/image-downloader/service.ts
  - src/chrome/background/imageDownloadJob.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Image Downloader (`image.image-downloader`)

## Tool Identity
- **Tool ID**: `image.image-downloader`
- **Tool Name**: Image Downloader
- **Category**: Image (`image`)
- **Home Workbench (UI label on `#/`)**: **Files, Media & Utilities** (`files-media`)
- **Route**: `#/tools/image/image-downloader`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/image/image-downloader/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: image downloader, bulk image save, download images from page, bulk download images, save all images, image grabber, download pictures, image downloader

## What It Does & Functionality
Browse, filter, and download multiple images from the active page.

- **Supported Formats & Outputs**: CSS, SVG
- **Extension Capabilities**: `SIDE_PANEL`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Image Downloader** via scroll Home (`#/`) to the **Files, Media & Utilities** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Image Downloader`, `image downloader`, `bulk image save`, `bulk download images`, `save all images`); or the direct tool route `#/tools/image/image-downloader`; or **All Tools** (`#/tools`) and filter by **Image** (prefer this over raw category hash URLs).
3. Copy or export your output using the supported formats: CSS, SVG.

### Deep-Link Command Palette Shortcuts
- **Filters** -> `#/tools/image/image-downloader?`
- **ZIP download** -> `#/tools/image/image-downloader?mode=zip`

## Frontend Implementation
- **Files in Tool Directory (3, ~644 LOC)**: `src/tools/image/image-downloader/Tool.tsx`, `src/tools/image/image-downloader/i18n.ts`, `src/tools/image/image-downloader/service.ts`
- **UI Patterns Detected**: search/filter, error state
- **Core Dependencies**: `@/core/engines/imageDownloader`, `@/core/messaging/messageService`, `@/core/messaging/types`, `@/core/permissions/siteAccess`, `@/core/registry`
- **Feature Dependencies**: `@/features/image-download-job/useImageDownloadJob`, `@/features/image/useImageDownloaderSettings`

## Backend & Extension Messaging
- **Extension Messages Dispatched**: `CANCEL_IMAGE_DOWNLOAD_JOB`, `SCAN_PAGE_IMAGES`, `START_IMAGE_DOWNLOAD_JOB`
- **Background / Content Handlers**: `src/chrome/background/imageDownloadJob.ts`
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/image/image-downloader`.

## Related Tools & Documents
- **Related Tools**: Image Toolkit (`image.image-toolkit`, `#/tools/image/image-toolkit`), Save Image As Type (`image.save-as-type`, `#/tools/image/save-as-type`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
