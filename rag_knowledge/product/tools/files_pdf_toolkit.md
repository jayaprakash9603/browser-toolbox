---
document_id: tool_files_pdf_toolkit
document_type: tool_documentation
module: files
tool: files.pdf-toolkit
tool_name: PDF Toolkit
category: files
subcategory: files
route: /tools/files/pdf-toolkit
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/files/registry.ts
  - src/tools/files/pdf-toolkit/Tool.tsx
  - src/tools/files/pdf-toolkit/Catalog.tsx
  - src/tools/files/pdf-toolkit/ChoiceCards.tsx
  - src/tools/files/pdf-toolkit/ComparePanel.tsx
  - src/tools/files/pdf-toolkit/CompressPanel.tsx
  - src/tools/files/pdf-toolkit/ConvertPanel.tsx
  - src/tools/files/pdf-toolkit/CropPanel.tsx
  - src/tools/files/pdf-toolkit/DocumentChrome.tsx
  - src/tools/files/pdf-toolkit/EditorPage.tsx
  - src/tools/files/pdf-toolkit/FormFields.tsx
  - src/tools/files/pdf-toolkit/FormsPanel.tsx
  - src/tools/files/pdf-toolkit/HtmlToPdfPanel.tsx
  - src/tools/files/pdf-toolkit/ImagesToPdfPanel.tsx
  - src/chrome/background/scanCamera.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# PDF Toolkit (`files.pdf-toolkit`)

## Tool Identity
- **Tool ID**: `files.pdf-toolkit`
- **Tool Name**: PDF Toolkit
- **Category**: Files (`files`)
- **Home Workbench (UI label on `#/`)**: **Files, Media & Utilities** (`files-media`)
- **Route**: `#/tools/files/pdf-toolkit`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/files/pdf-toolkit/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: pdf editor, pdf viewer, merge pdf, combine pdf, split pdf, compress pdf, reduce pdf size, sign pdf, fill pdf form, pdf to jpg, pdf to png, pdf to word, pdf to text, rotate pdf, delete pdf pages, add page numbers

## What It Does & Functionality
Read, organize, merge, split, compress, sign, watermark, convert and password-protect PDFs — all on your device.

- **Supported Formats & Outputs**: PDF, PNG / JPEG / WebP, Markdown, SVG, HTML, GIF, Excel (XLSX), XML, Clipboard copy, JSON
- **Extension Capabilities**: `SIDE_PANEL`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **PDF Toolkit** via scroll Home (`#/`) to the **Files, Media & Utilities** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `PDF Toolkit`, `pdf editor`, `pdf viewer`, `pdf`, `merge`); or the direct tool route `#/tools/files/pdf-toolkit`; or **All Tools** (`#/tools`) and filter by **Files** (prefer this over raw category hash URLs).
3. Provide or paste your input into the available controls (e.g., "https://example.com/article", "<article>…</article>").
4. Run actions using the toolbar/panel controls such as **Aa**.
5. Copy or export your output using the supported formats: PDF, PNG / JPEG / WebP, Markdown, SVG, HTML, GIF, Excel (XLSX), XML, Clipboard copy, JSON.

## Frontend Implementation
- **Files in Tool Directory (56, ~10363 LOC)**: `src/tools/files/pdf-toolkit/Catalog.tsx`, `src/tools/files/pdf-toolkit/ChoiceCards.tsx`, `src/tools/files/pdf-toolkit/ComparePanel.tsx`, `src/tools/files/pdf-toolkit/CompressPanel.tsx`, `src/tools/files/pdf-toolkit/ConvertPanel.tsx`, `src/tools/files/pdf-toolkit/CropPanel.tsx`, `src/tools/files/pdf-toolkit/DocumentChrome.tsx`, `src/tools/files/pdf-toolkit/EditorPage.tsx`, `src/tools/files/pdf-toolkit/FormFields.tsx`, `src/tools/files/pdf-toolkit/FormsPanel.tsx`, `src/tools/files/pdf-toolkit/HtmlToPdfPanel.tsx`, `src/tools/files/pdf-toolkit/ImagesToPdfPanel.tsx`, `src/tools/files/pdf-toolkit/MarkdownPanel.tsx`, `src/tools/files/pdf-toolkit/MergePanel.tsx`, `src/tools/files/pdf-toolkit/OfficeToPdfPanel.tsx` (+41 more)
- **Primary Actions / Buttons**: Aa
- **Inputs / Form Controls**: https://example.com/article, <article>…</article>
- **UI Patterns Detected**: search/filter, sorting, loading state, empty state, error state
- **Core Dependencies**: `@/core/engines/ai/builtin`, `@/core/engines/files/document`, `@/core/engines/files/docx`, `@/core/engines/files/htmlBlocks`, `@/core/engines/files/office`, `@/core/engines/files/officeToPdf`, `@/core/engines/files/pdfImages`, `@/core/engines/files/pdfLayout`, `@/core/engines/files/pdfTable`, `@/core/engines/files/pdfText`, `@/core/engines/files/pptx`, `@/core/engines/files/xlsx`
- **Feature Dependencies**: `@/features/netmon/download`

## Backend & Extension Messaging
- **Extension Messages Dispatched**: `OFFSCREEN_CAMERA_FRAME`, `OFFSCREEN_CAMERA_SNAP`, `OFFSCREEN_CAMERA_START`, `OFFSCREEN_CAMERA_STOP`, `SCAN_CAMERA_PREPARE`, `SCAN_CAMERA_RELEASE`
- **Background / Content Handlers**: `src/chrome/background/scanCamera.ts`
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/files/pdf-toolkit`.

## Related Tools & Documents
- **Related Tools**: File Toolkit (`files.file-toolkit`, `#/tools/files/file-toolkit`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
