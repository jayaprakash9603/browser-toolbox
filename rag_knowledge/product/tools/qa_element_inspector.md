---
document_id: tool_qa_element_inspector
document_type: tool_documentation
module: qa
tool: qa.element-inspector
tool_name: Element Inspector
category: qa
subcategory: qa
route: /tools/qa/element-inspector
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/modules/qa/registry.ts
  - src/tools/qa/element-inspector/Tool.tsx
  - src/tools/qa/element-inspector/A11yTab.tsx
  - src/tools/qa/element-inspector/BoxTab.tsx
  - src/tools/qa/element-inspector/ContrastMeter.tsx
  - src/tools/qa/element-inspector/HistoryStrip.tsx
  - src/tools/qa/element-inspector/InspectorHero.tsx
  - src/tools/qa/element-inspector/OverviewTab.tsx
  - src/tools/qa/element-inspector/SelectorsTab.tsx
  - src/tools/qa/element-inspector/StylesTab.tsx
  - src/tools/qa/element-inspector/i18n.ts
  - src/tools/qa/element-inspector/pick.ts
  - src/tools/qa/element-inspector/storage.ts
  - src/tools/qa/element-inspector/types.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Element Inspector (`qa.element-inspector`)

## Tool Identity
- **Tool ID**: `qa.element-inspector`
- **Tool Name**: Element Inspector
- **Category**: QA (`qa`)
- **Home Workbench (UI label on `#/`)**: **Develop & QA** (`develop-qa`)
- **Route**: `#/tools/qa/element-inspector`
- **Availability**: Built-in local browser tool (works offline inside One Panel with no backend required).
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `src/tools/qa/element-inspector/Tool.tsx`
- **Backend Module**: None (client-side only)
- **Workspace**: Member tab "Inspector" inside workspace `qa.selector-studio` (views: Studio [`qa.selector-studio`], Inspector [`qa.element-inspector`], Generator [`qa.selector-generator`], XPath [`qa.xpath-tester`])
- **Search Keywords & Aliases**: inspect element, element picker, dom inspector, element info, css inspector, element, inspect, dom, attributes, styles, picker, box model, contrast, xpath, locator

## What It Does & Functionality
Pick a page element and inspect its box model, styles, selectors, contrast and test locators.

- **Sub-Views / Tabs (5)**: overview (`overview`), box (`box`), styles (`styles`), selectors (`selectors`), a11y (`a11y`)
- **Supported Formats & Outputs**: HTML, SVG, JSON, CSS, Clipboard copy
- **Extension Capabilities**: `SIDE_PANEL`, `CONTEXT_MENU`, `CONTENT_SCRIPT`, `PAGE_ACCESS`, `DEVTOOLS`, `COMMAND`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Open **Element Inspector** via scroll Home (`#/`) to the **Develop & QA** workbench; or the **Inspector** tab inside the **Selector Studio** workspace (`#/tools/qa/selector-studio`); or the **Command Palette** (`Ctrl+K` / `Cmd+K`, search `Element Inspector`, `inspect element`, `element picker`, `element`, `inspect`); or the direct tool route `#/tools/qa/element-inspector`; or **All Tools** (`#/tools`) and filter by **QA** (prefer this over raw category hash URLs).
3. Make sure your active browser tab is a normal `http://` or `https://` web page. If the **Site Access Bar** appears at the top of the tool, click **Grant access** so the extension can read or interact with the active page.
4. Choose a mode or sub-view using the tool tabs: **overview** (`?tab=overview`), **box** (`?tab=box`), **styles** (`?tab=styles`), **selectors** (`?tab=selectors`), **a11y** (`?tab=a11y`).
5. Copy or export your output using the supported formats: HTML, SVG, JSON, CSS, Clipboard copy.

### Deep-Link Command Palette Shortcuts
- **Overview** -> `#/tools/qa/element-inspector?tab=overview`
- **Box model** -> `#/tools/qa/element-inspector?tab=box`
- **Computed styles** -> `#/tools/qa/element-inspector?tab=styles&focus=section-computed`
- **Selectors** -> `#/tools/qa/element-inspector?tab=selectors&focus=section-selectors`
- **Accessibility** -> `#/tools/qa/element-inspector?tab=a11y`
- **Text** -> `#/tools/qa/element-inspector?focus=section-text`
- **Attributes** -> `#/tools/qa/element-inspector?focus=section-attributes`

## Frontend Implementation
- **Files in Tool Directory (13, ~1391 LOC)**: `src/tools/qa/element-inspector/A11yTab.tsx`, `src/tools/qa/element-inspector/BoxTab.tsx`, `src/tools/qa/element-inspector/ContrastMeter.tsx`, `src/tools/qa/element-inspector/HistoryStrip.tsx`, `src/tools/qa/element-inspector/InspectorHero.tsx`, `src/tools/qa/element-inspector/OverviewTab.tsx`, `src/tools/qa/element-inspector/SelectorsTab.tsx`, `src/tools/qa/element-inspector/StylesTab.tsx`, `src/tools/qa/element-inspector/Tool.tsx`, `src/tools/qa/element-inspector/i18n.ts`, `src/tools/qa/element-inspector/pick.ts`, `src/tools/qa/element-inspector/storage.ts`, `src/tools/qa/element-inspector/types.ts`
- **UI Patterns Detected**: search/filter, empty state, error state
- **Core Dependencies**: `@/core/engines/color`, `@/core/engines/selector`, `@/core/engines/selector/inspect`

## Backend & Extension Messaging
- **Extension Messages Dispatched**: `PICK_ELEMENT_CANCEL`, `PICK_ELEMENT_START`
- Runs purely client-side inside the extension with no backend HTTP calls.

## Data & Storage
- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).

## Permissions, Integrations & Limitations
- **Site Access**: Requires active tab origin permission (`optional_host_permissions: <all_urls>`); cannot operate on `chrome://` or browser extension store pages.
- Runs locally in the browser; data stays on-device unless explicitly exported.

## Troubleshooting
- **Cannot inspect page**: Ensure the active tab is an `http://` or `https://` page, click **Grant access** in `SiteAccessBar`, and reload the page.
- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#/tools/qa/element-inspector`.

## Related Tools & Documents
- **Related Tools**: Selector Studio (`qa.selector-studio`, `#/tools/qa/selector-studio`), Selector Generator (`qa.selector-generator`, `#/tools/qa/selector-generator`), XPath Tester (`qa.xpath-tester`, `#/tools/qa/xpath-tester`), Bug Reporter (`qa.bug-reporter`, `#/tools/qa/bug-reporter`), Test Data Generator (`qa.test-data-generator`, `#/tools/qa/test-data-generator`)
- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`
