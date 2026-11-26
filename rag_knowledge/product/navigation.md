---
document_id: product_navigation_guide
document_type: navigation_guide
module: platform
tool: browser_toolbox
category: platform
subcategory: navigation
route: /
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/app/router.tsx
  - src/app/layouts/AppShell.tsx
  - src/app/pages/HomePage.tsx
  - src/core/registry/sections.ts
  - src/core/registry/workspaces.ts
  - src/features/command-palette/CommandPalette.tsx
  - src/shared/components/ToolPage.tsx
  - src/core/commands/manifest.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Navigation & Getting Started Guide

## How to Open Browser Tool Box (One Panel)

1. Click the **One Panel** icon in your browser toolbar — this opens the **Chrome Side Panel** (or **Firefox Sidebar**).
2. Inside any tool header (`ToolPage`), click **Open in new tab** if you prefer a full-width browser tab.
3. All routes use **hash routing** (`#/path?query`, implemented in `src/app/router.tsx`).

## Ways to Find and Open Any Tool

1. **Command Palette (Fastest)**:
   - Press `Ctrl+K` (Windows/Linux) or `Cmd+K` (macOS), or click the search button in the header, or trigger the global `open-command-palette` extension command.
   - Type a tool name, keyword, alias, or even a specific tab name (e.g., `JSON to CSV`, `kanban`, `eyedropper`, `broken links`, `localStorage`) — indexed via `src/features/search/searchIndex.ts` and `allToolSearchEntries.ts`.
   - Press **Enter** to jump directly to the tool (and its exact deep-linked tab when matching a sub-entry).
2. **Home Page Workbenches (`#/`)**:
   - **Quick actions** and **Popular tools** rows near the top (e.g., **Form Autofill**, **Color Picker**, **HTTP Interceptor** shortcuts).
   - Below that, tools are grouped into workbench sections (from `src/app/pages/home/homeConfig.ts`):
     - **Develop & QA**
     - **Design & Accessibility** (design tools may start **stacked** — click **Spread N tool cards** to reveal the grid)
     - **Web & Security**
     - **Productivity** (tasks, notes, **Form Autofill**, snippets — not browser/social tools)
     - **Browser Workspace** (tabs, downloads, PiP, etc.)
     - **Social & Platforms** (YouTube, LinkedIn, site shortcuts)
     - **Files, Media & Utilities**
   - When signed in with Job Assistant enabled, the **Career** section surfaces **Job Assistant** (`#/career/job-assistant`).
3. **All Tools catalog**:
   - Open **All Tools** (`#/tools`) to search and filter by category name. Prefer this over bookmarking `#/categories/<id>` URLs — category hashes are mainly internal filters, not friendly navigation targets for users.
4. **Multi-Tool Workspaces**:
   - Several closely related tools share a tabbed **Workspace** shell (`src/core/registry/workspaces.ts`) so you can switch between them without losing context:
     - **`text.studio`**: Text Tools (`text.studio`) · Dummy Data (`text.dummy-data`)
     - **`developer.formatter-studio`**: Detect (`developer.formatter-studio`) · JSON (`developer.json-toolkit`) · XML (`developer.xml-toolkit`) · YAML (`developer.yaml-toolkit`) · SQL (`developer.sql-toolkit`) · Regex (`developer.regex-toolkit`) · UUID (`developer.id-toolkit`)
     - **`qa.selector-studio`**: Studio (`qa.selector-studio`) · Inspector (`qa.element-inspector`) · Generator (`qa.selector-generator`) · XPath (`qa.xpath-tester`)
     - **`web.toolkit`**: URL Builder (`web.url-toolkit`) · Link Analysis (`web.link-toolkit`) · Broken Links (`web.link-checker`) · Redirects (`web.redirect-tracer`) · UTM Builder (`web.utm-builder`)
     - **`data.universal-converter`**: Data Formats (`data.universal-converter`) · Units (`calculators.unit-converter`) · Number Bases (`calculators.base-converter`)
     - **`design.css-color-studio`**: CSS Generation (`design.css-generator`) · Contrast (`design.contrast-checker`) · Color Conversion (`design.color-converter`) · Palette Generator (`design.palette-generator`)
     - **`security.toolkit`**: Overview (`security.toolkit`) · Cyber Center (`security.cyber-center`) · Encode / Decode (`security.encoder-decoder`) · Hashing (`security.hash-toolkit`) · JWT (`security.jwt-toolkit`) · Passwords (`security.password-generator`) · Random (`security.random-generator`)
     - **`datetime.toolkit`**: Date & Time (`datetime.toolkit`) · Timer (`productivity.timer`)
     - **`browser.toolkit`**: Tabs (`productivity.tab-manager`) · Sessions (`productivity.workspaces`) · Bookmarks (`productivity.bookmarks`) · History (`browser.history-manager`) · Downloads (`browser.download-manager`) · Utilities (`browser.toolkit`) · Storage (`storage.inspector`) · Accessibility (`accessibility.toolkit`) · Page Information (`web.page-info`)
     - **`image.image-toolkit`**: Discovery (`web.image-links`) · Editing (`image.image-toolkit`)
     - **`browser.internet-monitor`**: Monitor (`browser.internet-monitor`) · Speed Test (`browser.speed-test`)
5. **Direct Hash Routes & Legacy Redirects**:
   - Every tool has a direct hash URL (e.g., `#/tools/developer/json-toolkit`, `#/career/job-assistant?tab=pipeline`, `#/career/job-assistant?tab=assistant`, `#/admin`).
   - Legacy routes (e.g., `#/tools/qa/api-request-builder` -> `api.request-builder`, `#/tools/developer/timestamp-toolkit` -> `datetime.toolkit`) automatically redirect via `src/app/legacyToolRoutes.ts`.

## Common Tool Controls (`ToolPage` Chrome)

- **Favorite (Star)**: Pin frequently used tools to the Home page.
- **Demo**: Opens an interactive walkthrough dialog when a tool has a registered demo.
- **Open in New Tab**: Pops the active tool out into a full browser tab.
- **Site Access Bar (`SiteAccessBar`)**: Shown automatically on tools with `PAGE_ACCESS` or `CONTENT_SCRIPT` capabilities (such as Data Scraper, Font Inspector, Element Inspector, Storage Inspector) so you can grant one-click host permission for the active website.

## Global Keyboard Commands

Configured in `manifest.config.ts` and customizable at `chrome://extensions/shortcuts` or in One Panel Settings:

- **`open-command-palette`**: Open the One Panel command palette (configure binding in Settings or browser shortcuts)
- **`pick-element`**: Pick an element on the current page (configure binding in Settings or browser shortcuts)
- **`capture-screenshot`**: Capture entire page (configure binding in Settings or browser shortcuts)
- **`toggle-pip`**: Toggle Picture-in-Picture for the current tab (configure binding in Settings or browser shortcuts)
- **`toggle-recording`**: Start or stop recording the current tab (configure binding in Settings or browser shortcuts)
- **`add-page-task`**: Add the current page to To Do (configure binding in Settings or browser shortcuts)
- **`pick-color`**: Pick a color from the current page (configure binding in Settings or browser shortcuts)
- **`form-fill`**: Fill the form on the current page with saved values (default: `Ctrl+Shift+F` / macOS `Command+Shift+F`)
- **`form-clear`**: Clear the form on the current page (default: `Ctrl+Shift+C` / macOS `Command+Shift+C`)
- **`open-mobile-simulator`**: Cover the current page with a Mobile Simulator overlay (configure binding in Settings or browser shortcuts)

## Connecting the Optional Local Backend & Signing In

1. Start the local FastAPI server (`npm run backend:dev` or `cd server && make serve`, default `http://127.0.0.1:8000`).
2. Open **Settings** (`#/settings`) in One Panel -> **Backend / Integrations** and confirm the backend URL and green connection pill (`BackendConnectionIndicator`).
3. Register or sign in (`#/auth/login` or `#/auth/register`). Backend-gated tools (**Job Assistant**, **AI Assistant**, and **Admin Console** for admins) appear automatically once the backend capability manifest confirms they are enabled.
