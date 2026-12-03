# Browser Toolbox Complete Performance Optimization Plan

**Project:** Browser Toolbox  
**Repository:** `D:/Projects/browser-toolbox`  
**Target:** Chrome Manifest V3, with Firefox build support  
**Audit type:** Read-only architecture and performance audit  
**Document status:** Planning only; no source, configuration, generated asset, or frozen-core file was modified for this audit  
**Audit date:** 2026-12-03

## 1. Executive summary

Browser Toolbox has a sound high-level architecture: tool bodies are route-lazy, background registration is centralized, content scripts are mostly injected on demand, DNR is used for network blocking, and expensive jobs use an offscreen document. The largest performance risks are not that every React tool renders at startup; they are the passive page and service-worker surfaces that remain active before a user opens a tool.

The most important confirmed findings are:

1. Web Notes is statically injected at `document_idle` on every HTTP/HTTPS page and every frame. Its default settings are enabled, so the boot path can load state and attach selection, pointer, route, scroll, message, and observer work before the user opens Web Notes.
2. The shortcut dispatcher is registered unconditionally and installs a capture-phase `keydown` handler in every matching frame.
3. The simulator identity script is registered from service-worker startup for every HTTP/HTTPS page, every frame, in the MAIN world, even when no simulator overlay session exists.
4. The side-panel home graph is bounded and currently passes its budget, but it is still large: 203 chunks and 1,079,861 bytes. Registry metadata, the English catalog, search metadata, shell dependencies, and idle page preloads are all part of the boot strategy.
5. Several background listeners run on every navigation or tab activation and then perform asynchronous state work before discovering that a feature is disabled. The clearest examples are redirect tracing, protection opened-tab handling, form memory, Web Notes navigation boot, adblock tab tracking, Script Studio badge refresh, and site quick-action refresh.
6. The Page Inspector keeps a self-scheduling `requestAnimationFrame` loop while a selection or hover target exists. Font Inspector and the QA element picker add overlapping high-frequency pointer handling. There is no shared overlay ownership or active picking-mode coordinator.
7. HTML bundle transfer retains ZIP bytes and sends 4 MiB base64 chunks through runtime messaging. Interceptor/security maps and Script Studio tab state have cleanup gaps that should be addressed before broader state redesign.

No Critical severity issue is claimed from static code alone. Critical classification should be reserved for a confirmed user-visible failure or unbounded resource growth reproduced under runtime profiling. The current conservative issue classification is:

- **Critical:** 0 confirmed; runtime escalation criteria are defined in the measurement section.
- **High:** 8 confirmed code-level overheads or broad-scope initialization paths.
- **Medium:** 15 confirmed or strongly evidenced repeated-work, lifecycle, payload, or coexistence issues.
- **Low:** 7 confirmed minor opportunities or tooling/maintenance issues.
- **Runtime-dependent:** several additional opportunities whose benefit must be measured before implementation.

Recommended order:

1. Add baseline instrumentation and regression scenarios.
2. Fix low-risk duplicate-response, cleanup, duplicate-registration, and disabled-feature fast paths.
3. Reduce side-panel startup work without changing tool behavior.
4. Gate Web Notes, shortcuts, and simulator identity page work.
5. Optimize overlay and inspector high-frequency paths.
6. Reduce message/storage amplification and repair service-worker/tab lifecycle cleanup.
7. Re-measure bundle, CPU, memory, page impact, and feature correctness before any dependency or architecture change.

## 2. Audit scope, method, and evidence limits

### 2.1 Files and systems inventoried

The repository contains 2,142 files under `src/`. The canonical tracked-file counts verified during the audit are:

| Area | Count | Role |
|---|---:|---|
| `src/app` | 263 | Side-panel application, pages, layouts, providers, demos |
| `src/core` | 482 | Registry, messaging, storage, engines, feature contracts |
| `src/chrome/background` | 151 | MV3 service-worker modules and job handlers |
| `src/chrome/content` | 95 | Page-side dispatchers, inspectors, overlays, injected feature code |
| `src/features` | 162 | Feature-level UI/state/client modules |
| `src/modules` | 23 | 22 tool registries plus `index.ts` |
| `src/tools` | 731 | Tool UI and tool-specific services |
| `tests` | 289 | Unit, component, browser-support, and feature tests |
| `scripts` | 57 tracked | Build, packaging, asset generation, measurement, browser scripts |

The `scripts` directory contains additional ignored/generated React DevTools content on disk. The tracked count is used for repository scope; generated copies are listed separately as build inputs.

The full `src` count includes other directories such as `src/i18n`, `src/shared`, `src/platform`, `src/simulator-host`, `src/shims`, `src/pages`, and `src/web-notes`. These are included in the inventory model even where the detailed section groups them with their runtime owner.

### 2.2 Runtime inventory counts

- 97 unique wired tools across 22 active registries.
- 94 tools with active status, 2 beta tools, and 1 disabled definition.
- 22 registry arrays imported by `src/modules/index.ts`.
- `src/modules/ai/registry.ts` is not present and is not wired. AI assistant source files exist but do not contribute a registered tool.
- 4 static manifest content-script entries.
- 234 Chrome event-listener registrations across 137 tracked source files and 40 Chrome event APIs.
- 120 event-listener registrations in the background subset across 57 background files.
- 160 `registerMessageHandler` registrations across 34 background files; no duplicate routed message types were found.
- 23 direct `runtime.onMessage` listener sites in 22 files, in addition to the central router and offscreen/document listeners.
- 77 concrete `chrome.storage.local` operations in 31 files.
- 87 `chrome.storage.session` operations in 36 files.
- No `chrome.storage.sync` usage was found.
- 35 page `localStorage` operations in 17 files and 12 page `sessionStorage` operations in 4 files.
- 6 IndexedDB databases.
- 262 `setTimeout` references, 45 `setInterval` references, and 46 `requestAnimationFrame` references in source.
- 27 `MutationObserver`, 17 `ResizeObserver`, and 5 `IntersectionObserver` constructions.
- No app-owned `Worker` or `SharedWorker` constructor was found in `src`.

Counts are static counts, not runtime event frequencies. A registered listener may be dormant behind a feature gate, while one page listener may run many times per second.

### 2.3 Built-output evidence

The existing Chromium build was also inspected:

- 2,889 files total in `dist/chromium`.
- 2,885 files and 50,957,169 bytes after excluding the 4 `_metadata` files and 6,465,084 metadata bytes.
- JavaScript: 25,595,595 bytes across 1,281 files.
- CSS: 1,626,520 bytes.
- Global CSS: 419,341 bytes.
- Side-panel synchronous entry closure: 222,810 bytes.
- Side-panel home boot: 203 chunks, 1,079,861 bytes.
- Service-worker static closure: 85 chunks, 800,434 bytes.
- Existing startup-budget checks pass.
- Corrected per-file deflate estimate excluding `_metadata`: 19,591,283 bytes, approximately 18.68 MiB.

The current `scripts/measure-build.mjs` exclusion predicate is incorrect: it checks for a concatenated `${dist}_metadata` path rather than the actual `dist/_metadata` path. Its reported “excluding `_metadata`” size includes metadata. This is a measurement-tool issue, not an extension-runtime issue.

## 3. Architecture and data flow

### 3.1 Runtime graph

```mermaid
flowchart LR
  manifest[Manifest] --> pageScripts[StaticPageScripts]
  manifest --> serviceWorker[ServiceWorker]
  sidePanel[SidePanel] --> boot[Boot]
  boot --> registry[ToolRegistry]
  registry --> lazyTools[LazyToolBodies]
  serviceWorker --> messageRouter[MessageRouter]
  messageRouter --> contentBridge[ContentBridge]
  contentBridge --> overlays[OnDemandOverlays]
  serviceWorker --> persistentState[ChromeStorageAndIndexedDB]
  serviceWorker --> offscreen[OffscreenDocument]
  sidePanel --> sessionPayloads[SessionPayloadHandoff]
  sessionPayloads --> contentBridge
```

### 3.2 Extension entry points

The manifest is defined in [`manifest.config.ts`](D:/Projects/browser-toolbox/manifest.config.ts):

- Chromium uses a module service worker at `src/chrome/background/index.ts`.
- Firefox uses a non-persistent background script.
- The action opens the side panel/sidebar through `index.html`; there is no classic `default_popup`.
- The four static content entries are:
  - `src/chrome/content/index.ts` on the sentinel invalid host, used to expose an on-demand CRXJS loader.
  - `src/simulator-host/content/in-page-trigger.ts` on all HTTP/HTTPS pages at `document_idle`.
  - `src/chrome/content/webNotesBoot.ts` on all HTTP/HTTPS pages at `document_idle`, with `all_frames: true`.
  - `src/chrome/content/drawLibraries.ts` on the Excalidraw library host.
- Optional host permission and scripting features are reconciled by background modules rather than by loading all tool code into a page.

The main panel entry [`src/main.tsx`](D:/Projects/browser-toolbox/src/main.tsx) imports global CSS, mounts React, and renders [`src/Boot.tsx`](D:/Projects/browser-toolbox/src/Boot.tsx). The application tree is:

`main.tsx` → `Boot` → `App` → `I18nextProvider` → `RouterProvider` → `ThemeApplicator`/`ToastProvider` → `AppShell` → route/page/tool loader.

### 3.3 Registry and lazy-tool architecture

[`src/modules/index.ts`](D:/Projects/browser-toolbox/src/modules/index.ts) imports all 22 registry arrays, registers all category metadata, registers all tool definitions, and invalidates the search index. [`src/core/registry/defineTool.ts`](D:/Projects/browser-toolbox/src/core/registry/defineTool.ts) eagerly imports the global search-entry catalog and attaches default search entries to definitions. [`src/core/registry/toolRegistry.ts`](D:/Projects/browser-toolbox/src/core/registry/toolRegistry.ts) rejects duplicate IDs and filters disabled definitions for category/search use.

Tool component bodies are route-lazy through [`src/app/layouts/AppShell.tsx`](D:/Projects/browser-toolbox/src/app/layouts/AppShell.tsx) and [`src/app/toolComponents.ts`](D:/Projects/browser-toolbox/src/app/toolComponents.ts). This is a confirmed positive finding. The optimization target is the metadata and shell graph around those lazy bodies, not indiscriminate removal of tool laziness.

### 3.4 Background architecture

[`src/chrome/background/index.ts`](D:/Projects/browser-toolbox/src/chrome/background/index.ts) installs top-level lifecycle handlers, routes context-menu clicks and commands, binds context-menu rebuild hooks, registers feature modules through `safeRegister`, and starts [`src/core/messaging/messageService.ts`](D:/Projects/browser-toolbox/src/core/messaging/messageService.ts).

The service worker statically imports a broad coordination graph because MV3 listener registration must be synchronous and reliable. The resulting closure is within the 800 KiB budget but contains 85 chunks and includes the shared offscreen/simulator bridge. Any future split must preserve synchronous listener registration and must not rely on a service worker remaining alive.

### 3.5 State and job architecture

- Durable configuration and feature state use `chrome.storage.local`.
- Short-lived cross-context state uses `chrome.storage.session`.
- Larger binary or history data uses IndexedDB.
- Page-local storage inspection uses content-script execution only when the Storage Inspector requests it.
- Long-running HTML, image, recorder, camera, and network-monitor work coordinates with the shared offscreen document.
- Context-menu and selection handoffs use typed messages and payload/session keys.

## 4. Complete project inventory

### 4.1 Application and panel

| File or directory | Responsibility | Initialization | Background/page behavior | Finding |
|---|---|---|---|---|
| [`src/main.tsx`](D:/Projects/browser-toolbox/src/main.tsx) | React entry and global CSS import | HTML module script | Panel/document only | Confirmed: minimal entry, but global CSS is shared by several HTML entries |
| [`src/Boot.tsx`](D:/Projects/browser-toolbox/src/Boot.tsx) | Async registry/i18n/App boot gate | React mount | No page injection | High startup work; returns `null` until ready |
| [`src/app/App.tsx`](D:/Projects/browser-toolbox/src/app/App.tsx) | Providers and application tree | Loaded by `Boot` | Panel/document only | No continuous background activity |
| [`src/app/router.tsx`](D:/Projects/browser-toolbox/src/app/router.tsx) | Hash routing, session route intents, panel route messages | App mount | Session reads and storage listeners while panel lives | Medium repeated session checks; cleanup exists |
| [`src/app/layouts/AppShell.tsx`](D:/Projects/browser-toolbox/src/app/layouts/AppShell.tsx) | Header, route rendering, tool host, idle warming | App route render | Panel keyboard listener and idle imports | High/medium startup and shell dependency surface |
| [`src/app/routePreload.ts`](D:/Projects/browser-toolbox/src/app/routePreload.ts) | Deep-link and page-chunk preloading | Boot and idle callback | Panel only | Confirmed all-page idle preloading opportunity |
| [`src/app/pages/`](D:/Projects/browser-toolbox/src/app/pages) | Home, settings, category, all-tools, devtools, issue pages | React.lazy route load | Panel only | Route-lazy; home data hooks read storage |
| [`src/app/pages/home/`](D:/Projects/browser-toolbox/src/app/pages/home) | Home sections, favorites, recent tools | Home route | Panel only | Multiple independent storage-backed hooks |
| [`src/app/pages/all-tools/`](D:/Projects/browser-toolbox/src/app/pages/all-tools) | Catalog and category views | Route load | Panel only | Registry/search metadata only |
| [`src/app/pages/settings/`](D:/Projects/browser-toolbox/src/app/pages/settings) | Settings sections and search entries | Settings route/search | Panel storage listeners | Broad settings surface; defer non-visible sections |
| [`src/app/providers/ThemeApplicator.tsx`](D:/Projects/browser-toolbox/src/app/providers/ThemeApplicator.tsx) | Applies theme/palette/density and cache | App mount | Local storage read/write | Confirmed startup settings read; profile before changing |
| [`src/shared/`](D:/Projects/browser-toolbox/src/shared) | UI primitives, hooks, utility components | Imported by panel/tool chunks | Some observers in hooks | Most hook cleanup is correct |
| [`src/styles/globals.css`](D:/Projects/browser-toolbox/src/styles/globals.css) | Tailwind tokens, global rules, Inter import | Main entry and several HTML pages | CSS parse/style cost per page entry | Medium bundle-size opportunity |

### 4.2 Registry, search, and i18n

| File or directory | Responsibility | Initialization | Concern |
|---|---|---|---|
| [`src/modules/index.ts`](D:/Projects/browser-toolbox/src/modules/index.ts) | Registers 22 tool arrays | Boot dynamic import | Eager metadata graph |
| [`src/modules/*/registry.ts`](D:/Projects/browser-toolbox/src/modules) | Tool definitions, capabilities, loaders, search entries | Imported by modules index | 97 definitions; components remain lazy |
| [`src/core/registry/defineTool.ts`](D:/Projects/browser-toolbox/src/core/registry/defineTool.ts) | Normalizes definitions and attaches search entries | Registry import | Eager global search catalog |
| [`src/core/registry/toolRegistry.ts`](D:/Projects/browser-toolbox/src/core/registry/toolRegistry.ts) | Map, duplicate validation, filtering, search | Registry registration | `getAll()` creates arrays on calls; low cost but repeated |
| [`src/core/registry/categories.ts`](D:/Projects/browser-toolbox/src/core/registry/categories.ts) | Category metadata/icons | Registry registration | Icon metadata is eager |
| [`src/features/search/allToolSearchEntries.ts`](D:/Projects/browser-toolbox/src/features/search/allToolSearchEntries.ts) | Global option metadata | `defineTool` import | Approximately 25 KiB source catalog and search-index work |
| [`src/features/search/searchIndex.ts`](D:/Projects/browser-toolbox/src/features/search/searchIndex.ts) | Builds localized tool/option/settings index | Idle warm or first search | CPU burst and retained indexed strings |
| [`src/i18n/index.ts`](D:/Projects/browser-toolbox/src/i18n/index.ts) | Initializes i18next with English dictionary | Boot dynamic import | Entire English catalog is eager |
| [`src/i18n/locales/`](D:/Projects/browser-toolbox/src/i18n/locales) | Core and tool locale modules | Tool/page chunk load | Positive: most tool locales are deferred |

### 4.3 Background and offscreen

| File or directory | Responsibility | Trigger/lifecycle | Concern |
|---|---|---|---|
| [`src/chrome/background/index.ts`](D:/Projects/browser-toolbox/src/chrome/background/index.ts) | MV3 entry, top-level listeners, registrations | Service-worker evaluation | Large static coordination graph |
| [`src/chrome/background/safeInit.ts`](D:/Projects/browser-toolbox/src/chrome/background/safeInit.ts) | Isolates registration failures | Background evaluation | Positive failure isolation |
| [`src/chrome/background/contextMenus.ts`](D:/Projects/browser-toolbox/src/chrome/background/contextMenus.ts) | Serialized remove-all/rebuild menu system | Startup, settings, feature changes | Medium rebuild cost |
| [`src/chrome/background/contextMenuShown.ts`](D:/Projects/browser-toolbox/src/chrome/background/contextMenuShown.ts) | Per-context visibility/title updates | Context menu shown | Positive targeted update path |
| [`src/chrome/background/scriptRegistry.ts`](D:/Projects/browser-toolbox/src/chrome/background/scriptRegistry.ts) | Fingerprinted dynamic content-script reconciliation | Feature setting changes | Positive; prevents unregister/register storms |
| [`src/chrome/background/offscreen.ts`](D:/Projects/browser-toolbox/src/chrome/background/offscreen.ts) | Shared offscreen creation and owner leases | Jobs/features | Lease state is worker-ephemeral |
| [`src/chrome/offscreen/`](D:/Projects/browser-toolbox/src/chrome/offscreen) | Blob, recorder, camera, netmon, simulator work | Offscreen document load | Maps need expiry/release hardening |
| [`src/chrome/background/responsiveViewer/`](D:/Projects/browser-toolbox/src/chrome/background/responsiveViewer) | Simulator bridge, overlay persistence, emulation | Message/session driven | Identity script is too broad |
| [`src/chrome/background/adblock/`](D:/Projects/browser-toolbox/src/chrome/background/adblock) | DNR, filter lists, stats, dynamic content scripts | Feature state and alarms | Tab tracking listener runs while disabled |
| [`src/chrome/background/protection/`](D:/Projects/browser-toolbox/src/chrome/background/protection) | Threat rules, download guard, opened-tab guard | Feature state/navigation/downloads | Per-commit state read |
| [`src/chrome/background/interceptor/`](D:/Projects/browser-toolbox/src/chrome/background/interceptor) | DNR, page hooks, netlog, deep intercept | Tool/rule/port driven | Session flush and pending cleanup |
| [`src/chrome/background/web/`](D:/Projects/browser-toolbox/src/chrome/background/web) | Redirect tracer, link checker | Navigation or user jobs | Redirect tracer has no feature gate |
| [`src/chrome/background/webNotes/`](D:/Projects/browser-toolbox/src/chrome/background/webNotes) | Settings, menu, boot, overlay, comment commands | Navigation/settings/messages | Navigation listeners perform async work before gating |
| [`src/chrome/background/recorder/`](D:/Projects/browser-toolbox/src/chrome/background/recorder) | Capture session, badge, controls, injection | Recording session | Active-session work is expected; validate badge cadence |
| [`src/chrome/background/security-center/`](D:/Projects/browser-toolbox/src/chrome/background/security-center) | DNR, pause alarm, conditional netlog | Settings/port/message | Network observer is correctly port-gated |
| [`src/chrome/background/download-manager/`](D:/Projects/browser-toolbox/src/chrome/background/download-manager) | Download events, queue, scheduler | Download events/alarms | Always-on lightweight event surface |
| [`src/chrome/background/history-manager/`](D:/Projects/browser-toolbox/src/chrome/background/history-manager) | History event revision updates | History API events | Always-on; measure necessity |
| [`src/chrome/background/bookmarks/`](D:/Projects/browser-toolbox/src/chrome/background/bookmarks) | Bookmark menus, alarms, health, thumbnails | Bookmark events/alarms | Menu rebuild is debounced |
| [`src/chrome/background/script-studio/`](D:/Projects/browser-toolbox/src/chrome/background/script-studio) | User-script bridge, registration, updates, badge | Storage, navigation, userScripts | Tab state cleanup gap |
| [`src/chrome/background/sites/`](D:/Projects/browser-toolbox/src/chrome/background/sites) | YouTube, WhatsApp, Instagram, site menus | Settings/messages/alarms | Site-specific, mostly feature-gated |
| [`src/chrome/background/backend/`, `jobAssistant/`, `atsKeywords/`](D:/Projects/browser-toolbox/src/chrome/background) | Unwired/orphan source trees | No import from `index.ts` found | Product/dead-code decision; do not delete automatically |

### 4.4 Content and injected page inventory

| Surface | Paths | Scope and initialization | Finding |
|---|---|---|---|
| Main on-demand dispatcher | [`src/chrome/content/index.ts`](D:/Projects/browser-toolbox/src/chrome/content/index.ts), [`src/chrome/contentScriptClient.ts`](D:/Projects/browser-toolbox/src/chrome/contentScriptClient.ts) | Injected by `chrome.scripting`; installs message dispatcher | Built closure is about 285.8 KiB and statically imports many capabilities |
| Web Notes bootstrap | [`src/chrome/content/webNotesBoot.ts`](D:/Projects/browser-toolbox/src/chrome/content/webNotesBoot.ts), [`src/chrome/content/webNotes/`](D:/Projects/browser-toolbox/src/chrome/content/webNotes) | Manifest on all HTTP/HTTPS frames at idle | Highest page-impact finding |
| Simulator trigger | [`src/simulator-host/content/in-page-trigger.ts`](D:/Projects/browser-toolbox/src/simulator-host/content/in-page-trigger.ts) | Manifest on all HTTP/HTTPS pages; message listener only until used | Low idle cost |
| Simulator identity | [`src/simulator-host/content/msim-identity-entry.ts`](D:/Projects/browser-toolbox/src/simulator-host/content/msim-identity-entry.ts), generated `public/content/msim-identity.js` | Registered by background in MAIN/all frames/document_start | Registration scope is broader than active simulator sessions |
| Draw library handler | [`src/chrome/content/drawLibraries.ts`](D:/Projects/browser-toolbox/src/chrome/content/drawLibraries.ts) | Excalidraw library host only | Observer is scoped by match but lives for page lifetime |
| Adblock | [`src/chrome/content/adblock/`](D:/Projects/browser-toolbox/src/chrome/content/adblock) | Registered only when enabled; many all-frame/document_start scripts | Expected active-feature cost; generic observer is heavy on large DOMs |
| Protection | [`src/chrome/content/protection/`](D:/Projects/browser-toolbox/src/chrome/content/protection) | Registered only when enabled | Heuristics capture listeners and observer are feature-gated |
| Interceptor | [`src/chrome/content/interceptor/`](D:/Projects/browser-toolbox/src/chrome/content/interceptor) | Registered/injected when rules or capture are active | Page hooks are expensive but correctly conditional |
| Site enhancers | [`src/chrome/content/sites/`](D:/Projects/browser-toolbox/src/chrome/content/sites) | Site match plus feature state | Instagram interval and WhatsApp vendor are profiling targets |
| Form Memory | [`src/chrome/content/formMemory/`](D:/Projects/browser-toolbox/src/chrome/content/formMemory) and generated page script | On-demand/registered according to settings | Watchers are expensive but should remain user-controlled |
| Pickers/collectors | [`elementPicker.ts`](D:/Projects/browser-toolbox/src/chrome/content/elementPicker.ts), `collectors/`, `scraper/`, `seo*`, `scanImages.ts` | On-demand messages | Several high-frequency DOM reads lack shared scheduling |
| Public inject scripts | [`public/inject/`](D:/Projects/browser-toolbox/public/inject), [`public/clipboard/`](D:/Projects/browser-toolbox/public/clipboard) | Background `executeScript` or registered scripts | Some JS is hand-maintained outside TypeScript; drift risk |

### 4.5 Tests, build, and generated assets

| Area | Paths | Audit role |
|---|---|---|
| Unit/component tests | [`tests/`](D:/Projects/browser-toolbox/tests) | Existing coverage for registry, Web Notes, messaging, overlays, tools |
| Browser smoke | [`scripts/browser/smoke.mjs`](D:/Projects/browser-toolbox/scripts/browser/smoke.mjs) | Loads built extension with Playwright |
| Web Notes E2E | [`scripts/browser/web-notes-e2e.mjs`](D:/Projects/browser-toolbox/scripts/browser/web-notes-e2e.mjs) | Page overlay/navigation regression |
| Build | [`scripts/build.mjs`](D:/Projects/browser-toolbox/scripts/build.mjs), [`scripts/build-target.mjs`](D:/Projects/browser-toolbox/scripts/build-target.mjs) | Build orchestration and target outputs |
| Measurement | [`scripts/measure-build.mjs`](D:/Projects/browser-toolbox/scripts/measure-build.mjs), [`scripts/check-startup-budget.mjs`](D:/Projects/browser-toolbox/scripts/check-startup-budget.mjs), [`scripts/build-chunk-graph.mjs`](D:/Projects/browser-toolbox/scripts/build-chunk-graph.mjs) | Existing bundle gates and measurements |
| Main Vite config | [`vite.config.ts`](D:/Projects/browser-toolbox/vite.config.ts) | CRXJS, aliases, entries, manual chunks, CSS/build behavior |
| Manifest config | [`manifest.config.ts`](D:/Projects/browser-toolbox/manifest.config.ts) | MV3 permissions, scripts, WAR, DNR resources |
| Static assets | [`public/adblock/`](D:/Projects/browser-toolbox/public/adblock), `public/protection/`, `public/frames/`, `public/react-devtools/`, `public/sites/` | Shipped assets; not all are loaded at startup |
| Frozen core | [`vendor/mobile-simulator/`](D:/Projects/browser-toolbox/vendor/mobile-simulator), `public/frames/` | Must not be modified by this plan |

## 5. Complete tool-by-tool audit

### 5.1 Tool catalog notation

All 97 entries below are actual registry definitions. `Lazy` means the React body is loaded through the definition’s loader; it does not mean metadata is lazy. `Page` means content/page access. `BG` means background or Chrome API coordination. `State` names the dominant persistence path. `Overlay` identifies injected UI or page highlighting.

### 5.2 Complete registered-tool inventory

#### Accessibility

- **`accessibility.toolkit`** — `/tools/accessibility/toolkit`, loader `src/tools/accessibility/accessibility-toolkit/Tool`; Lazy; Page via audit/aids execution; BG not continuously active; State preferences/history; Overlay accessibility aids and highlights; **No issue found while inactive**.

#### API

- **`api.http-interceptor`** — `/tools/api/http-interceptor`, loader `src/tools/api/http-interceptor/Tool`; Lazy; Page access, DNR, webRequest/debugger paths when enabled; BG interceptor/netlog; State rules, groups, library, settings, API history; Overlay page toasts/config hooks; **Medium runtime cost when active, correctly on-demand for network logging**.
- **`api.request-builder`** — `/tools/api/request-builder`, loader `src/tools/api/request-builder/Tool`; Lazy; Page-independent side-panel UI; BG send/cancel handler; State API client workspace/history; Overlay none; **No idle page work found**.

#### Browser

- **`browser.picture-in-picture`** — `/tools/browser/picture-in-picture`, loader `src/tools/browser/picture-in-picture/Tool`; Lazy; Page MAIN-world video measurement/injection on action; BG context menu and state sync; State PiP settings; Overlay page PiP button when auto mode is enabled; **Auto mode requires profiling**.
- **`browser.internet-monitor`** — `/tools/browser/internet-monitor`, loader `src/tools/browser/internet-monitor/Tool`; Lazy; Page-independent; BG offscreen probe and alarm only when enabled; State session live samples and local event history; Overlay toolbar status dot; **No idle probe when disabled**.
- **`browser.speed-test`** — `/tools/browser/speed-test`, loader `src/tools/browser/speed-test/Tool`; Lazy; Page-independent; BG/offscreen network test on action; State run history; Overlay none; **No idle work found**.
- **`browser.download-manager`** — `/tools/browser/download-manager`, loader `src/tools/browser/download-manager/Tool`; Lazy; Page resource scan on action; BG downloads events, queue, scheduler; State session/live/local manager state; Overlay notifications/menu; **Always-on event listener is lightweight but should be measured at scale**.
- **`browser.history-manager`** — `/tools/browser/history-manager`, loader `src/tools/browser/history-manager/Tool`; Lazy; Page-independent; BG history events and revision signaling; State Chrome history plus preferences; Overlay context menu; **Always-on history listener is an optimization opportunity**.
- **`browser.toolkit`** — `/tools/browser/toolkit`, loader `src/tools/browser/browser-toolkit/Tool`; Lazy; Direct tab/window/download APIs on action; no separate continuous BG module; State small UI preferences; Overlay none; **No idle work found**.

#### Calculators

- **`calculators.unit-converter`** — `/tools/calculators/unit-converter`, loader `src/tools/calculators/unit-converter/Tool`; Lazy; local side-panel calculations; no BG/page work; State none; Overlay none; **No issue found**.
- **`calculators.base-converter`** — `/tools/calculators/base-converter`, loader `src/tools/calculators/base-converter/Tool`; Lazy; local side-panel calculations; no BG/page work; State none; Overlay none; **No issue found**.

#### Clipboard

- **`clipboard.manager`** — `/tools/clipboard/manager`, loader `src/tools/clipboard/clipboard-manager/Tool`; Lazy; page clipboard capture only when setting is enabled; BG capture queue and clipboard panel; State local history plus `toolbox-clipboard-images` IndexedDB; Overlay floating clipboard panel; **Medium storage/image-volume profiling target, no capture when disabled**.

#### Data

- **`data.universal-converter`** — `/tools/data/universal-converter`, loader `src/tools/data/universal-converter/Tool`; Lazy; local conversion; no continuous BG/page work; State none; Overlay none; **No issue found**.
- **`data.data-scraper`** — `/tools/data/data-scraper`, loader `src/tools/data/data-scraper/Tool`; Lazy; page selection/extraction and pagination; BG scraper job; State templates/history/preferences/session job; Overlay picker/highlight; **Active job only, cleanup and polling require validation**.

#### Date/time

- **`datetime.toolkit`** — `/tools/datetime/toolkit`, loader `src/tools/datetime/datetime-toolkit/Tool`; Lazy; local calculations and payload handoff; no continuous BG work; State local preferences/payload; Overlay none; **No issue found**.

#### Design

- **`design.css-color-studio`** — `/tools/design/css-color-studio`, loader `src/tools/design/css-color-studio/Tool`; Lazy; local; no BG/page work; State UI only; Overlay none; **No issue found**.
- **`design.color-converter`** — `/tools/design/color-converter`, loader `src/tools/design/color-converter/Tool`; Lazy; local and selection payload; no continuous BG/page work; State none; Overlay none; **No issue found**.
- **`design.color-picker`** — `/tools/design/color-picker`, loader `src/tools/design/color-picker/Tool`; Lazy; native EyeDropper or page picker action; BG executeScript picker; State palette/history; Overlay loupe/result Shadow DOM; **One-shot and disposer protected**.
- **`design.palette-generator`** — `/tools/design/palette-generator`, loader `src/tools/design/palette-generator/Tool`; Lazy; local palette generation; no continuous BG/page work; State palette preferences; Overlay none; **No issue found**.
- **`design.contrast-checker`** — `/tools/design/contrast-checker`, loader `src/tools/design/contrast-checker/Tool`; Lazy; local; no continuous BG/page work; State none; Overlay none; **No issue found**.
- **`design.font-inspector`** — `/tools/design/font-inspector`, loader `src/tools/design/font-inspector/Tool`; Lazy; all-frame on-demand content injection; BG state and top-frame tip relay; State per-tab session; Overlay light-DOM font tip; **Medium/high-frequency pointer and computed-style work when active**.
- **`design.responsive-viewer`** — `/tools/design/responsive-viewer`, loader `src/tools/design/responsive-viewer/Tool`; Lazy; simulator iframe/overlay and optional capture; BG simulator bridge, emulation, overlay persistence; State device/settings/session; Overlay full-screen simulator; **High idle identity-script registration opportunity**.
- **`design.svg-grabber`** — `/tools/design/svg-grabber`, loader `src/tools/design/svg-grabber/Tool`; Lazy; page SVG collection on action; BG message routing only; State none; Overlay none; **On-demand DOM scan**.
- **`design.layout-wireframe`** — `/tools/design/layout-wireframe`, loader `src/tools/design/layout-wireframe/Tool`; Lazy; all-frame Page Inspector injection; BG state/broadcast; State session per tab and in-page undo; Overlay Shadow DOM inspector; **High active rAF/layout-read opportunity**.
- **`design.draw`** — `/tools/design/draw`, loader `src/tools/design/draw/Tool`; Lazy; page-draw injection on action; BG page-draw and library handlers; State `one-panel-draw` IndexedDB and page settings; Overlay iframe canvas; **No idle overlay; active canvas must be profiled separately**.
- **`design.css-generator`** — `/tools/design/css-generator`, loader `src/tools/design/css-generator/Tool`; Lazy; local generator; no continuous BG/page work; State CSS library and clipboard; Overlay none; **No issue found**.

#### Developer

- **`developer.formatter-studio`** — `/tools/developer/formatter-studio`, loader `src/tools/developer/formatter-studio/Tool`; Lazy; local/payload handoff; no continuous BG/page work; State payload session; Overlay none; **No idle issue**.
- **`developer.react-devtools`** — `/tools/developer/react-devtools`, loader `src/tools/developer/react-devtools/Tool`; Lazy beta; MAIN hook/content scripts only when enabled; BG ports, devtools, tab activation; State session; Overlay React DevTools panel; **Feature-gated but high active footprint**.
- **`developer.json-toolkit`** — `/tools/developer/json-toolkit`, loader `src/tools/developer/json-toolkit/Tool`; Lazy; local/selection payload; no continuous BG/page work; State none; Overlay none; **No issue found**.
- **`developer.xml-toolkit`** — `/tools/developer/xml-toolkit`, loader `src/tools/developer/xml-toolkit/Tool`; Lazy; local/selection payload; no continuous BG/page work; State none; Overlay none; **No issue found**.
- **`developer.yaml-toolkit`** — `/tools/developer/yaml-toolkit`, loader `src/tools/developer/yaml-toolkit/Tool`; Lazy; local/selection payload; no continuous BG/page work; State none; Overlay none; **No issue found**.
- **`developer.sql-toolkit`** — `/tools/developer/sql-toolkit`, loader `src/tools/developer/sql-toolkit/Tool`; Lazy; local/selection payload; no continuous BG/page work; State none; Overlay none; **No issue found**.
- **`developer.regex-toolkit`** — `/tools/developer/regex-toolkit`, loader `src/tools/developer/regex-toolkit/Tool`; Lazy; local/selection payload; no continuous BG/page work; State library/preferences; Overlay none; **No issue found**.
- **`developer.id-toolkit`** — `/tools/developer/id-toolkit`, loader `src/tools/developer/id-toolkit/Tool`; Lazy; local; no continuous BG/page work; State none; Overlay none; **No issue found**.
- **`developer.timestamp-toolkit`** — `/tools/developer/timestamp-toolkit`, loader points to `src/tools/datetime/datetime-toolkit/Tool`; Lazy definition but disabled and legacy-routed to Date & Time; no independent runtime; State none; Overlay none; **Low dead registry metadata**.

#### Files

- **`files.file-toolkit`** — `/tools/files/file-toolkit`, loader `src/tools/files/file-toolkit/Tool`; Lazy; local file processing; no continuous BG/page work; State browser file objects/UI; Overlay none; **Heavy libraries remain route-lazy**.
- **`files.pdf-toolkit`** — `/tools/files/pdf-toolkit`, loader `src/tools/files/pdf-toolkit/Tool`; Lazy; local PDF processing, page capture, optional camera/offscreen; BG/offscreen for selected operations; State `pdf-toolkit-workspace` IndexedDB; Overlay editor/camera; **Heavy chunk is correctly deferred but requires tool-open profiling**.

#### Generators

- **`generators.qr-toolkit`** — `/tools/generators/qr-toolkit`, loader `src/tools/generators/qr-toolkit/Tool`; Lazy; local QR/barcode generation/decoding; no continuous BG/page work; State style preferences; Overlay none; **Decode libraries are route-lazy**.

#### Image

- **`image.save-as-type`** — `/tools/image/save-as-type`, loader `src/tools/image/save-as-type/Tool`; Lazy context-menu-only; BG image conversion/offscreen; State save-as settings; Overlay none; **No panel startup work**.
- **`image.image-toolkit`** — `/tools/image/image-toolkit`, loader `src/tools/image/image-toolkit/Tool`; Lazy; local image processing; no continuous BG/page work; State preferences; Overlay none; **No issue found**.
- **`image.image-downloader`** — `/tools/image/image-downloader`, loader `src/tools/image/image-downloader/Tool`; Lazy; page image scan then background download job; BG concurrency/offscreen; State job/session; Overlay none; **Active-job memory/concurrency target**.

#### Privacy

- **`privacy.ad-blocker`** — `/tools/privacy/ad-blocker`, loader `src/tools/privacy/ad-blocker/Tool`; Lazy; DNR and registered cosmetic/scriptlet content scripts when enabled; BG filter lists, stats, alarms; State local settings/totals plus session live stats; Overlay page cosmetic changes; **High active page cost; disabled tab tracking still does work**.
- **`privacy.web-protection`** — `/tools/privacy/web-protection`, loader `src/tools/privacy/web-protection/Tool`; Lazy; DNR and guard content scripts when enabled; BG threat rules, download and opened-tab guard; State protection settings/stats/rules; Overlay protection prompts; **High navigation state-read opportunity; disabled content scripts are correctly absent**.

#### Productivity

- **`productivity.tasks`** — `/tools/productivity/tasks`, loader `src/tools/productivity/tasks/Tool`; Lazy; local/context-menu/notification actions; BG alarms/notifications; State task data and reminders; Overlay notifications; **Alarm only when needed**.
- **`productivity.notes`** — `/tools/productivity/notes`, loader `src/tools/productivity/notes/Tool`; Lazy; local panel editor; no continuous page/BG work; State local storage; Overlay none; **No issue found**.
- **`productivity.web-notes`** — `/tools/productivity/web-notes`, loader `src/tools/productivity/web-notes/Tool`; Lazy panel plus static all-frame bootstrap; BG menu, storage, injection, frame sync; State per-page comments/settings; Overlay iframe sidebar, markers, hit pads; **Highest page-idle concern**.
- **`productivity.timer`** — `/tools/productivity/timer`, loader `src/tools/productivity/timer/Tool`; Lazy; local panel; BG alarms and completion overlay; State timer model; Overlay completion card; **Timer event-driven when active**.
- **`productivity.tab-manager`** — `/tools/productivity/tab-manager`, loader `src/tools/productivity/tab-manager/Tool`; Lazy; direct tab APIs on panel action; no continuous BG work; State UI preferences; Overlay none; **No issue found**.
- **`productivity.form-autofill`** — `/tools/productivity/form-autofill`, loader `src/tools/productivity/form-autofill/Tool`; Lazy beta; page form memory/content injection when enabled; BG navigation scheduling and file pruning; State form memory/files; Overlay toast; **Medium disabled-navigation gate opportunity**.
- **`productivity.snippets`** — `/tools/productivity/snippets`, loader `src/tools/productivity/snippets/Tool`; Lazy; local panel; no continuous BG/page work; State local snippets; Overlay none; **No issue found**.
- **`productivity.workspaces`** — `/tools/productivity/workspaces`, loader `src/tools/productivity/workspaces/Tool`; Lazy; direct tabs/windows on action; no continuous BG work; State workspace local data; Overlay none; **No issue found**.
- **`productivity.bookmarks`** — `/tools/productivity/bookmarks`, loader `src/tools/productivity/bookmarks/Tool`; Lazy; Chrome bookmarks API; BG bookmark event listeners, menus, thumbnails/health; State bookmark workspace/IndexedDB thumbnails; Overlay menus; **Event-driven, menu rebuild debounce is positive**.
- **`productivity.reading-list`** — `/tools/productivity/reading-list`, loader `src/tools/productivity/reading-list/Tool`; Lazy; local/session handoff and context menu; BG click handlers; State reading-list local data; Overlay none; **No issue found**.

#### QA

- **`qa.element-inspector`** — `/tools/qa/element-inspector`, loader `src/tools/qa/element-inspector/Tool`; Lazy; on-demand page picker and all-frame injection; BG state/broadcast; State picked element/history/session; Overlay light DOM picker; **Medium pointer/layout and coexistence opportunity**.
- **`qa.selector-generator`** — `/tools/qa/selector-generator`, loader `src/tools/qa/selector-generator/Tool`; Lazy; on-demand picker; BG/content messages; State session result; Overlay picker; **Shares picker mutex risk**.
- **`qa.selector-studio`** — `/tools/qa/selector-studio`, loader `src/tools/qa/selector-studio/Tool`; Lazy; page highlight/picker and devtools/sidebar paths; BG command and frame focus; State history/session; Overlay highlight layer; **Static multi-match geometry work; coexistence validation required**.
- **`qa.xpath-tester`** — `/tools/qa/xpath-tester`, loader `src/tools/qa/xpath-tester/Tool`; Lazy; direct executeScript evaluation; no continuous BG work; State local UI; Overlay none; **No idle issue**.
- **`qa.test-data-generator`** — `/tools/qa/test-data-generator`, loader `src/tools/qa/test-data-generator/Tool`; Lazy; local; no continuous BG/page work; State none; Overlay none; **No issue found**.
- **`qa.bug-reporter`** — `/tools/qa/bug-reporter`, loader `src/tools/qa/bug-reporter/Tool`; Lazy; active-page environment and screenshot on action; BG capture; State draft/history/preferences; Overlay capture editor; **On-demand heavy action**.

#### Screenshots

- **`screenshots.capture`** — `/tools/screenshots/capture`, loader `src/tools/screenshots/capture/Tool`; Lazy; page capture/scroll script on action; BG capture/session/download; State screenshot history/IndexedDB; Overlay selection/capture controls; **Capture cost is active-only but should be benchmarked**.
- **`screenshots.recorder`** — `/tools/screenshots/recorder`, loader `src/tools/screenshots/recorder/Tool`; Lazy; tab/screen recording; BG offscreen/session/badge; State `toolbox-recordings` IndexedDB and session; Overlay recorder pill/countdown; **Active-session timers expected, cleanup critical**.

#### Security

- **`security.cyber-center`** — `/tools/security/cyber-center`, loader `src/tools/security/cyber-center/Tool`; Lazy; direct page audit and optional network log; BG DNR, pause alarm, conditional netlog; State security settings/events/providers/DNS history; Overlay scan/audit UI; **Network observer is correctly port-gated**.
- **`security.toolkit`** — `/tools/security/toolkit`, loader `src/tools/security/security-toolkit/Tool`; Lazy; local; no continuous BG/page work; State none; Overlay none; **No issue found**.
- **`security.encoder-decoder`** — `/tools/security/encoder-decoder`, loader `src/tools/security/encoder-decoder/Tool`; Lazy; local/selection payload; no continuous BG/page work; State none; Overlay none; **No issue found**.
- **`security.hash-toolkit`** — `/tools/security/hash-toolkit`, loader `src/tools/security/hash-toolkit/Tool`; Lazy; local/selection payload; no continuous BG/page work; State digest/baseline preferences; Overlay none; **No issue found**.
- **`security.jwt-toolkit`** — `/tools/security/jwt-toolkit`, loader `src/tools/security/jwt-toolkit/Tool`; Lazy; local/selection payload; no continuous BG/page work; State none; Overlay none; **No issue found**.
- **`security.password-generator`** — `/tools/security/password-generator`, loader `src/tools/security/password-generator/Tool`; Lazy; local; no continuous BG/page work; State generator preferences; Overlay none; **No issue found**.
- **`security.random-generator`** — `/tools/security/random-generator`, loader `src/tools/security/random-generator/Tool`; Lazy; local; no continuous BG/page work; State none; Overlay none; **No issue found**.

#### SEO

- **`seo.toolkit`** — `/tools/seo/toolkit`, loader `src/tools/seo/seo-toolkit/Tool`; Lazy; on-demand page metadata/DOM scan and highlights; BG message routing; State tool preferences/export; Overlay SEO highlight classes/style; **Active full-page scans require profiling**.

#### Sites

- **`sites.script-studio`** — `/tools/sites/script-studio`, loader `src/tools/sites/script-studio/Tool`; Lazy; userScripts/page bridge; BG registration, updates, badge, install detection; State scripts/settings/index/session; Overlay install/status UI; **Medium tab badge/state cleanup opportunity**.
- **`sites.youtube`** — `/tools/sites/youtube`, loader `src/tools/sites/youtube/Tool`; Lazy; site-specific registered scripts only when enabled; BG state, SponsorBlock/dislikes; State YouTube feature settings; Overlay site controls; **Active site cost, not idle when disabled**.
- **`sites.instagram`** — `/tools/sites/instagram`, loader `src/tools/sites/instagram/Tool`; Lazy; site-specific scripts only when enabled; BG state/DNR ghost-story rule; State Instagram settings; Overlay site controls; **Active interval/observer needs profiling**.
- **`sites.twitter`** — `/tools/sites/twitter`, loader `src/tools/sites/twitter/Tool`; Lazy; panel-local search utility; no continuous BG/page work; State local UI; Overlay none; **No issue found**.
- **`sites.linkedin`** — `/tools/sites/linkedin`, loader `src/tools/sites/linkedin/Tool`; Lazy; panel-local formatter utility; no continuous BG/page work; State local UI; Overlay none; **No issue found**.
- **`sites.whatsapp`** — `/tools/sites/whatsapp`, loader `src/tools/sites/whatsapp/Tool`; Lazy; site scripts and vendor runtime only when enabled; BG schedule, broadcast, presence, analytics; State WhatsApp settings/campaigns and deleted-message cache; Overlay site drawer/analytics; **Active vendor cost and unbounded cache require profiling/cleanup**.

#### Storage

- **`storage.inspector`** — `/tools/storage/inspector`, loader `src/tools/storage/storage-inspector/Tool`; Lazy; on-demand content snapshot/write; BG message routing; State panel preferences; Overlay none; **Full snapshots are large by design and should remain user-triggered**.

#### Text

- **`text.studio`** — `/tools/text/studio`, loader `src/tools/text/text-studio/Tool`; Lazy; local workspace; no continuous BG/page work; State UI/payload; Overlay none; **No issue found**.
- **`text.formatter`** — `/tools/text/formatter`, loader `src/tools/text/text-formatter/Tool`; Lazy; local/selection payload; no continuous BG/page work; State none; Overlay none; **No issue found**.
- **`text.case-converter`** — `/tools/text/case-converter`, loader `src/tools/text/text-case-converter/Tool`; Lazy; local/selection payload; no continuous BG/page work; State none; Overlay none; **No issue found**.
- **`text.whitespace-cleaner`** — `/tools/text/whitespace-cleaner`, loader `src/tools/text/whitespace-cleaner/Tool`; Lazy; local; no continuous BG/page work; State none; Overlay none; **No issue found**.
- **`text.analyzer`** — `/tools/text/analyzer`, loader `src/tools/text/text-analyzer/Tool`; Lazy; local/selection payload; no continuous BG/page work; State none; Overlay none; **No issue found**.
- **`text.line-tools`** — `/tools/text/line-tools`, loader `src/tools/text/line-tools/Tool`; Lazy; local; no continuous BG/page work; State none; Overlay none; **No issue found**.
- **`text.find-replace`** — `/tools/text/find-replace`, loader `src/tools/text/find-replace/Tool`; Lazy; local; no continuous BG/page work; State none; Overlay none; **No issue found**.
- **`text.diff`** — `/tools/text/diff`, loader `src/tools/text/text-diff/Tool`; Lazy; local/selection payload; no continuous BG/page work; State session draft/preferences; Overlay none; **No issue found**.
- **`text.read-aloud`** — `/tools/text/read-aloud`, loader `src/tools/text/read-aloud/Tool`; Lazy; page readable-text/selection extraction on action; BG message routing and TTS path; State preferences; Overlay none; **No idle page work found**.
- **`text.dummy-data`** — `/tools/text/dummy-data`, loader `src/tools/text/dummy-data/Tool`; Lazy; local; no continuous BG/page work; State none; Overlay none; **No issue found**.

#### Web

- **`web.toolkit`** — `/tools/web/toolkit`, loader `src/tools/web/web-toolkit/Tool`; Lazy; workspace shell for web tools; child tools own page/BG work; State workspace; Overlay child-specific; **No independent idle work found**.
- **`web.url-toolkit`** — `/tools/web/url-toolkit`, loader `src/tools/web/url-toolkit/Tool`; Lazy; local/selection/link payload; no continuous BG/page work; State none; Overlay none; **No issue found**.
- **`web.link-toolkit`** — `/tools/web/link-toolkit`, loader `src/tools/web/link-toolkit/Tool`; Lazy; page links/crawl/graph; BG link-checker/crawl jobs; State intelligence/crawl settings; Overlay link marks; **Active full-page scan and crawl cost**.
- **`web.image-links`** — `/tools/web/image-links`, loader `src/tools/web/image-links/Tool`; Lazy; page image scan; BG message/job support; State local filters; Overlay preview/marks; **On-demand DOM scan**.
- **`web.page-info`** — `/tools/web/page-info`, loader `src/tools/web/page-info/Tool`; Lazy; page metadata scan; no continuous BG work; State none; Overlay none; **On-demand DOM scan**.
- **`web.tech-stack`** — `/tools/web/tech-stack`, loader `src/tools/web/tech-stack/Tool`; Lazy; active-tab isolated/MAIN scan and one cache-mode document fetch; BG only scripting call; State scan UI; Overlay none; **On-demand, redundant header fetch is a measurement opportunity**.
- **`web.redirect-tracer`** — `/tools/web/redirect-tracer`, loader `src/tools/web/redirect-tracer/Tool`; Lazy; reads background navigation trace; BG listener currently records all main-frame navigations; State session trace; Overlay none; **High disabled/inactive navigation work**.
- **`web.link-checker`** — `/tools/web/link-checker`, loader `src/tools/web/link-checker/Tool`; Lazy; page crawl and background concurrency queue; State crawl settings/job; Overlay link marks; **Active-job only**.
- **`web.utm-builder`** — `/tools/web/utm-builder`, loader `src/tools/web/utm-builder/Tool`; Lazy; local; no continuous BG/page work; State none; Overlay none; **No issue found**.
- **`web.copy-markdown`** — `/tools/web/copy-markdown`, loader `src/tools/web/copy-markdown/Tool`; Lazy; page/selection extraction on action; BG message/payload only; State payload; Overlay none; **On-demand**.
- **`web.html-bundle`** — `/tools/web/html-bundle`, loader `src/tools/web/html-bundle/Tool`; Lazy; page scan/build/crawl; BG job/offscreen/download; State session job and retained ZIP bytes; Overlay progress UI; **Medium payload/memory opportunity**.

### 5.3 Tool-family conclusions

- Pure calculators, converters, generators, most security tools, most text tools, Twitter/LinkedIn utilities, notes, snippets, workspaces, and local CSS/color tools show no continuous page or background work.
- Page-access tools are mostly on-demand through `src/chrome/content/index.ts`, but the shared injected bundle is larger than any one request needs.
- Active enforcement tools intentionally consume page resources when enabled. The optimization goal is to reduce disabled-state work and narrow active observers, not remove enforcement.
- Workspace children are real registered definitions but are hidden from primary catalog sections through [`src/core/registry/workspaces.ts`](D:/Projects/browser-toolbox/src/core/registry/workspaces.ts) and [`src/core/registry/sections.ts`](D:/Projects/browser-toolbox/src/core/registry/sections.ts).
- `developer.timestamp-toolkit` is disabled and legacy-routed; it should not be counted as an active user-facing tool.

## 6. Extension startup and loading analysis

### 6.1 Current startup sequence

1. `index.html` runs `theme-boot.js`, reads cached page-local theme values, and paints the static boot shell.
2. `src/main.tsx` imports global CSS and mounts `Boot`.
3. `Boot` dynamically imports `@/modules`, `@/app/routePreload`, `@/i18n`, and `@/app/App` in a `Promise.all`.
4. `registerModules()` imports all registry definitions and invalidates search.
5. `preloadRouteFromHash()` imports the current route or tool loader.
6. `Boot` sets `ready`, then its separate `lazy(() => import('@/app/App'))` resolves the App chunk.
7. `AppShell` mounts route UI, settings/theme hooks, header controls, and panel keyboard listeners.
8. An idle callback imports Command Palette, warms the complete search index, and preloads all major app pages.

### 6.2 Confirmed startup costs

| ID | Location | Evidence | Severity/status |
|---|---|---|---|
| H4 | [`src/Boot.tsx`](D:/Projects/browser-toolbox/src/Boot.tsx) L8-L21 | The boot gate waits for registry, route preload, i18n, and App imports before rendering App; App is also represented by a separate React.lazy declaration | High confirmed startup work; user-visible benefit requires runtime measurement |
| H4a | [`src/modules/index.ts`](D:/Projects/browser-toolbox/src/modules/index.ts) L3-L54 | All 22 registries and category metadata are imported before first usable App | High confirmed eager metadata |
| H4b | [`src/i18n/index.ts`](D:/Projects/browser-toolbox/src/i18n/index.ts) L1-L25 | Full English resource is imported into startup i18n | Medium/high confirmed payload |
| H4c | [`src/app/layouts/AppShell.tsx`](D:/Projects/browser-toolbox/src/app/layouts/AppShell.tsx) L77-L82 | Idle callback imports Command Palette, warms search, and preloads all shell pages | Medium confirmed deferred burst |
| H4d | [`src/app/routePreload.ts`](D:/Projects/browser-toolbox/src/app/routePreload.ts) L59-L67 | All major app pages are prefetched regardless of likely navigation | Medium confirmed network/cache opportunity |
| M3 | [`src/features/search/searchIndex.ts`](D:/Projects/browser-toolbox/src/features/search/searchIndex.ts) L170-L220 | Index construction localizes/builds tool, option, and settings rows and retains lowercase haystacks | Medium confirmed CPU/memory burst |
| M13 | [`src/styles/globals.css`](D:/Projects/browser-toolbox/src/styles/globals.css) L1-L13 | Tailwind, global rules, and variable Inter are in a shared CSS graph; built globals are about 409 KiB | Medium measurement-dependent style/font cost |

### 6.3 Startup optimization plan

1. Keep the static boot shell, but measure first usable shell paint separately from first fully hydrated route.
2. Remove the redundant eager App import from the boot `Promise.all` only after verifying the lazy App path resolves identically.
3. Load only the current route and current tool loader before first interaction. Move settings/keyboard-shortcut/all-tools/category preloads behind user intent or a longer idle budget.
4. Build the search index on first palette open, or warm it in an idle callback only when the panel remains visible and the device has idle budget.
5. Split optional header controls such as Tech Stack and network/protection indicators if their chunk currently lands in the home graph; preserve their visible fallback and settings behavior.
6. Evaluate route-level i18n chunking only if the existing English catalog continues to dominate the startup budget. Core navigation strings must remain immediately available.
7. Preserve startup gates in [`scripts/check-startup-budget.mjs`](D:/Projects/browser-toolbox/scripts/check-startup-budget.mjs) and add a first-usable-render metric rather than raising limits.

## 7. Background worker and MV3 audit

### 7.1 Service-worker entry and registrations

[`src/chrome/background/index.ts`](D:/Projects/browser-toolbox/src/chrome/background/index.ts) registers:

- `runtime.onInstalled`, `runtime.onStartup`, `permissions.onAdded`.
- One centralized `contextMenus.onClicked` router.
- `commands.onCommand`.
- 45+ `safeRegister` or bind calls covering messaging, menus, jobs, feature state, overlays, site integrations, simulator, and security.
- `startMessageRouter()`.

Static scan found 120 background event listener registrations in 57 files. The most frequent background APIs are storage changes, tab updates/removals/activation, alarms, runtime messages, web navigation, web requests, downloads, bookmarks, notifications, debugger, and history.

### 7.2 Background findings

| ID | File/function | Current behavior | Severity/status |
|---|---|---|---|
| H5 | [`src/chrome/background/web/redirectTracer.ts`](D:/Projects/browser-toolbox/src/chrome/background/web/redirectTracer.ts) `registerRedirectTracer` L54-L74 | Records every main-frame commit, before-navigation, and error into a session-backed trace without checking whether the tool is in use | High confirmed unnecessary navigation work |
| H6 | [`src/chrome/background/protection/smartRedirect.ts`](D:/Projects/browser-toolbox/src/chrome/background/protection/smartRedirect.ts) `onCommitted` L153-L168 | Reads protection state for every main-frame commit before returning when protection is disabled | High confirmed repeated state read; cache/gating design required |
| H7 | [`src/chrome/background/formMemory/index.ts`](D:/Projects/browser-toolbox/src/chrome/background/formMemory/index.ts) `registerFormMemory` L314-L329 | Schedules on every completed navigation and frame completion, then reads state before disabled/learn checks | High confirmed navigation scheduling; disabled-path cost |
| H7a | [`src/chrome/background/webNotes/index.ts`](D:/Projects/browser-toolbox/src/chrome/background/webNotes/index.ts) `bootTab` L420-L466 | Debounced navigation listeners still query tabs and load Web Notes settings before discovering ineligible/disabled pages | High confirmed broad navigation work |
| H7b | [`src/chrome/background/adblock/index.ts`](D:/Projects/browser-toolbox/src/chrome/background/adblock/index.ts) `registerTabTracking` L52-L64 | Tracks tab metadata and may reconcile network count even while adblock is disabled | High confirmed disabled-state work |
| M9 | [`src/chrome/background/adblock/index.ts`](D:/Projects/browser-toolbox/src/chrome/background/adblock/index.ts) `registerAdblock` L69-L80 | Adds install/startup sync listeners in addition to top-level startup sync | Medium confirmed duplicate sync path |
| M10 | [`src/chrome/background/script-studio/index.ts`](D:/Projects/browser-toolbox/src/chrome/background/script-studio/index.ts) L29-L33 | Updates badge on every completed navigation or URL change | Medium confirmed broad tab listener |
| M11 | [`src/chrome/background/siteQuickActions.ts`](D:/Projects/browser-toolbox/src/chrome/background/siteQuickActions.ts) L253-L263 | Refreshes active-tab context-menu labels on every tab activation | Medium confirmed tab-switch work |
| M12 | [`src/chrome/background/contextMenus.ts`](D:/Projects/browser-toolbox/src/chrome/background/contextMenus.ts) L42-L121 | Removes all context menus and rebuilds all enabled entries; a promise queue serializes but does not coalesce all requests | Medium confirmed rebuild cost |
| M14 | [`src/chrome/background/offscreen.ts`](D:/Projects/browser-toolbox/src/chrome/background/offscreen.ts) L5-L70 | Lease owners are in-memory and disappear on worker termination; an offscreen document may outlive in-memory ownership | Medium MV3 lifecycle risk |
| M15 | [`src/chrome/background/interceptor/networkLog.ts`](D:/Projects/browser-toolbox/src/chrome/background/interceptor/networkLog.ts) and [`src/chrome/background/security-center/networkObserver.ts`](D:/Projects/browser-toolbox/src/chrome/background/security-center/networkObserver.ts) | Some pending tab-scoped maps are not fully scrubbed on tab removal | Medium confirmed cleanup gap |
| M16 | [`src/chrome/background/script-studio/bridge.ts`](D:/Projects/browser-toolbox/src/chrome/background/script-studio/bridge.ts) | `tabState` is set during bridge use but has no verified `tabs.onRemoved` cleanup | Medium confirmed unbounded-by-tab lifetime |
| M17 | [`src/chrome/background/sites/whatsapp.ts`](D:/Projects/browser-toolbox/src/chrome/background/sites/whatsapp.ts) | `deletedCache` has no explicit size or age cap | Medium confirmed cache growth risk |
| L5 | [`src/chrome/background/backend/`, `jobAssistant/`, `atsKeywords/`](D:/Projects/browser-toolbox/src/chrome/background) | Source trees are not imported by the service-worker entry | Low maintenance/dead-code finding; product decision required |

### 7.3 Positive MV3 findings

- Listener registration is synchronous at module evaluation and uses `safeRegister`.
- Durable settings/jobs are stored in Chrome storage; in-memory maps are generally treated as caches.
- Dynamic content-script reconciliation fingerprints desired registrations.
- Security netlog attaches webRequest listeners only while a port is connected.
- Network/interceptor buffers are bounded by configured log sizes, though pending maps still need cleanup.
- The design does not use artificial permanent keep-alives.

### 7.4 Background optimization strategy

- Introduce feature-state caches only with explicit `storage.onChanged` invalidation and a storage read fallback after worker restart.
- Prefer `onShown` context-menu updates over tab-activation refresh where possible.
- Keep listeners registered synchronously for MV3, but make their first operation a cheap URL/feature/session gate.
- Remove duplicate top-level/module startup sync only after proving each path has no Firefox-specific or direct-import dependency.
- Add `tabs.onRemoved`, `tabs.onReplaced`, and job-abort cleanup for every tab/window-keyed map.
- Treat the offscreen document as independently discoverable with `runtime.getContexts`; never assume an in-memory lease survives worker termination.

## 8. Content scripts and webpage performance

### 8.1 Manifest and injection matrix

| Entry | Match/run timing | Frames/world | Immediate behavior | Status |
|---|---|---|---|---|
| `src/chrome/content/index.ts` | Sentinel invalid host, `document_idle` | Top isolated; real use is programmatic injection | Installs dispatcher only when injected | Positive architecture, but injected closure is broad |
| `src/simulator-host/content/in-page-trigger.ts` | All HTTP/HTTPS, `document_idle` | Top isolated | Message listener; dynamically opens simulator host | Low idle cost |
| `src/chrome/content/webNotesBoot.ts` | All HTTP/HTTPS, `document_idle` | All frames isolated | Loads state, binds context/message handlers, boots Web Notes | High confirmed page cost |
| `src/chrome/content/drawLibraries.ts` | Excalidraw library host, `document_idle` | Top isolated | Rewrites links, installs document subtree observer/click listeners | Scoped but permanent for matching page |

Registered feature scripts include adblock, protection, interceptor, YouTube, WhatsApp, Instagram, PiP, clipboard capture, shortcut dispatcher, React DevTools, and simulator identity. Most are reconciled only when their setting/session is active.

### 8.2 High-impact content findings

| ID | File/function | Evidence | Severity/status |
|---|---|---|---|
| H1 | [`manifest.config.ts`](D:/Projects/browser-toolbox/manifest.config.ts) L116-L121 and [`src/chrome/content/webNotesBoot.ts`](D:/Projects/browser-toolbox/src/chrome/content/webNotesBoot.ts) L82-L122 | Static all-frame boot on every HTTP/HTTPS page; `bootWebNotes()`/frame agent runs before explicit tool activation | High confirmed page-scope overhead |
| H2 | [`src/chrome/background/shortcuts.ts`](D:/Projects/browser-toolbox/src/chrome/background/shortcuts.ts) L60-L69 and [`src/chrome/background/shortcutContentScripts.ts`](D:/Projects/browser-toolbox/src/chrome/background/shortcutContentScripts.ts) | `syncShortcutContentScripts(true)` is unconditional; public dispatcher captures keydown in all matching frames | High confirmed page-scope overhead |
| H3 | [`src/chrome/background/responsiveViewer/msimRuntime.ts`](D:/Projects/browser-toolbox/src/chrome/background/responsiveViewer/msimRuntime.ts) L6-L54 | Registers `msim-identity` for all HTTP/HTTPS pages, all frames, MAIN, document_start during background registration | High confirmed broad registration |
| M1 | [`src/chrome/content/index.ts`](D:/Projects/browser-toolbox/src/chrome/content/index.ts) L6-L30 and built closure | A single on-demand injection statically imports page inspectors, collectors, scraper, Web Notes runtime, HTML bundle and engines; built closure is about 285.8 KiB | Medium confirmed parse/compile opportunity |
| M2 | [`src/chrome/content/adblock/cosmetic.ts`](D:/Projects/browser-toolbox/src/chrome/content/adblock/cosmetic.ts) L384-L420 | Active adblock observes full document subtree and attributes; feature-gated but potentially costly on large SPAs | Medium active-feature profiling |
| M3a | [`src/chrome/content/sites/instagram/main.ts`](D:/Projects/browser-toolbox/src/chrome/content/sites/instagram/main.ts) | Active Instagram path uses a recurring player-enforcement interval | Medium active-feature profiling |
| L2 | [`src/chrome/content/pip/auto.ts`](D:/Projects/browser-toolbox/src/chrome/content/pip/auto.ts) and [`src/chrome/content/formMemory/collect.ts`](D:/Projects/browser-toolbox/src/chrome/content/formMemory/collect.ts) | `querySelectorAll('*')`-style scans exist in active feature code | Low/medium active-feature opportunity |

### 8.3 Web Notes recommendation

The highest-impact content change should be a minimal bootstrap protocol:

1. Keep a tiny manifest script that can answer readiness and receive an explicit boot command.
2. Avoid loading Web Notes state and attaching pointer/selection/route listeners until settings say the feature is active or the background/panel sends a command.
3. Preserve all-frame frame-agent behavior once activation occurs.
4. Preserve exclusions, incognito settings, auto-restore, SPA route events, selection toolbar, floating sidebar, comments, hit pads, and background commands.
5. Remove duplicate handling from the on-demand dispatcher or make one owner authoritative for `WEB_NOTES_*` messages.

This is a high-risk change and must follow baseline profiling and Web Notes E2E regression tests.

### 8.4 Capability splitting recommendation

Split the current dispatcher by capability only if the built bundle and activation benchmarks show meaningful parse/compile cost. Candidate new files:

- `src/chrome/content/handlers/pageInfo.ts`
- `src/chrome/content/handlers/pageLinks.ts`
- `src/chrome/content/handlers/inspectors.ts`
- `src/chrome/content/handlers/analysis.ts`
- `src/chrome/content/handlers/jobs.ts`

The existing `src/chrome/content/index.ts` should remain the message contract/router. Handlers should be dynamically imported only for their message family, with an explicit duplicate-load promise cache. This must not create a race where the first async handler loses `sendResponse`.

## 9. Overlay, floating UI, and DOM injection audit

### 9.1 Overlay inventory

| Surface | Host/DOM model | Z-index/routing | Lifecycle | Finding |
|---|---|---|---|---|
| Page Inspector | `#tbx-page-inspector`, open Shadow DOM, fixed host | 2147483646; pointer-events none host | Create on enable, teardown on disable | Correct teardown; continuous active rAF |
| Font Inspector | `#toolbox-font-overlay`, light DOM top tip | 2147483646; pointer-events none | Create/show/hide/remove on disable | Overlaps Page Inspector pointer work |
| QA element picker | `#toolbox-element-picker-overlay` and label, light DOM | 2147483646/2147483647 | Destroy after pick/cancel | Mousemove has no rAF; no global mutex |
| Selector Studio/scraper | Fixed light-DOM highlight layers | Around 2147483645 | Clear/replace | Static geometry can become stale after scroll |
| Web Notes | `#one-panel-web-notes-host`, Shadow DOM iframe; separate highlight layer/hit pads | Around 2147483644/2147483643 | Long-lived while active | Correct owner removal; passive boot is the issue |
| Page Draw | `#one-panel-page-draw-host`, Shadow DOM iframe | Around 2147483646 | Inject/remove on action | One-shot/active session model is appropriate |
| Color Picker | Shadow hosts `tbx-color-picker-host`/result | 2147483647 | `__dispose` and replacement guard | Good duplicate protection |
| Clipboard panel | Shadow host `tbx-clipboard-panel-host` | 2147483646 | Remove previous before mount | Good duplicate protection |
| Screenshot | Shadow selection/menu hosts and crop layers | Around 3646/3647 | Capture session | Active-only, validate cleanup |
| Recorder | Closed-shadow pill/countdown | Around 3646/3647 | Recording session | Active timers require cleanup |
| Protection | Closed-shadow modal/banner | Around 3645/3646 | Threat event | Can block other overlays by design |
| Accessibility aids | Shadow overlay | Around 3646/3647 | Audit/action lifecycle | Full-DOM/redraw paths need profiling |
| PiP/site UI | Page DOM/Shadow or fixed button | Around 3647 | Feature/site state | Site-specific coexistence |

### 9.2 Confirmed coexistence concerns

- Page Inspector and Font Inspector both use capture-phase pointer movement and can perform independent style/geometry work.
- Page Inspector’s click blocking can interfere with QA picker or scraper picker if both are enabled.
- Web Notes, Page Draw, Color Picker, Screenshot, Protection, and Recorder use close z-index ranges; the last active host may visually win.
- No single overlay coordinator arbitrates picking/inspection ownership.
- Most individual overlays have duplicate-host guards and cleanup; a central renderer replacement is not justified.

### 9.3 Shared lifecycle plan

If profiling confirms conflicts, add only a coordinator such as `src/chrome/content/overlay/overlayCoordinator.ts`. Its responsibilities should be:

- Register a tool owner with a stable ID.
- Record activation/deactivation and disposer callbacks.
- Enforce mutually exclusive picking/inspection modes where required.
- Provide a z-index allocation policy without changing existing visual design.
- Remove stale ownership on pagehide/navigation and prevent duplicate hosts.
- Keep independent tools’ DOM, Shadow DOM, iframe, and rendering implementations separate.

Do not use the coordinator to merge Web Notes, Page Draw, screenshot, protection, or simulator renderers.

Lifecycle decisions:

- Page Inspector: create on activation, keep while active, destroy on disable; stop rAF when no active work.
- Font tip: create on first show, remove on disable; retain only while Font Inspector is active.
- QA/scraper pickers: create on start, destroy after selection/cancel.
- Selector/SEO/link highlight layers: create for the operation, clear on completion or explicit reset; refresh on scroll only if the feature promises live tracking.
- Web Notes/Page Draw: keep iframe mounted only while the owner session is active.
- Color picker/clipboard/screenshot menus: retain one-shot disposer and existing duplicate guard.

## 10. Element Inspector performance

This section covers the live Page Inspector used by Layout Wireframe and distinguishes it from the QA element picker.

### 10.1 Current behavior

[`src/chrome/content/pageInspector/inspector.ts`](D:/Projects/browser-toolbox/src/chrome/content/pageInspector/inspector.ts):

- Resolves targets through `event.composedPath()`.
- Uses capture-phase `pointermove`, pointer-up/cancel, keyboard, scroll, resize, mouseout, pointerleave, and blocked click/pointer events.
- Schedules rendering with `requestAnimationFrame`.
- Reads `getBoundingClientRect()` for live hover and selected elements.
- Reads computed style and margin/border/padding values when box-model display is enabled.
- Rebuilds tooltip content only when the target changes, but repositions using `offsetWidth`/`offsetHeight`.
- Rebuilds the panel on selected-element changes and panel actions.
- Teardown removes listeners, host, rAF, and frame-focus registration.

### 10.2 Confirmed concerns and proposed changes

| ID | Code | Problem | Plan |
|---|---|---|---|
| M1a | `render()` L656-L721 | `if (drag || sel || live) schedule()` maintains a continuous rAF loop while inspection is active | Replace continuous scheduling with invalidation-based frames: pointer target change, scroll/resize, selection/edit, drag, or explicit panel update; retain one follow-up frame for geometry stabilization |
| M1b | `render()` L660-L675 | Geometry and computed-style reads occur inside each scheduled render | Batch all reads first, then writes; skip box-model reads when the visible state did not change |
| M1c | `render()` L704-L716 | Guides are rebuilt with `replaceChildren()` and new nodes in every active frame | Reuse guide nodes or update only when selected/live target/rects change |
| M1d | `renderPanel()` L790-L866 | Panel controls and computed-style fields are rebuilt on panel rerender | Keep panel rebuild tied to selected element/tab/options, not pointer movement; refresh values in place |
| M1e | `onBlocked()` L488-L503 | Selection mode intentionally blocks page clicks; concurrent picker tools are not coordinated | Add coordinator arbitration or explicit cancellation of competing picker mode |

### 10.3 Preservation requirements

- Keep hover highlighting, box model, guides, selector/style information, editing, undo/reset, resize/move, iframe focus, Shadow DOM targeting, and keyboard behavior.
- Do not remove `preventDefault`/`stopImmediatePropagation` from selection mode without a replacement that preserves click capture.
- Ensure normal page behavior is unchanged when the inspector is disabled.
- Test selection in inputs/contenteditable, nested frames, scrolling pages, SPA DOM replacement, fixed/sticky elements, and pages with their own pointer handlers.

## 11. Font Inspector performance

### 11.1 Current behavior

[`src/chrome/content/designModes.ts`](D:/Projects/browser-toolbox/src/chrome/content/designModes.ts):

- Activates only after `FONT_INSPECTOR_TOGGLE`.
- Uses capture-phase `pointermove`, pointerleave, mouseout, and top-frame blur handling.
- Resolves the composed-path element and skips toolbox roots/media.
- Computes a target key using tag and rounded bounding-box position.
- Applies a 32 ms hover threshold, then reads `fontFamily`, `fontSize`, `fontWeight`, and `lineHeight`.
- Relays frame tips through `postMessage` or background messaging.
- Removes listeners and tip DOM on detach.
- Does not scan the full document and does not issue Google Fonts requests.

### 11.2 Plan

- Keep targeted computed-style behavior and the top-frame tooltip.
- Schedule pointer work once per animation frame and discard intermediate pointer events.
- Cache the last target element plus a small geometry/style snapshot; invalidate on target change or meaningful movement, not merely every event.
- Share active-mode arbitration with Page Inspector only if coexistence profiling confirms duplicate work.
- Keep frame relay and cross-origin behavior unchanged.
- Test fonts in same-origin/cross-origin iframes, transformed elements, nested scrolling, pseudo-heavy pages, SVG/media elements, and dynamic font changes.

The current targeted approach is a **No issue found** for whole-page scanning; the optimization is high-frequency event containment, not changing font detection semantics.

## 12. Context-menu and right-click audit

### 12.1 Current behavior

[`src/chrome/background/contextMenus.ts`](D:/Projects/browser-toolbox/src/chrome/background/contextMenus.ts) serializes rebuilds through `rebuildQueue`, calls `removeAll()`, then builds enabled menus from settings and feature-specific builders. [`src/chrome/background/index.ts`](D:/Projects/browser-toolbox/src/chrome/background/index.ts) uses one click router with stable ID predicates for tool-specific actions.

The system has 11 classes of rebuild trigger:

- Install/startup/permission changes.
- General context-menu settings.
- Image conversion, PiP, Chat Pulse, site quick actions.
- Bookmark events.
- Web Notes settings.
- Feature-specific storage changes.

### 12.2 Findings

- **M12 confirmed medium:** `removeAll()` plus full rebuild can be expensive under bursty settings changes, although promise serialization prevents concurrent API calls.
- **M12a improvement opportunity:** coalesce queued rebuild requests to one pending rebuild rather than executing one full rebuild for every trigger.
- **M12b improvement opportunity:** preserve menu tree where only visibility/title changes are needed; use `contextMenus.update()` from `onShown`.
- **C3 low/functional finding:** `registerScriptStudioContextMenus` appears to be an unused export and is not called by `index.ts`. This is a functionality integration check, not a performance deletion recommendation.
- **C4 medium:** site quick-action labels are refreshed on every tab activation even when context menus are not shown.

### 12.3 Safety requirements

- Stable IDs must remain unchanged.
- Every existing menu action must remain available.
- Restricted URLs must fail closed without user-visible errors.
- The service worker must be able to reconstruct menus after restart.
- Menu visibility must remain correct for current tab, frame, feature state, permission state, simulator overlay, and incognito rules.

## 13. Message-passing audit

### 13.1 Architecture

The main router is [`src/core/messaging/messageService.ts`](D:/Projects/browser-toolbox/src/core/messaging/messageService.ts), with contracts in [`src/core/messaging/types.ts`](D:/Projects/browser-toolbox/src/core/messaging/types.ts). Background modules register typed handlers, and `startMessageRouter()` is called from the background entry.

Direct listeners remain for API Client send/cancel, color-picker gesture paths, Script Studio GM bridge, React DevTools, simulator runtime, offscreen documents, and content-script documents. This separation is sometimes intentional because a user gesture or another world/document cannot safely use the central handler shape.

### 13.2 Findings

| ID | Path | Finding | Status |
|---|---|---|---|
| M4 | [`src/chrome/content/webNotesBoot.ts`](D:/Projects/browser-toolbox/src/chrome/content/webNotesBoot.ts) and [`src/chrome/content/index.ts`](D:/Projects/browser-toolbox/src/chrome/content/index.ts) | Both paths can answer `WEB_NOTES_PING`; the on-demand dispatcher does not apply the same ownership guard used for other Web Notes commands | Confirmed duplicate-response/race risk |
| M5 | [`src/chrome/content/index.ts`](D:/Projects/browser-toolbox/src/chrome/content/index.ts) L32-L57, L461-L470 and [`src/chrome/background/htmlBundleJob.ts`](D:/Projects/browser-toolbox/src/chrome/background/htmlBundleJob.ts) | ZIP is retained in memory and transferred in 4 MiB base64 chunks | Confirmed payload/serialization overhead |
| M6 | `HTML_BUNDLE_PROGRESS`, link-crawl progress, and frame sync paths | High-volume progress/state messages can be frequent or large | Runtime profiling required |
| M7 | `INTERCEPTOR_GET_LOG` without tab ID | Queries all tabs and returns all available logs | Confirmed scale-dependent fan-out |
| M8 | Font Inspector and Web Notes frame hover | Pointer-derived messages can relay at approximately frame/event cadence | Confirmed active-feature chatter; measure |
| M9 | Various `sendMessage` paths | Some offscreen/job sends rely on a receiver and lack uniform catch handling | Medium robustness/console-noise opportunity |

### 13.3 Plan

1. Make Web Notes message ownership explicit and test one response per request.
2. Add all progress and side-channel messages to a documented contract taxonomy, even if not every message belongs in the primary union.
3. Keep messages targeted to the originating tab/frame; avoid broadcasts except for true all-frame state.
4. Benchmark smaller HTML chunks versus a streaming/port protocol before changing transfer semantics.
5. Add payload size logging only in development/test builds; never log page contents or clipboard data.
6. Add sender/receiver timeouts for jobs that can outlive a panel.
7. Preserve direct listeners that are required for user gesture, page-world, offscreen, or devtools boundaries.

## 14. Storage and state-management audit

### 14.1 Storage inventory

| Store | Observed use | Key examples | Concern |
|---|---|---|---|
| `chrome.storage.local` | Settings, tool state, histories, libraries, totals | `settings`, `favorites`, `recentTools`, `adblock`, `protection`, `interceptorRules`, `scriptStudio` | Whole-object writes and broad listeners need measurement |
| `chrome.storage.session` | Jobs, live state, navigation handoff, tab-scoped state | `htmlBundle.job`, `interceptorNetLog`, `recorderSession`, panel route intents | High churn for netlog/progress; worker restart semantics |
| IndexedDB | Binary/history/workspace data | `one-panel-draw`, `toolbox-recordings`, `toolbox-screenshots`, `toolbox-clipboard-images`, `toolbox-bookmark-thumbs`, `pdf-toolkit-workspace` | Size/retention and transaction batching |
| Page `localStorage` | Theme/tool-specific page UI settings | theme boot, simulator, PDF/text preferences | Intentional local document storage |
| Page `sessionStorage` | Page session inspection and short-lived tool state | Storage Inspector reads, page job state | Must stay page-scoped |
| `chrome.storage.sync` | None found | — | No migration needed |

### 14.2 Findings

- `get`/`set` in [`src/core/storage/storageService.ts`](D:/Projects/browser-toolbox/src/core/storage/storageService.ts) is a thin local-storage wrapper with no general cache. This is simple and safe, but repeated settings reads occur in multiple feature listeners.
- [`src/shared/hooks/useSettings.ts`](D:/Projects/browser-toolbox/src/shared/hooks/useSettings.ts) has a shared storage listener, while favorites/recent hooks use caches with different synchronization behavior. State freshness is inconsistent.
- Interceptor netlog serializes session state at a fixed cadence while capture is active; this is valid for recovery but can amplify CPU and storage writes.
- HTML bundle job progress may persist frequently during a long-running job.
- Web Notes has one local key per page; retention/quota behavior must be explicit.
- Clipboard images are correctly separated into IndexedDB, but history and image cleanup should be measured.

### 14.3 Plan

- Add a narrowly scoped `src/core/storage/cachedStorage.ts` only if profiling confirms repeated reads; cache by area/key, invalidate on `storage.onChanged`, and treat cache contents as disposable on worker restart.
- Batch session progress writes by time/meaningful state change, not on every progress message.
- Add TTL/size bounds to transient maps/caches before changing persistent formats.
- Preserve all existing keys and add migration tests before any schema change.
- Do not move user data between storage areas without a backward-compatible read/write migration.

## 15. Memory, CPU, and lifecycle leak audit

### 15.1 Lifecycle matrix

| Lifecycle event | Current risks | Required validation |
|---|---|---|
| Panel open/close | Boot graph, settings reads, App roots are document-lifetime | Cold/warm open and close; no duplicate listeners on same document |
| Tool activate/deactivate | Overlay/observer/timer cleanup differs by tool | Repeated activation 20+ times |
| Page reload | Static Web Notes/shortcut/MSIM scripts reinitialize | Listener/DOM count after reload |
| Tab navigation | Background navigation listeners and per-tab maps | Feature off/on and SPA route changes |
| Tab switch | Site quick-action refresh, React DevTools activation | Tab-count scaling |
| Tab/window close | Pending maps and session cleanup | Heap/map entry counts after removal |
| Service-worker restart | In-memory handlers/caches/leases disappear | Force stop/restart and recover jobs |
| SPA route change | Web Notes polling/navigation fallback and overlays | History API/hash/navigation API cases |
| Tool disable | Dynamic scripts should unregister and page teardown | Existing page with feature toggled off |
| Repeated activation | Duplicate overlays/listeners and stale jobs | Test duplicate guards and disposers |

### 15.2 Confirmed cleanup concerns

- **M15:** interceptor/security pending maps need tab cleanup.
- **M16:** Script Studio `tabState` needs tab removal cleanup.
- **M17:** WhatsApp `deletedCache` needs bounded TTL/size.
- **M18:** Web Notes background `pending` timers should be cleared on tab removal even though the current leak is small.
- **M19:** Content `builtBundles` can remain if a transfer is abandoned; add timeout/tab/navigation cleanup.
- **M20:** Offscreen `pendingParts` and `blobUrls` can grow when release messages are missed; add expiry and cleanup on owner/job termination.

### 15.3 Positive findings

- Page Inspector removes listeners, host, and rAF during teardown.
- Font Inspector removes pointer listeners, bridge listener, tooltip, and state on disable.
- Most React `ResizeObserver`, debounce, focus, and clipboard hooks have cleanup.
- No application-owned worker leak was found.
- Several tab maps already clear on `tabs.onRemoved`.

## 16. Build, bundle, and dependency analysis

### 16.1 Build configuration

[`vite.config.ts`](D:/Projects/browser-toolbox/vite.config.ts) uses Vite 8, CRXJS, React, Tailwind, aliases, a service-worker preload shim, and optional dependency stubs. Manual chunks explicitly isolate Script Studio core and CodeMirror. The build has 12 HTML inputs and disables module preload.

[`scripts/check-startup-budget.mjs`](D:/Projects/browser-toolbox/scripts/check-startup-budget.mjs) enforces:

- 1,310,000 bytes maximum for side-panel home boot.
- 819,200 bytes maximum for service-worker static closure.
- No Postman-lite, cmdk, or GSAP in home boot.
- No tool/editor UI chunks or selected UI-library signatures in the service worker.

The current build passes these checks, so proposed changes must preserve the gates rather than simply raising them.

### 16.2 Largest shipped assets

- `public/adblock`: approximately 14.55 MB and 817 files.
- `public/frames`: approximately 5.18 MB and 238 files.
- `public/react-devtools`: approximately 2.05 MB.
- `public/simulator`: approximately 1.61 MB.
- `public/protection`: approximately 1.28 MB, including the approximately 1.23 MB threats file.
- `public/sites`: approximately 0.95 MB, including the WhatsApp vendor/runtime assets.
- Built largest JS chunks include PDF/editor/simulator/React DevTools/CodeMirror and feature tool chunks.

These are package-size findings. They are not automatically page-load or CPU findings because many are not requested until a feature is enabled or a tool is opened.

### 16.3 Dependency conclusions

- `motion` is used broadly and is statically imported by AppShell; it is part of the shell graph and should not be replaced without profiling.
- GSAP is isolated to demos and is explicitly protected from home boot.
- PDF libraries have distinct roles: `pdfjs-dist` rendering, `@cantoo/pdf-lib` editing, and `jspdf` screenshot export.
- QR/barcode libraries have distinct roles; `uqr` is vendor simulator-only in the source scan.
- Radix packages are used by panel primitives; some package entries are vendor-only.
- Postman-lite, CodeMirror, Excalidraw, PDF, and React DevTools are already route/tool isolated to varying degrees.
- No package should be removed based on name overlap alone. Verify direct and vendor usage, target entry graphs, and generated output first.

## 17. Performance measurement baseline and gaps

### 17.1 Baseline already available

| Metric | Current evidence | Confidence |
|---|---|---|
| Home boot bytes/chunks | 1,079,861 bytes / 203 chunks | High, built static measurement |
| Service-worker bytes/chunks | 800,434 bytes / 85 chunks | High, built static measurement |
| Global CSS | 419,341 bytes | High, built static measurement |
| Total JS/CSS | 25,595,595 / 1,626,520 bytes | High, built static measurement |
| Static manifest scripts | 4 entries | High, source and built manifest |
| Source listener counts | 234 registrations / 40 APIs | High, static scan |
| Tool count | 97 / 22 registries | High, registry trace |
| Page CPU while idle | Not measured | Gap |
| Page CPU while Web Notes enabled | Not measured | Gap |
| Page memory growth | Not measured | Gap |
| Time to first usable panel | Not measured | Gap |
| Tool activation latency | Not measured per tool | Gap |
| Service-worker wake frequency | Not measured | Gap |

### 17.2 Required runtime measurements

Record before/after values for:

1. Side-panel cold open: navigation start, first boot shell, first interactive home, first route-ready.
2. Direct deep-link open for a heavy tool and a local tool.
3. New page load with all optional features disabled.
4. New page load with Web Notes enabled, disabled, and excluded.
5. Page load with shortcut dispatcher enabled/disabled.
6. Simulator page load without and with an active simulator session.
7. Element Inspector and Font Inspector pointer movement over a large DOM.
8. SPA navigation and long-lived Web Notes page.
9. Service-worker event counts, wake duration, storage reads/writes, and alarm activity.
10. Heap snapshots after repeated activation/deactivation and tab close.
11. DOM node, listener, observer, and overlay-host counts after each lifecycle.
12. Bundle closures, CSS, compressed estimate, and startup budgets for Chromium and Firefox.

Use Chrome DevTools Performance, Memory, Coverage, Performance Monitor, service-worker inspection, extension diagnostics, Playwright smoke scripts, and existing build scripts. Add development-only instrumentation only if DevTools cannot establish the metric.

## 18. Exact file-level change matrix

The following matrix is a plan, not a source diff. Changes marked independent should still be validated before merging.

| Priority | Existing file(s) | Current problem/function | Proposed modification | New file | Tools affected | Benefit | Risk | Validation/dependency |
|---|---|---|---|---|---|---|---|---|
| High | [`src/chrome/content/webNotesBoot.ts`](D:/Projects/browser-toolbox/src/chrome/content/webNotesBoot.ts), [`src/chrome/content/webNotes/runtime.ts`](D:/Projects/browser-toolbox/src/chrome/content/webNotes/runtime.ts), [`manifest.config.ts`](D:/Projects/browser-toolbox/manifest.config.ts) | `bindTop`/`bindFrame` boot state and listeners on every matching frame | Minimal bootstrap; defer `loadState`, activation listeners, route polling, observers, and overlay creation until feature-active/explicit command | No required new file | Web Notes, all pages/frames | Largest page idle reduction | High; selection, SPA, frame, exclusion behavior | Baseline first; Web Notes E2E; depends on explicit message ownership |
| High | [`src/chrome/background/shortcuts.ts`](D:/Projects/browser-toolbox/src/chrome/background/shortcuts.ts), [`src/chrome/background/shortcutContentScripts.ts`](D:/Projects/browser-toolbox/src/chrome/background/shortcutContentScripts.ts), [`public/sites/scripts/shortcut-dispatcher.js`](D:/Projects/browser-toolbox/public/sites/scripts/shortcut-dispatcher.js) | Unconditional `syncShortcutContentScripts(true)` and all-frame capture keydown | Register only when a global page shortcut is configured/enabled; unregister when none; preserve Chrome commands and form pair behavior | No required new file | Global shortcuts, form memory | Removes passive keydown work | High; shortcut reliability/user gesture | Shortcut matrix across pages/frames/restart; depends on settings semantics |
| High | [`src/chrome/background/responsiveViewer/msimRuntime.ts`](D:/Projects/browser-toolbox/src/chrome/background/responsiveViewer/msimRuntime.ts) | Identity script registered all URLs/frames at startup | Register while simulator overlay/session requires it; unregister when last session closes; recover active sessions after worker restart | No required new file | Responsive Viewer, simulator frames | Removes broad MAIN-world page registration | High; simulator navigation/identity behavior | Simulator overlay tests; do not modify frozen vendor or `public/frames` |
| High | [`src/Boot.tsx`](D:/Projects/browser-toolbox/src/Boot.tsx), [`src/app/routePreload.ts`](D:/Projects/browser-toolbox/src/app/routePreload.ts), [`src/app/layouts/AppShell.tsx`](D:/Projects/browser-toolbox/src/app/layouts/AppShell.tsx) | Redundant App import, all-page idle preloads, unconditional search warm | Keep current-route preload; defer non-current pages and search until intent/idle budget; remove only proven duplicate App fetch | No required new file | Panel startup/all tools | Faster first interactive panel and less idle bandwidth | Medium; route latency after navigation | Built graph, first-open benchmark, deep links; independent in stages |
| Medium | [`src/modules/index.ts`](D:/Projects/browser-toolbox/src/modules/index.ts), [`src/core/registry/defineTool.ts`](D:/Projects/browser-toolbox/src/core/registry/defineTool.ts), [`src/features/search/allToolSearchEntries.ts`](D:/Projects/browser-toolbox/src/features/search/allToolSearchEntries.ts) | All metadata/search definitions are loaded together | Consider category metadata split or compact serializable catalog only after baseline; retain loaders and duplicate validation | Possibly `src/core/registry/catalog.ts` | Panel catalog/search | Smaller boot graph if proven | Medium/high; routing/search regressions | Registry/search tests and bundle graph; depends on startup baseline |
| Medium | [`src/features/search/searchIndex.ts`](D:/Projects/browser-toolbox/src/features/search/searchIndex.ts) | Full localized index is warmed during idle | Build on first palette open or incremental category batches; invalidate on language/registry changes | No required new file | Command Palette | Avoids idle CPU and retained strings | Low/medium; first palette latency | Search tests and interaction benchmark |
| Medium | [`src/styles/globals.css`](D:/Projects/browser-toolbox/src/styles/globals.css), root HTML entries, [`vite.config.ts`](D:/Projects/browser-toolbox/vite.config.ts) | Shared global CSS and Inter load in multiple document entries | Split only entry-specific CSS/font imports while preserving tokens and visual output | Possibly `src/styles/panel.css`, `src/styles/entry-base.css` | Panel, blocked, recorder, draw, Web Notes | Lower unrelated entry CSS parse/transfer | Medium; visual regressions | Pixel/visual smoke and CSS sizes |
| High | [`src/chrome/background/web/redirectTracer.ts`](D:/Projects/browser-toolbox/src/chrome/background/web/redirectTracer.ts) | All navigation hops persisted even when tool inactive | Add durable enabled/active-session gate; keep bounded trace and tab cleanup | No required new file | Redirect Tracer, navigation | Reduces all-page session work | Medium; trace availability expectations | Tool open/close/navigation tests; ensure feature state survives SW restart |
| High | [`src/chrome/background/protection/smartRedirect.ts`](D:/Projects/browser-toolbox/src/chrome/background/protection/smartRedirect.ts) | State read on every top-level commit | Use invalidated worker-local state snapshot with storage fallback; retain synchronous listener registration | No required new file | Web Protection | Reduces per-navigation storage I/O | High; security behavior must not stale | Protection on/off/trusted/worker restart tests |
| Medium | [`src/chrome/background/formMemory/index.ts`](D:/Projects/browser-toolbox/src/chrome/background/formMemory/index.ts) | Page-ready scheduling on every page/frame completion | Cheap cached state/URL gate before scheduling; retain user setting/permission behavior | No required new file | Form Autofill/Form Memory | Less disabled-state navigation work | Medium | Form memory tests, frame/permission matrix |
| High | [`src/chrome/background/webNotes/index.ts`](D:/Projects/browser-toolbox/src/chrome/background/webNotes/index.ts) | `bootTab` reads tab/settings after every completed navigation | Gate from cached session/settings state and clear pending timers on tab removal; coordinate with minimal bootstrap | No required new file | Web Notes | Less navigation work and stale timers | High | Web Notes E2E, SPA/frame/exclusion tests |
| Medium | [`src/chrome/background/adblock/index.ts`](D:/Projects/browser-toolbox/src/chrome/background/adblock/index.ts) | Tab metadata tracking and duplicate startup sync | Gate tracking/reconciliation when inactive; consolidate startup sync after proving no lifecycle dependency | No required new file | Ad Blocker | Less disabled-state work | Medium | Adblock state, stats, startup/restart tests |
| Medium | [`src/chrome/background/script-studio/index.ts`](D:/Projects/browser-toolbox/src/chrome/background/script-studio/index.ts), [`src/chrome/background/script-studio/bridge.ts`](D:/Projects/browser-toolbox/src/chrome/background/script-studio/bridge.ts) | Badge update on navigation; tab state cleanup gap | Update badge only when state/index requires it; clear `tabState` on removal/replacement | No required new file | Script Studio | Less tab-update work and bounded state | Low/medium | UserScript install/run/navigation tests |
| Medium | [`src/chrome/background/siteQuickActions.ts`](D:/Projects/browser-toolbox/src/chrome/background/siteQuickActions.ts), [`src/chrome/background/contextMenuShown.ts`](D:/Projects/browser-toolbox/src/chrome/background/contextMenuShown.ts) | Refresh on every tab activation | Move current-tab label refresh to `onShown` where supported; retain fallback only when menu visibility cannot be updated | No required new file | Site quick actions/context menus | Less tab-switch work | Medium; browser compatibility | Chrome/Firefox menu tests |
| Medium | [`src/chrome/background/contextMenus.ts`](D:/Projects/browser-toolbox/src/chrome/background/contextMenus.ts) | Serialized full remove-all rebuild for every trigger | Coalesce pending rebuild requests and use targeted `update()` for labels/visibility | No required new file | All context menus | Less rebuild churn | Medium; stable IDs/menu availability | Existing context-menu queue tests plus burst trigger test |
| Medium | [`src/chrome/content/index.ts`](D:/Projects/browser-toolbox/src/chrome/content/index.ts), [`src/chrome/contentScriptClient.ts`](D:/Projects/browser-toolbox/src/chrome/contentScriptClient.ts) | Broad 285.8 KiB injected closure | Split capability handlers and dynamic-import per message family with promise dedupe | `src/chrome/content/handlers/*` | Page-info, SEO, links, scraper, HTML bundle, inspectors | Lower parse/compile/start activation | High; async response races | Injection latency, first-message response, restricted pages |
| Medium | [`src/chrome/content/pageInspector/inspector.ts`](D:/Projects/browser-toolbox/src/chrome/content/pageInspector/inspector.ts) | Continuous rAF and repeated geometry/style reads | Invalidation-based rAF, read/write batching, guide reuse, panel update separation | No required new file | Layout Wireframe | Lower active CPU/layout work | Medium; visual/interaction fidelity | Inspector interaction and Performance traces |
| Medium | [`src/chrome/content/designModes.ts`](D:/Projects/browser-toolbox/src/chrome/content/designModes.ts), [`src/chrome/content/elementPicker.ts`](D:/Projects/browser-toolbox/src/chrome/content/elementPicker.ts) | Pointer handlers overlap; picker mousemove is not rAF scheduled | Frame-coalesce pointer handling and arbitrate active picker/inspector modes | `src/chrome/content/overlay/overlayCoordinator.ts` if needed | Font/Element/Selector tools | Lower active pointer work and conflicts | Medium/high | Combination matrix and normal page interaction |
| Medium | [`src/core/messaging/types.ts`](D:/Projects/browser-toolbox/src/core/messaging/types.ts), [`src/core/messaging/messageService.ts`](D:/Projects/browser-toolbox/src/core/messaging/messageService.ts), [`src/chrome/content/webNotesBoot.ts`](D:/Projects/browser-toolbox/src/chrome/content/webNotesBoot.ts) | Side-channel contracts and duplicate Web Notes Ping owner | Document/add contracts, make one Web Notes responder authoritative, add consistent error/timeout handling | No required new file | All messaging | Fewer races/noise and clearer maintenance | Medium | Message contract tests and sender/receiver tests |
| Medium | [`src/chrome/content/index.ts`](D:/Projects/browser-toolbox/src/chrome/content/index.ts), [`src/chrome/background/htmlBundleJob.ts`](D:/Projects/browser-toolbox/src/chrome/background/htmlBundleJob.ts) | 4 MiB base64 chunks and retained ZIP | Benchmark smaller chunks or a port/stream transfer; expire abandoned bundles; retain download semantics | Possibly `src/core/messaging/stream.ts` | HTML Bundle | Less peak serialization/retained memory | High; Chrome message limits/download correctness | Large ZIP, cancellation, tab close, worker restart |
| Medium | [`src/chrome/background/interceptor/networkLog.ts`](D:/Projects/browser-toolbox/src/chrome/background/interceptor/networkLog.ts), [`src/chrome/background/security-center/networkObserver.ts`](D:/Projects/browser-toolbox/src/chrome/background/security-center/networkObserver.ts) | Pending maps not fully removed on tab close; periodic full session serialization | Scrub by tab/job and batch meaningful changes; preserve bounded buffers | No required new file | Interceptor/Security Center | Lower memory/I/O while capture active | Medium/high; log recovery | Capture, disconnect, tab close, worker restart |
| Medium | [`src/chrome/background/sites/whatsapp.ts`](D:/Projects/browser-toolbox/src/chrome/background/sites/whatsapp.ts) | Deleted-message cache has no explicit cap | Add age and maximum-entry eviction | No required new file | WhatsApp | Bounded memory | Low; restoration window changes must be documented | Cache behavior tests |
| Medium | [`src/chrome/background/offscreen/index.ts`](D:/Projects/browser-toolbox/src/chrome/offscreen/index.ts), [`src/chrome/background/offscreen.ts`](D:/Projects/browser-toolbox/src/chrome/background/offscreen.ts) | Pending parts/blob URLs and in-memory lease state can outlive expected job state | Add release/expiry cleanup and worker-restart context reconciliation | No required new file | HTML/image/recorder/camera/netmon/simulator | Bounded offscreen memory | High; active jobs/offscreen lifecycles | Offscreen acquire/release/restart tests |
| Low | [`scripts/measure-build.mjs`](D:/Projects/browser-toolbox/scripts/measure-build.mjs) | `_metadata` exclusion is incorrect | Fix measurement predicate and add a regression assertion | No required new file | Build metrics only | Trustworthy size reports | Low | Run against Chromium/Firefox outputs |
| Low | [`vite.config.ts`](D:/Projects/browser-toolbox/vite.config.ts), `package.json` | Manual chunks and dependency graph need evidence-based refinement | Adjust only after chunk graph and route profiling; do not remove dependencies by name | No required new file initially | Build/tool entries | Potential package and route savings | Medium | Build, typecheck, startup gates, tool-open tests |

## 19. Proposed new-file structure

New files are conditional. Existing boundaries should be preferred when a change can be implemented safely without increasing architectural surface.

```text
src/
  chrome/
    content/
      handlers/
        pageInfo.ts
        pageLinks.ts
        inspectors.ts
        analysis.ts
        jobs.ts
      overlay/
        overlayCoordinator.ts
  core/
    storage/
      cachedStorage.ts
tests/
  performance/
    startup-budget.test.ts
    content-script-lifecycle.test.ts
    overlay-lifecycle.test.ts
    background-gates.test.ts
    message-payload.test.ts
scripts/
  performance/
    collect-extension-metrics.mjs
    report-chunk-deltas.mjs
```

Responsibilities:

- `src/chrome/content/handlers/*`: message-family implementations loaded on demand; no ownership of the central listener contract.
- `src/chrome/content/overlay/overlayCoordinator.ts`: ownership tokens, active-mode arbitration, duplicate prevention, z-index allocation, and disposer execution; no shared renderer.
- `src/core/storage/cachedStorage.ts`: key/area-scoped read-through caching with storage-change invalidation; no assumption of service-worker permanence.
- `tests/performance/*`: deterministic tests for measured regressions and cleanup behavior using the existing Vitest setup.
- `scripts/performance/*`: repeatable build/measurement aggregation built on existing Node/Playwright tooling; no new dependency unless a gap is demonstrated.

Do not create files under or modify `vendor/mobile-simulator/**`, `public/frames/**`, or the separate `D:/Projects/mobile-simulator` repository.

## 20. Implementation roadmap

### Phase A — Safe lifecycle and duplicate-work corrections

**Files:** `src/chrome/content/webNotesBoot.ts`, `src/chrome/content/index.ts`, `src/chrome/background/adblock/index.ts`, `src/chrome/background/script-studio/bridge.ts`, `src/chrome/background/sites/whatsapp.ts`, `src/chrome/background/interceptor/networkLog.ts`, `src/chrome/background/security-center/networkObserver.ts`, `src/chrome/background/contextMenus.ts`.

**Sequence:**

1. Add tests for duplicate Web Notes response ownership and tab/job cleanup.
2. Add bounded eviction and tab-removal cleanup.
3. Coalesce context-menu rebuild requests.
4. Remove duplicate startup synchronization only after tracing each call site.
5. Add cheap feature-state gates before asynchronous navigation work.

**Prerequisites:** Existing unit tests and a baseline count of listeners/maps/storage writes.  
**Risk:** Low to medium.  
**Expected benefit:** Less background wake work, bounded memory, fewer duplicate operations.  
**Validation:** Vitest, lint, typecheck, context-menu tests, worker restart simulation.  
**Rollback:** Revert each isolated module change; persistent formats are unchanged.

### Phase B — Startup and panel loading

**Files:** `src/Boot.tsx`, `src/app/routePreload.ts`, `src/app/layouts/AppShell.tsx`, `src/features/search/searchIndex.ts`, `src/i18n/index.ts`, `src/modules/index.ts`, `vite.config.ts`.

**Sequence:**

1. Measure first shell paint and first usable home.
2. Remove redundant App prefetch path if equivalent.
3. Defer all-page preloads and search warming.
4. Re-measure direct deep links and first palette open.
5. Consider metadata/i18n splitting only if the budget and runtime data justify it.

**Prerequisites:** Phase A tests and built baseline.  
**Risk:** Low to medium for prefetch changes; medium/high for registry/i18n splitting.  
**Expected benefit:** Faster first interaction and less idle bandwidth/CPU.  
**Validation:** `node scripts/measure-build.mjs`, `node scripts/check-startup-budget.mjs`, panel browser smoke, route latency.  
**Rollback:** Restore previous preload/import path; no storage migration.

### Phase C — Background/content activation gating

**Files:** `manifest.config.ts`, `src/chrome/content/webNotesBoot.ts`, `src/chrome/content/webNotes/runtime.ts`, `src/chrome/background/webNotes/index.ts`, `src/chrome/background/shortcuts.ts`, `src/chrome/background/shortcutContentScripts.ts`, `public/sites/scripts/shortcut-dispatcher.js`, `src/chrome/background/responsiveViewer/msimRuntime.ts`.

**Sequence:**

1. Implement and benchmark minimal Web Notes bootstrap.
2. Gate shortcut content scripts based on actual configured page shortcuts.
3. Scope simulator identity registration to active simulator sessions.
4. Test feature enable/disable on existing tabs and fresh navigations.
5. Test all frames, cross-origin frames, SPA routes, incognito, permissions, and worker restart.

**Prerequisites:** Web Notes and shortcut regression matrix.  
**Risk:** High.  
**Expected benefit:** Largest reduction in passive webpage work.  
**Validation:** Chrome Performance traces, listener/DOM counts, Web Notes E2E, shortcut key matrix, simulator smoke.  
**Rollback:** Feature flags or revert registration strategy independently; retain the original static path until replacement passes.

### Phase D — Overlay and inspector optimization

**Files:** `src/chrome/content/pageInspector/inspector.ts`, `src/chrome/content/designModes.ts`, `src/chrome/content/elementPicker.ts`, selector/scraper/link highlight files, optional `src/chrome/content/overlay/overlayCoordinator.ts`.

**Sequence:**

1. Capture active pointer/CPU/layout baseline.
2. Replace continuous Page Inspector rAF with invalidation scheduling.
3. Coalesce Font Inspector and picker pointer events.
4. Add coordinator only if conflict traces show simultaneous active modes.
5. Validate overlay combinations and native page interaction.

**Prerequisites:** Phase C page-script behavior stable.  
**Risk:** Medium/high.  
**Expected benefit:** Lower active CPU and fewer overlay conflicts.  
**Validation:** Performance traces, visual screenshots, inspector/Font tests, selection/click/scroll/keyboard checks.  
**Rollback:** Keep old rendering path behind a development flag during rollout; revert scheduler independently.

### Phase E — Messaging, storage, and job transfer

**Files:** `src/core/messaging/types.ts`, `src/core/messaging/messageService.ts`, `src/chrome/content/index.ts`, `src/chrome/background/htmlBundleJob.ts`, `src/chrome/background/offscreen.ts`, `src/chrome/offscreen/index.ts`, interceptor/security network files, optional cached storage.

**Sequence:**

1. Add payload-size and lifecycle metrics in development/test builds.
2. Fix pending-map and abandoned-bundle cleanup.
3. Benchmark smaller chunks versus ports/streaming.
4. Batch session writes by meaningful change.
5. Add storage cache only for measured repeated reads.

**Prerequisites:** Large-job and worker-restart fixtures.  
**Risk:** Medium/high.  
**Expected benefit:** Lower peak memory and serialization/storage churn.  
**Validation:** Large ZIP, cancellation, tab close, offscreen release, interceptor disconnect, storage quota, export/import, worker restart.  
**Rollback:** Retain the original message transfer behind a compatibility path until all job tests pass.

### Phase F — Bundle/dependency refinement

**Files:** `vite.config.ts`, root HTML entries, `src/styles/globals.css`, `scripts/measure-build.mjs`, `package.json` only if proven.

**Sequence:**

1. Fix metric exclusion.
2. Compare per-entry CSS and largest chunk graphs.
3. Split CSS/fonts or manual chunks only where route traces show unused work.
4. Verify every dependency across `src`, vendor, generated assets, and target builds before package changes.

**Prerequisites:** Stable runtime behavior and valid measurements.  
**Risk:** Medium.  
**Expected benefit:** Smaller entry parses and package/download size; runtime benefit varies.  
**Validation:** Chromium/Firefox builds, startup gates, visual smoke, all heavy tools.  
**Rollback:** Revert chunk/CSS changes separately; never delete package data without a usage proof.

### Phase G — Final validation

**Files:** Existing tests plus conditional `tests/performance/*` and `scripts/performance/*`.

**Sequence:**

1. Run unit/component tests.
2. Run typecheck, lint, frozen mobile-simulator assertion, and all build targets.
3. Run browser smoke and Web Notes E2E.
4. Collect Chrome Performance/Memory/Coverage and service-worker traces.
5. Compare all baseline metrics and document regressions.

**Risk:** Low as validation-only.  
**Rollback:** Do not promote a phase whose regression gates fail.

## 21. Risk and regression analysis

### Highest-risk changes

- Deferring Web Notes activation can affect context menus, selection toolbar, frame selection, comments restoration, SPA navigation, exclusions, and incognito rules.
- Gating shortcut registration can miss user-configured page shortcuts or form-memory duplicate suppression.
- Scoping simulator identity registration can break device-frame navigation or identity bridging after service-worker restart.
- Splitting content handlers can create async message response races or duplicate module initialization.
- Changing HTML bundle transport can hit Chrome message limits, cancellation races, or download corruption.
- Caching protection state can become stale and weaken security if invalidation is incomplete.
- Overlay arbitration can change which tool receives clicks and pointer events.

### Low-risk changes

- Add tab/job cleanup to existing maps.
- Add explicit bounds/TTL to transient caches.
- Coalesce context-menu rebuild requests.
- Remove duplicate Web Notes response ownership.
- Defer non-current panel prefetches without changing route definitions.
- Fix build metric path exclusion.
- Add tests and development-only instrumentation.

### Invariants

- No existing tool is removed.
- No permission is removed or broadened without separate justification.
- No visual redesign is introduced.
- No storage key is renamed or deleted without migration.
- No independent tool is merged into a coupled renderer.
- MV3 listener registration remains synchronous and restart-safe.
- Normal page selection, scrolling, clicking, keyboard input, and navigation remain unaffected when tools are inactive.
- Frozen mobile-simulator core remains unchanged.

## 22. Testing strategy

### Static/build tests

- `npm test`
- `npm run lint`
- `npm run typecheck`
- `npm run msim:frozen` through the existing typecheck/build path
- `npm run build:chromium`
- `npm run build:firefox`
- `npm run measure-build`
- `node scripts/check-startup-budget.mjs`

### Existing focused tests to preserve

- Registry and tool catalog tests.
- Context-menu queue, clipboard context menu, shortcut tests.
- Web Notes DOM, anchors, comments, frames, injection, storage, URL, export, and E2E tests.
- Draw overlay toolbar and page-draw injection tests.
- App Chrome, home sections, editor UI, tool demos, React DevTools content-script tests.

### New focused tests

- Web Notes bootstrap does not attach active listeners when disabled.
- Web Notes has exactly one responder for ping/boot/command messages.
- Shortcut scripts register/unregister according to settings and survive restart.
- Simulator identity script registration follows overlay sessions and recovers after worker restart.
- Redirect/protection/form/adblock navigation handlers return before expensive storage work when disabled.
- Page Inspector schedules only invalidated frames and tears down all listeners/rAF.
- Font Inspector and QA picker do not both own pointer selection without an explicit policy.
- Context-menu rebuilds coalesce under bursty changes and preserve stable IDs.
- HTML bundles clean retained bytes on cancel, tab close, timeout, and successful transfer.
- Interceptor/security/Script Studio/WhatsApp tab-scoped state is removed on tab close.

### Manual/browser matrix

- Chromium and Firefox.
- New tab, existing tab, reload, navigation, SPA route, iframe, cross-origin iframe, restricted URL, file URL where supported, and incognito.
- Feature disabled, enabled, toggled while page is open, and repeatedly activated/deactivated.
- Multiple tabs and windows.
- Web Notes + Page Inspector, Font Inspector + QA picker, Web Notes + Page Draw, color picker + screenshot, recorder + Page Draw, protection modal + other overlay.
- Native text selection, context menu, click, keyboard shortcut, scroll, resize, input, contenteditable, and drag interactions.

## 23. Rollback strategy

- Keep each phase in small independently revertible commits when implementation begins.
- Do not combine Web Notes gating, shortcut gating, and simulator identity gating into one change.
- Preserve previous transport/registration paths behind a temporary compatibility switch during high-risk rollout.
- If a browser regression appears, restore the previous content-script registration or overlay scheduler without reverting unrelated storage cleanup.
- If metrics improve but functionality changes, prioritize feature preservation and revert the optimization.
- Never use destructive repository commands to roll back unrelated user work.
- Before storage changes, snapshot and test existing keys; migration must be additive and backward-compatible.
- For service-worker changes, verify restart behavior after rollback because stale registered scripts or DNR rules may survive code changes.

## 24. Final prioritization

### Priority 0: measure and protect

- Establish first-paint, first-interactive, activation, page CPU, memory, listener, DOM, storage, and worker baselines.
- Fix the build metrics exclusion so size comparisons are trustworthy.
- Add regression coverage for lifecycle and duplicate-response behavior.

### Priority 1: reduce passive page work

- Gate Web Notes boot and navigation behavior.
- Gate shortcut dispatcher registration.
- Scope simulator identity registration to active sessions.

### Priority 2: reduce startup and background repeated work

- Remove redundant App loading and unnecessary idle preloads.
- Defer search index warming.
- Gate redirect, protection, form-memory, Web Notes, adblock, Script Studio, and site-menu navigation work.
- Coalesce context-menu rebuilds.

### Priority 3: reduce active high-frequency work

- Replace Page Inspector’s continuous rAF with invalidation scheduling.
- Coalesce Font Inspector and picker pointer work.
- Add narrow overlay ownership arbitration if profiling confirms conflicts.

### Priority 4: reduce payload/storage amplification

- Repair pending-map, cache, offscreen, and abandoned-bundle cleanup.
- Benchmark HTML bundle transport.
- Batch session writes only where semantics permit.
- Add targeted storage caching only for measured repeated reads.

### Priority 5: optimize build/package output

- Split CSS/fonts and manual chunks only based on measured entry graphs.
- Preserve route laziness and startup budget.
- Do not remove dependencies without direct/vendor/generated usage proof.

## 25. Closing audit summary

- **Source files enumerated:** 2,142 under `src`.
- **Tracked tests:** 289.
- **Tracked build/scripts files:** 57.
- **Registered tools:** 97 across 22 registries; 94 active, 2 beta, 1 disabled.
- **Static content-script entries:** 4.
- **Background files:** 151.
- **Content files:** 95.
- **Chrome event registrations:** 234 across 137 tracked files and 40 APIs.
- **Routed message handlers:** 160 across 34 background files; no duplicate routed types found.
- **IndexedDB databases:** 6.
- **Confirmed Critical findings:** 0.
- **Confirmed High findings:** 8 issue families, centered on passive page work, startup graph, and navigation work.
- **Confirmed Medium findings:** 15 issue families, centered on repeated work, overlay coexistence, payload size, storage churn, and cleanup.
- **Confirmed Low findings:** 7 issue families, centered on minor scans, dead/unwired code, and measurement/package opportunities.
- **Most important bottlenecks:** Web Notes page bootstrap, shortcut keydown capture, simulator identity registration, startup metadata/search/preload graph, all-navigation background work, active inspector rAF/style reads, and HTML bundle/message/state retention.
- **Highest-priority existing files:** `manifest.config.ts`, `src/chrome/content/webNotesBoot.ts`, `src/chrome/content/webNotes/runtime.ts`, `src/chrome/background/webNotes/index.ts`, `src/chrome/background/shortcuts.ts`, `src/chrome/background/shortcutContentScripts.ts`, `src/chrome/background/responsiveViewer/msimRuntime.ts`, `src/Boot.tsx`, `src/app/layouts/AppShell.tsx`, `src/app/routePreload.ts`, `src/chrome/content/pageInspector/inspector.ts`, and `src/core/messaging/types.ts`.
- **Low-risk work:** cleanup bounds, duplicate response ownership, rebuild coalescing, build metric correction, measured prefetch reduction, and regression tests.
- **Additional testing required:** Web Notes/shortcut/simulator gating, security navigation caching, content-handler splitting, overlay arbitration, Page Inspector scheduling, HTML-bundle transport, offscreen lifecycle, and storage batching.
- **Recommended implementation order:** baseline → safe cleanup/gates → startup → passive page activation → overlays/inspectors → messaging/storage → build/dependency refinement → full regression and runtime validation.

This document is an implementation plan only. It does not authorize changing the source code, permissions, storage schema, visual design, generated mobile-simulator core, or unrelated dead code.
