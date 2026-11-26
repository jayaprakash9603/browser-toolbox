---
document_id: tool_files_file_toolkit
document_type: tool_documentation
module: files
tool: files.file-toolkit
tool_name: File Toolkit
category: files
subcategory: files
route: /tools/files/file-toolkit
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/files/registry.ts
  - src/tools/files/file-toolkit/Tool.tsx
  - src/tools/files/file-toolkit/ArchivePanel.tsx
  - src/tools/files/file-toolkit/ConvertPanel.tsx
  - src/tools/files/file-toolkit/CsvTableView.tsx
  - src/tools/files/file-toolkit/FileSummaryCard.tsx
  - src/tools/files/file-toolkit/ImagesPdfPanel.tsx
  - src/tools/files/file-toolkit/InspectPanel.tsx
  - src/tools/files/file-toolkit/ToolkitChrome.tsx
  - src/tools/files/file-toolkit/ViewPanel.tsx
  - src/tools/files/file-toolkit/WritePanel.tsx
  - src/tools/files/file-toolkit/controls.tsx
  - src/tools/files/file-toolkit/convert.ts
  - src/tools/files/file-toolkit/fileKinds.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# File Toolkit (`files.file-toolkit`)

## Tool Identity
- **Tool ID**: `files.file-toolkit`
- **Tool Name**: File Toolkit
- **Category**: Files (`files`)
- **Home Workbench (UI label on `#/`)**: **Files, Media & Utilities** (`files-media`)
- **Route**: `#/tools/files/file-toolkit`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/files/file-toolkit/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: file converter, text to pdf, text to word, markdown to pdf, csv to excel, image to pdf, image converter, zip files, unzip, gzip file, sha256 checksum, file to base64, csv viewer, json viewer, file, convert

## What It Does & Functionality
Batch convert files, turn text into PDF or Word, combine images into a PDF, zip, gzip and inspect files — all locally.

- **Sub-Views / Tabs (6)**: Batch convert files (`convert`), Text to PDF or Word (`write`), Images to PDF (`pdf`), ZIP and GZIP (`archive`), Checksum and file info (`inspect`), View CSV, JSON and text (`view`)
- **Supported Formats & Outputs**: JSON, CSV, Excel (XLSX), SQL, PDF, Markdown, XML, YAML, HTML, PNG / JPEG / WebP, SVG, CSS
- **Extension Capabilities**: `SIDE_PANEL`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **File Toolkit** via scroll Home (`#/`) to the **Files, Media & Utilities** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `File Toolkit`, `file converter`, `text to pdf`, `file`, `convert`); or the direct tool route `#/tools/files/file-toolkit`; or **All Tools** (`#/tools`) and filter by **Files** (prefer this over raw category hash URLs).
3. Choose a mode or sub-view using the tool tabs: **Batch convert files** (`?tab=convert`), **Text to PDF or Word** (`?tab=write`), **Images to PDF** (`?tab=pdf`), **ZIP and GZIP** (`?tab=archive`), **Checksum and file info** (`?tab=inspect`), **View CSV, JSON and text** (`?tab=view`).
4. Copy or export your output using the supported formats: JSON, CSV, Excel (XLSX), SQL, PDF, Markdown, XML, YAML, HTML, PNG / JPEG / WebP, SVG, CSS.

### Deep-Link Command Palette Shortcuts
- **Batch convert files** -> `#/tools/files/file-toolkit?tab=convert`
- **Text to PDF or Word** -> `#/tools/files/file-toolkit?tab=write`
- **Images to PDF** -> `#/tools/files/file-toolkit?tab=pdf`
- **ZIP and GZIP** -> `#/tools/files/file-toolkit?tab=archive`
- **Checksum and file info** -> `#/tools/files/file-toolkit?tab=inspect`
- **View CSV, JSON and text** -> `#/tools/files/file-toolkit?tab=view`

## Frontend Implementation
- **Files in Tool Directory (15, ~3122 LOC)**: `src/tools/files/file-toolkit/ArchivePanel.tsx`, `src/tools/files/file-toolkit/ConvertPanel.tsx`, `src/tools/files/file-toolkit/CsvTableView.tsx`, `src/tools/files/file-toolkit/FileSummaryCard.tsx`, `src/tools/files/file-toolkit/ImagesPdfPanel.tsx`, `src/tools/files/file-toolkit/InspectPanel.tsx`, `src/tools/files/file-toolkit/Tool.tsx`, `src/tools/files/file-toolkit/ToolkitChrome.tsx`, `src/tools/files/file-toolkit/ViewPanel.tsx`, `src/tools/files/file-toolkit/WritePanel.tsx`, `src/tools/files/file-toolkit/controls.tsx`, `src/tools/files/file-toolkit/convert.ts`, `src/tools/files/file-toolkit/fileKinds.ts`, `src/tools/files/file-toolkit/i18n.ts`, `src/tools/files/file-toolkit/modes.ts`
- **UI Patterns Detected**: search/filter, sorting, table view, loading state, empty state, error state
- **Core Dependencies**: `@/core/engines/csv`, `@/core/engines/files/archive`, `@/core/engines/files/data`, `@/core/engines/files/document`, `@/core/engines/files/docx`, `@/core/engines/files/inspect`, `@/core/engines/files/kinds`, `@/core/engines/files/pdfImages`, `@/core/engines/files/pdfLayout`, `@/core/engines/files/pdfTable`, `@/core/engines/files/pdfText`, `@/core/engines/files/xlsx`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/files/file-toolkit`.

## Related Tools & Documents
- **Related Tools**: PDF Toolkit (`files.pdf-toolkit`, `#/tools/files/pdf-toolkit`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
