---
document_id: tool_text_read_aloud
document_type: tool_documentation
module: text
tool: text.read-aloud
tool_name: Read Aloud
category: text
subcategory: text
route: /tools/text/read-aloud
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/text/registry.ts
  - src/tools/text/read-aloud/Tool.tsx
  - src/tools/text/read-aloud/PlayerBar.tsx
  - src/tools/text/read-aloud/ReaderView.tsx
  - src/tools/text/read-aloud/ReadingOptions.tsx
  - src/tools/text/read-aloud/VoicePicker.tsx
  - src/tools/text/read-aloud/prefs.ts
  - src/tools/text/read-aloud/speechText.ts
  - src/tools/text/read-aloud/useSpeechReader.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Read Aloud (`text.read-aloud`)

## Tool Identity
- **Tool ID**: `text.read-aloud`
- **Tool Name**: Read Aloud
- **Category**: Text (`text`)
- **Home Workbench (UI label on `#/`)**: **Productivity** (`productivity`)
- **Route**: `#/tools/text/read-aloud`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/text/read-aloud/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Search Keywords & Aliases**: text to speech, speechify, read aloud, tts, speech, accessibility, listen

## What It Does & Functionality
Listen to page text with built-in speech synthesis and adjustable speed.

- **Sub-Views / Tabs (3)**: page (`page`), selection (`selection`), text (`text`)
- **Extension Capabilities**: `SIDE_PANEL`, `CONTENT_SCRIPT`, `PAGE_ACCESS`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Read Aloud** via scroll Home (`#/`) to the **Productivity** workbench; or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Read Aloud`, `text to speech`, `speechify`, `read aloud`, `tts`); or the direct tool route `#/tools/text/read-aloud`; or **All Tools** (`#/tools`) and filter by **Text** (prefer this over raw category hash URLs).
3. Make sure your active browser tab is a normal `http://` or `https://` web page. If the **Site Access Bar** appears at the top of the tool, click **Grant access** so the extension can read or interact with the active page.
4. Choose a mode or sub-view using the tool tabs: **page** (`?tab=page`), **selection** (`?tab=selection`), **text** (`?tab=text`).

### Deep-Link Command Palette Shortcuts
- **Read aloud** -> `#/tools/text/read-aloud?`

## Frontend Implementation
- **Files in Tool Directory (8, ~1940 LOC)**: `src/tools/text/read-aloud/PlayerBar.tsx`, `src/tools/text/read-aloud/ReaderView.tsx`, `src/tools/text/read-aloud/ReadingOptions.tsx`, `src/tools/text/read-aloud/Tool.tsx`, `src/tools/text/read-aloud/VoicePicker.tsx`, `src/tools/text/read-aloud/prefs.ts`, `src/tools/text/read-aloud/speechText.ts`, `src/tools/text/read-aloud/useSpeechReader.ts`
- **UI Patterns Detected**: search/filter, sorting, loading state, empty state, error state
- **Core Dependencies**: `@/core/clipboard/clipboardService`, `@/core/registry`, `@/core/storage`, `@/core/text/readablePage`

## Backend & Extension Messaging
- **Extension Messages Dispatched**: `GET_READABLE_TEXT`
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- **Site Access**: Requires active tab origin permission (`optional_host_permissions: <all_urls>`); cannot operate on `chrome://` or browser extension store pages.
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot inspect page**: Ensure the active tab is an `http://` or `https://` page, click **Grant access** in `SiteAccessBar`, and reload the page.
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/text/read-aloud`.

## Related Tools & Documents
- **Related Tools**: Text Analyzer (`text.analyzer`, `#/tools/text/analyzer`), Case Converter (`text.case-converter`, `#/tools/text/case-converter`), Diff (`text.diff`, `#/tools/text/diff`), Dummy Data (`text.dummy-data`, `#/tools/text/dummy-data`), Find & Replace (`text.find-replace`, `#/tools/text/find-replace`), Code Formatter (`text.formatter`, `#/tools/text/formatter`), Line Tools (`text.line-tools`, `#/tools/text/line-tools`), Text Studio (`text.studio`, `#/tools/text/studio`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
