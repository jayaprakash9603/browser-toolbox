---
document_id: tool_productivity_tasks
document_type: tool_documentation
module: productivity
tool: productivity.tasks
tool_name: To Do
category: productivity
subcategory: productivity
route: /tools/productivity/tasks
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/productivity/registry.ts
  - src/tools/productivity/tasks/Tool.tsx
  - src/tools/productivity/tasks/AnimatedPopover.tsx
  - src/tools/productivity/tasks/DuePicker.tsx
  - src/tools/productivity/tasks/PageCapture.tsx
  - src/tools/productivity/tasks/ProjectDialog.tsx
  - src/tools/productivity/tasks/TaskCheckbox.tsx
  - src/tools/productivity/tasks/TaskComposer.tsx
  - src/tools/productivity/tasks/TaskDetail.tsx
  - src/tools/productivity/tasks/TaskMeta.tsx
  - src/tools/productivity/tasks/TaskRow.tsx
  - src/tools/productivity/tasks/TaskSections.tsx
  - src/tools/productivity/tasks/TasksEmpty.tsx
  - src/tools/productivity/tasks/ViewHeader.tsx
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# To Do (`productivity.tasks`)

## Tool Identity
- **Tool ID**: `productivity.tasks`
- **Tool Name**: To Do
- **Category**: Productivity (`productivity`)
- **Home Workbench (UI label on `#/`)**: **Productivity** (`productivity`)
- **Route**: `#/tools/productivity/tasks`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/productivity/tasks/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: tasks, task list, to do, todo list, to do list, todoist, reminders, save page as task, read later, tasks, todo, to-do, todoist, reminder, due date, checklist

## What It Does & Functionality
To-do list with due dates and reminders. Save the current page as a task, type dates in plain words, sort into projects and labels.

- **Supported Formats & Outputs**: JSON, SVG, Clipboard copy, Markdown
- **Extension Capabilities**: `SIDE_PANEL`, `STORAGE`, `CONTEXT_MENU`, `COMMAND`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **To Do** via scroll Home (`#/`) to the **Productivity** workbench; or the **Quick actions** row on Home; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `To Do`, `tasks`, `task list`, `tasks`, `todo`); or the direct tool route `#/tools/productivity/tasks`; or **All Tools** (`#/tools`) and filter by **Productivity** (prefer this over raw category hash URLs).
3. Copy or export your output using the supported formats: JSON, SVG, Clipboard copy, Markdown.

## Frontend Implementation
- **Files in Tool Directory (20, ~5067 LOC)**: `src/tools/productivity/tasks/AnimatedPopover.tsx`, `src/tools/productivity/tasks/DuePicker.tsx`, `src/tools/productivity/tasks/PageCapture.tsx`, `src/tools/productivity/tasks/ProjectDialog.tsx`, `src/tools/productivity/tasks/TaskCheckbox.tsx`, `src/tools/productivity/tasks/TaskComposer.tsx`, `src/tools/productivity/tasks/TaskDetail.tsx`, `src/tools/productivity/tasks/TaskMeta.tsx`, `src/tools/productivity/tasks/TaskRow.tsx`, `src/tools/productivity/tasks/TaskSections.tsx`, `src/tools/productivity/tasks/TasksEmpty.tsx`, `src/tools/productivity/tasks/Tool.tsx`, `src/tools/productivity/tasks/ViewHeader.tsx`, `src/tools/productivity/tasks/ViewNav.tsx`, `src/tools/productivity/tasks/effects.ts` (+5 more)
- **UI Patterns Detected**: search/filter, sorting, empty state, error state
- **Core Dependencies**: `@/core/payloads`, `@/core/tasks/activePage`, `@/core/tasks/model`, `@/core/tasks/parse`, `@/core/tasks/storage`

## Backend & Extension Messaging
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/productivity/tasks`.

## Related Tools & Documents
- **Related Tools**: Admin console (`admin.console`, `#/admin`), Bookmarks (`productivity.bookmarks`, `#/tools/productivity/bookmarks`), Form Autofill (`productivity.form-autofill`, `#/tools/productivity/form-autofill`), Notes (`productivity.notes`, `#/tools/productivity/notes`), Reading List (`productivity.reading-list`, `#/tools/productivity/reading-list`), Snippets (`productivity.snippets`, `#/tools/productivity/snippets`), Tab Manager (`productivity.tab-manager`, `#/tools/productivity/tab-manager`), Timer (`productivity.timer`, `#/tools/productivity/timer`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
