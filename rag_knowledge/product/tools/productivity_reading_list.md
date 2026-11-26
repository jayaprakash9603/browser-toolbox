---
document_id: tool_productivity_reading_list
document_type: tool_documentation
module: productivity
tool: productivity.reading-list
tool_name: Reading List
category: productivity
subcategory: productivity
route: /tools/productivity/reading-list
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/productivity/registry.ts
  - src/tools/productivity/reading-list/Tool.tsx
  - src/tools/productivity/reading-list/PendingExcerpt.tsx
  - src/tools/productivity/reading-list/ReadingEditDialog.tsx
  - src/tools/productivity/reading-list/ReadingItemCard.tsx
  - src/tools/productivity/reading-list/i18n.ts
  - src/tools/productivity/reading-list/model.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Reading List (`productivity.reading-list`)

## Tool Identity
- **Tool ID**: `productivity.reading-list`
- **Tool Name**: Reading List
- **Category**: Productivity (`productivity`)
- **Home Workbench (UI label on `#/`)**: **Productivity** (`productivity`)
- **Route**: `#/tools/productivity/reading-list`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/productivity/reading-list/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: read later, reading queue, save for later, research list, reading list, read later, save page, research, bookmarks, queue

## What It Does & Functionality
Save the current tab with a note, mark read/unread and export Markdown for research.

- **Supported Formats & Outputs**: Clipboard copy, JSON, CSV, Excel (XLSX), Markdown
- **Extension Capabilities**: `SIDE_PANEL`, `STORAGE`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Reading List** via scroll Home (`#/`) to the **Productivity** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Reading List`, `read later`, `reading queue`, `reading list`, `read later`); or the direct tool route `#/tools/productivity/reading-list`; or **All Tools** (`#/tools`) and filter by **Productivity** (prefer this over raw category hash URLs).
3. Copy or export your output using the supported formats: Clipboard copy, JSON, CSV, Excel (XLSX), Markdown.

## Frontend Implementation
- **Files in Tool Directory (6, ~1139 LOC)**: `src/tools/productivity/reading-list/PendingExcerpt.tsx`, `src/tools/productivity/reading-list/ReadingEditDialog.tsx`, `src/tools/productivity/reading-list/ReadingItemCard.tsx`, `src/tools/productivity/reading-list/Tool.tsx`, `src/tools/productivity/reading-list/i18n.ts`, `src/tools/productivity/reading-list/model.ts`
- **UI Patterns Detected**: search/filter, sorting, empty state, error state
- **Core Dependencies**: `@/core/payloads`, `@/core/storage`
- **Feature Dependencies**: `@/features/netmon/download`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/productivity/reading-list`.

## Related Tools & Documents
- **Related Tools**: Admin console (`admin.console`, `#/admin`), Bookmarks (`productivity.bookmarks`, `#/tools/productivity/bookmarks`), Form Autofill (`productivity.form-autofill`, `#/tools/productivity/form-autofill`), Notes (`productivity.notes`, `#/tools/productivity/notes`), Snippets (`productivity.snippets`, `#/tools/productivity/snippets`), Tab Manager (`productivity.tab-manager`, `#/tools/productivity/tab-manager`), To Do (`productivity.tasks`, `#/tools/productivity/tasks`), Timer (`productivity.timer`, `#/tools/productivity/timer`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
