---
document_id: tool_productivity_snippets
document_type: tool_documentation
module: productivity
tool: productivity.snippets
tool_name: Snippets
category: productivity
subcategory: productivity
route: /tools/productivity/snippets
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/productivity/registry.ts
  - src/tools/productivity/snippets/Tool.tsx
  - src/tools/productivity/snippets/SnippetCard.tsx
  - src/tools/productivity/snippets/SnippetDialogs.tsx
  - src/tools/productivity/snippets/i18n.ts
  - src/tools/productivity/snippets/model.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Snippets (`productivity.snippets`)

## Tool Identity
- **Tool ID**: `productivity.snippets`
- **Tool Name**: Snippets
- **Category**: Productivity (`productivity`)
- **Home Workbench (UI label on `#/`)**: **Productivity** (`productivity`)
- **Route**: `#/tools/productivity/snippets`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/productivity/snippets/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: text snippets, snippet library, canned responses, message templates, macros, snippets, templates, macros, text expander, email, support, clipboard, canned response

## What It Does & Functionality
Reusable text snippets with categories, pins and one-click copy for email, support and code.

- **Supported Formats & Outputs**: Markdown, Clipboard copy, JSON
- **Extension Capabilities**: `SIDE_PANEL`, `STORAGE`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Snippets** via scroll Home (`#/`) to the **Productivity** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Snippets`, `text snippets`, `snippet library`, `snippets`, `templates`); or the direct tool route `#/tools/productivity/snippets`; or **All Tools** (`#/tools`) and filter by **Productivity** (prefer this over raw category hash URLs).
3. Copy or export your output using the supported formats: Markdown, Clipboard copy, JSON.

## Frontend Implementation
- **Files in Tool Directory (5, ~1275 LOC)**: `src/tools/productivity/snippets/SnippetCard.tsx`, `src/tools/productivity/snippets/SnippetDialogs.tsx`, `src/tools/productivity/snippets/Tool.tsx`, `src/tools/productivity/snippets/i18n.ts`, `src/tools/productivity/snippets/model.ts`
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
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/productivity/snippets`.

## Related Tools & Documents
- **Related Tools**: Admin console (`admin.console`, `#/admin`), Bookmarks (`productivity.bookmarks`, `#/tools/productivity/bookmarks`), Form Autofill (`productivity.form-autofill`, `#/tools/productivity/form-autofill`), Notes (`productivity.notes`, `#/tools/productivity/notes`), Reading List (`productivity.reading-list`, `#/tools/productivity/reading-list`), Tab Manager (`productivity.tab-manager`, `#/tools/productivity/tab-manager`), To Do (`productivity.tasks`, `#/tools/productivity/tasks`), Timer (`productivity.timer`, `#/tools/productivity/timer`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
