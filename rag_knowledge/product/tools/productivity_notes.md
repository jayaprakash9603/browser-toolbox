---
document_id: tool_productivity_notes
document_type: tool_documentation
module: productivity
tool: productivity.notes
tool_name: Notes
category: productivity
subcategory: productivity
route: /tools/productivity/notes
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/productivity/registry.ts
  - src/tools/productivity/notes/Tool.tsx
  - src/tools/productivity/notes/ColorMenu.tsx
  - src/tools/productivity/notes/FindBar.tsx
  - src/tools/productivity/notes/NoteEditor.tsx
  - src/tools/productivity/notes/NoteHeader.tsx
  - src/tools/productivity/notes/NoteList.tsx
  - src/tools/productivity/notes/NotesEmpty.tsx
  - src/tools/productivity/notes/NotesHome.tsx
  - src/tools/productivity/notes/NotesNav.tsx
  - src/tools/productivity/notes/NotesToast.tsx
  - src/tools/productivity/notes/hooks.ts
  - src/tools/productivity/notes/i18n.ts
  - src/tools/productivity/notes/noteColors.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Notes (`productivity.notes`)

## Tool Identity
- **Tool ID**: `productivity.notes`
- **Tool Name**: Notes
- **Category**: Productivity (`productivity`)
- **Home Workbench (UI label on `#/`)**: **Productivity** (`productivity`)
- **Route**: `#/tools/productivity/notes`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/productivity/notes/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: notes, notepad, scratchpad, quick notes, sticky notes, notes, markdown, write, pin, search, local, export, pdf, checklist, sticky

## What It Does & Functionality
Notepad-style notes with formatting, colors, find & replace and export.

- **Supported Formats & Outputs**: JSON, Markdown, HTML, PDF, Clipboard copy
- **Extension Capabilities**: `SIDE_PANEL`, `STORAGE`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Notes** via scroll Home (`#/`) to the **Productivity** workbench; or the **Quick actions** row on Home; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Notes`, `notes`, `notepad`, `notes`, `markdown`); or the direct tool route `#/tools/productivity/notes`; or **All Tools** (`#/tools`) and filter by **Productivity** (prefer this over raw category hash URLs).
3. Run actions using the toolbar/panel controls such as **Esc**.
4. Copy or export your output using the supported formats: JSON, Markdown, HTML, PDF, Clipboard copy.

## Frontend Implementation
- **Files in Tool Directory (18, ~3870 LOC)**: `src/tools/productivity/notes/ColorMenu.tsx`, `src/tools/productivity/notes/FindBar.tsx`, `src/tools/productivity/notes/NoteEditor.tsx`, `src/tools/productivity/notes/NoteHeader.tsx`, `src/tools/productivity/notes/NoteList.tsx`, `src/tools/productivity/notes/NotesEmpty.tsx`, `src/tools/productivity/notes/NotesHome.tsx`, `src/tools/productivity/notes/NotesNav.tsx`, `src/tools/productivity/notes/NotesToast.tsx`, `src/tools/productivity/notes/Tool.tsx`, `src/tools/productivity/notes/hooks.ts`, `src/tools/productivity/notes/i18n.ts`, `src/tools/productivity/notes/noteColors.ts`, `src/tools/productivity/notes/notesExport.ts`, `src/tools/productivity/notes/notesFormat.ts` (+3 more)
- **Primary Actions / Buttons**: Esc
- **UI Patterns Detected**: search/filter, sorting, empty state, error state
- **Core Dependencies**: `@/core/storage`
- **Feature Dependencies**: `@/features/netmon/download`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/productivity/notes`.

## Related Tools & Documents
- **Related Tools**: Admin console (`admin.console`, `#/admin`), Bookmarks (`productivity.bookmarks`, `#/tools/productivity/bookmarks`), Form Autofill (`productivity.form-autofill`, `#/tools/productivity/form-autofill`), Reading List (`productivity.reading-list`, `#/tools/productivity/reading-list`), Snippets (`productivity.snippets`, `#/tools/productivity/snippets`), Tab Manager (`productivity.tab-manager`, `#/tools/productivity/tab-manager`), To Do (`productivity.tasks`, `#/tools/productivity/tasks`), Timer (`productivity.timer`, `#/tools/productivity/timer`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
