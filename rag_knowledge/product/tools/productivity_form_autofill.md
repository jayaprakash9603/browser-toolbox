---
document_id: tool_productivity_form_autofill
document_type: tool_documentation
module: productivity
tool: productivity.form-autofill
tool_name: Form Autofill
category: productivity
subcategory: productivity
route: /tools/productivity/form-autofill
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/productivity/registry.ts
  - src/tools/productivity/form-autofill/Tool.tsx
  - src/tools/productivity/form-autofill/ConnectionBar.tsx
  - src/tools/productivity/form-autofill/FillBar.tsx
  - src/tools/productivity/form-autofill/FormAutofillStatusPanel.tsx
  - src/tools/productivity/form-autofill/ReviewView.tsx
  - src/tools/productivity/form-autofill/SavedView.tsx
  - src/tools/productivity/form-autofill/fieldDisplay.ts
  - src/tools/productivity/form-autofill/i18n.ts
  - src/tools/productivity/form-autofill/useFormPage.ts
  - src/tools/productivity/form-autofill/useReviewAutofillController.ts
  - src/chrome/background/formMemory/index.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Form Autofill (`productivity.form-autofill`)

## Tool Identity
- **Tool ID**: `productivity.form-autofill`
- **Tool Name**: Form Autofill
- **Category**: Productivity (`productivity`)
- **Home Workbench (UI label on `#/`)**: **Productivity** (`productivity`)
- **Route**: `#/tools/productivity/form-autofill`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/productivity/form-autofill/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: form autofill, autofill forms, fill form, job application autofill, autofill, form, fill, job application, profile, answers

## What It Does & Functionality
Universal form autofill manager powered by `@universal-form-autofill/sdk` with saved profiles, per-site form memory, and global fill/clear keyboard shortcuts.

**Problem Solved**: Speeds up repetitive web forms and job applications while keeping autofill profiles stored locally in the browser.

- **Supported Formats & Outputs**: JSON, CSS
- **Extension Capabilities**: `SIDE_PANEL`, `CONTENT_SCRIPT`, `PAGE_ACCESS`, `STORAGE`

## Where to Find & How to Use (Step-by-Step User Guide)
1. **Best match when the user wants to "fill data they entered" or reuse answers on job application / sign-up forms** — this is the primary One Panel tool for that intent (there is NO separate "Form Data" tool).
2. Open **Form Autofill** via Command Palette (`Ctrl+K` / `Cmd+K` → `Form Autofill`, `autofill`, `fill form`), Home **Popular tools**, the Home **Productivity** workbench, or route `#/tools/productivity/form-autofill`.
3. In Form Autofill, create or edit profile field values and per-page form memory; save locally (`tbx.formMemory` / SDK store).
4. On any normal `http://` or `https://` tab, press `Ctrl+Shift+F` (`Command+Shift+F` on macOS) to fill detected fields from saved values, or `Ctrl+Shift+C` to clear filled fields.
5. Grant Site Access when the tool or page prompts for host permission on the target form.
6. With Job Assistant: inspect synced profile hints under Job Assistant → Profile, but **fill** forms using this tool (sync uses `tbx.jobAssistant.autofillSync` without overwriting user edits).

## Frontend Implementation
- **Files in Tool Directory (10, ~1807 LOC)**: `src/tools/productivity/form-autofill/ConnectionBar.tsx`, `src/tools/productivity/form-autofill/FillBar.tsx`, `src/tools/productivity/form-autofill/FormAutofillStatusPanel.tsx`, `src/tools/productivity/form-autofill/ReviewView.tsx`, `src/tools/productivity/form-autofill/SavedView.tsx`, `src/tools/productivity/form-autofill/Tool.tsx`, `src/tools/productivity/form-autofill/fieldDisplay.ts`, `src/tools/productivity/form-autofill/i18n.ts`, `src/tools/productivity/form-autofill/useFormPage.ts`, `src/tools/productivity/form-autofill/useReviewAutofillController.ts`
- **UI Patterns Detected**: search/filter, sorting, loading state, empty state, error state
- **Core Dependencies**: `@/core/form-memory/model`, `@/core/form-memory/review`, `@/core/messaging`
- **Feature Dependencies**: `@/features/form-memory/useFormMemory`, `@/features/shortcuts/useShortcutDisplay`

## Backend & Extension Messaging
- **Extension Messages Dispatched**: `FORM_MEMORY_RUN`
- **Background / Content Handlers**: `src/chrome/background/formMemory/index.ts`
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- **Local Extension Storage Keys**: `tbx.autofill.details`, `tbx.autofill.view`

## Permissions, Integrations & Limitations
- **Site Access**: Requires active tab origin permission (`optional_host_permissions: <all_urls>`); cannot operate on `chrome://` or browser extension store pages.

### Known Limitations & Implementation Status
- When used alongside Job Assistant, synced entries are tracked separately in `tbx.jobAssistant.autofillSync` so manual user edits in Form Autofill always win.

## Troubleshooting
- **Shortcuts do not fill fields on a page**: Confirm the site has host access granted and check Chrome keyboard shortcuts at `chrome://extensions/shortcuts`.

## Related Tools & Documents
- **Related Tools**: Admin console (`admin.console`, `#/admin`), Bookmarks (`productivity.bookmarks`, `#/tools/productivity/bookmarks`), Notes (`productivity.notes`, `#/tools/productivity/notes`), Reading List (`productivity.reading-list`, `#/tools/productivity/reading-list`), Snippets (`productivity.snippets`, `#/tools/productivity/snippets`), Tab Manager (`productivity.tab-manager`, `#/tools/productivity/tab-manager`), To Do (`productivity.tasks`, `#/tools/productivity/tasks`), Timer (`productivity.timer`, `#/tools/productivity/timer`)
- **Related Knowledge Docs**: `product/tools/career_job_assistant.md`, `product/navigation.md`
