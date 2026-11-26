# Backend platform and backend-dependent features

This document is the Phase 0 design for the pluggable backend (`server/`), the generic extension
integration (`src/core/backend`, `src/core/features`, `src/features/backend`,
`src/features/feature-host`) and the first backend-dependent tools (Job Assistant, AI Assistant,
admin console). It starts from what the extension already does, so every new piece plugs into an
existing seam instead of creating a parallel one.

Related: [PLUGIN_GUIDE.md](PLUGIN_GUIDE.md) (adding or removing a feature),
[CONFIG.md](CONFIG.md) (configuration sources and keys),
[TWELVE_FACTOR.md](TWELVE_FACTOR.md) (deployment rules) and
[JOB_DISCOVERY_AND_RESUME_ENGINE.md](JOB_DISCOVERY_AND_RESUME_ENGINE.md) (AI job discovery, resume matching, ATS analysis & grounded tailoring engine).

## 1. What already exists (and what we build on)

| Area | Where | What matters for this work |
| --- | --- | --- |
| Tool registry | `src/core/registry/{types,defineTool,toolRegistry}.ts` | `ToolDefinition` is data plus a lazy `loader`. Every surface reads the registry: home sections (`userCategories.ts`, `homeConfig.ts`), All tools (`useToolCatalog.ts`), favorites/recents, search index (`features/search/searchIndex.ts`), command palette, router (`AppShell.renderRoute`). Duplicate ids throw. |
| Sections | `src/core/registry/sections.ts` | The UI groups tools into 5 sections with explicit `toolIds`. Categories are internal labels mapped to sections by `CATEGORY_TO_SECTION`. Unknown ids are filtered out by `toolRegistry.get`. |
| Routing | `src/app/router.tsx`, `src/app/layouts/AppShell.tsx` | Hash router. A route with no registered tool falls back to `HomePage` — this is the neutral "not found" view a gated deep link must use. |
| Messaging | `src/core/messaging/{types,messageService}.ts` | Discriminated `ExtensionMessage` union + `MESSAGE_TYPES` allowlist; `registerMessageHandler` in the service worker, `sendMessage` from UIs (`{ ok, data } | { ok: false, error }`). |
| Storage | `src/core/storage/storageService.ts`, `src/core/constants` | Thin typed wrapper over `chrome.storage.local`; feature state uses its own keys (`tbx.formMemory`, ...). |
| Settings | `src/features/settings/settingsService.ts`, `src/app/pages/SettingsPage.tsx` | One `settings` object with grouped sections (`SettingsGroup` / `SettingsRow`). New groups are added as sections. |
| Context menus | `src/chrome/background/contextMenus.ts` | One serialized `rebuildContextMenusOnce()` that calls per-feature `build*Menus(create)` builders gated by `resolveContextMenuVisibility(settings)`; clicks are dispatched in `background/index.ts` by `is*MenuItem` predicates. |
| In-page overlays | `src/chrome/background/timer/overlay.ts`, `clipboardPanel/` | Self-contained functions injected with `chrome.scripting.executeScript`, shadow DOM host, theme passed as plain values, text-only rendering. The responsive-viewer overlay is simulator-specific and not a generic host. |
| Form Autofill | `src/core/form-memory/*`, `src/features/form-memory/useFormMemory.ts`, `src/tools/productivity/form-autofill/*` | Toolbox memory (`tbx.formMemory`: `pages`, `global`, `review`, `settings`) plus the SDK store (`browser_toolbox_autofill`). `global` fields fill matching fields on any site, keyed by `globalKeyFor(field)`. `normalizeField` drops unknown properties. |
| Toasts | `src/shared/components/toast/*` | `useToast().show(message, { variant, undo })` — already supports undo. |
| UI kit | `src/shared/components/ui/*` | shadcn new-york on Radix incl. `chart.tsx`, `sheet`, `dialog`, `tabs`, `segmented`, `switch`, `scroll-area`, `tooltip`, `popover`, `dropdown-menu`, `select`. `cmdk` is installed. |
| i18n | `src/i18n/*` | Boot catalog `en.ts`; tool strings register on chunk load with `registerToolLocale(...)`. |
| Budgets | `scripts/check-startup-budget.mjs` | Home boot JS max 1,310,000 bytes (measured 1,082,542) and service worker max 778,240 bytes (measured 776,707, so about 1.5 KB of headroom). Service workers cannot `import()`. `zod` is a dependency but not imported anywhere yet. |
| `src/features/api-client` | — | This is the Postman Lite host for the API Request Builder, not a generic backend client. The backend transport is new code in `src/core/backend`. |

## 2. Gating backend-dependent tools

### 2.1 `ToolDefinition.requires`

```ts
requires?: {
  backend?: boolean
  auth?: 'optional' | 'authenticated' | 'verified_account'
  featureFlag?: string // module key in the capability manifest, e.g. 'job_assistant'
  minServerVersion?: string
  capability?: string // 'job_assistant.applications' => module.capabilities includes 'applications'
}
```

Tools without `requires` are untouched: the resolver short-circuits to `available` before looking
at any backend state.

### 2.2 One resolver, consumed everywhere

`src/core/registry/availability.ts` (framework-free) exports
`resolveToolAvailability(requires, context, now)` and `isFeatureEnabled(context, now, key)`, both
pure. Feature flags and capabilities are dotted (`job_assistant.ats_keywords`): the first segment
names the module. The result is one of:

| Result | Meaning | Surfaces |
| --- | --- | --- |
| `available` | Backend healthy, fresh manifest, module (and feature) enabled, auth satisfied | Rendered |
| `locked` | Everything above except auth (`auth_required` / `verification_required`) | Rendered with contextual sign-in (`AuthGate`) |
| `hidden` | Any other reason: `no_backend`, `manifest_missing`, `manifest_expired`, `server_too_old`, `user_disabled`, `module_disabled`, `feature_disabled`, `capability_missing` | Not rendered anywhere |

The context is a single immutable snapshot published by the backend feature:
`{ connection, manifest, session, disabledModules }`. It is fail closed: anything but a connected
state, an absent or expired manifest, an unknown module, an unparseable server version or a
prototype key (`constructor`) yields `hidden`. A manifest that fails schema validation never
reaches the context, so it reads as missing. A stored manifest is kept only for diagnostics; it
never makes a tool visible.

`toolRegistry.get/getAll/getByCategory/search` filter through the resolver, so the home grid,
sections, All tools, favorites, recents, search index, command palette and direct routes all see
the same answer without any per-component conditions. `toolRegistry.getRegistered(id)` exposes
raw definitions for code that must not lose data while a tool is temporarily hidden (favorites
pruning). The registry exposes `subscribe()`/`getRevision()`; in Phase 2 `useToolRegistryVersion()`
(`useSyncExternalStore`) re-renders the shell and lists when availability changes. The search
index already rebuilds when the revision changes. A gated deep link resolves to the existing
`HomePage` fallback and renders none of the tool's cached data.

Placement: tool contributions declare their home section (`homeSection`), so the Job Assistant
contribution can be deleted without editing `sections.ts`.

### 2.3 Build-time removal

Backend features are discovered, not listed: `src/modules/contributions.ts` is the only place
that globs `src/features/*/contribution.ts` and `src/tools/*/*/contribution.ts`, and
`registerModules()` registers their tools. Each contribution calls `defineFeature()`, which
rejects tools without backend requirements. A contribution returns no tools when its build flag
is off, for example `import.meta.env.VITE_FEATURE_JOB_ASSISTANT === 'false'`. Vite replaces the
constant, so the dead branch and its `import()` chunk are dropped. Deleting the folder removes the
feature; no core file names it.

## 3. Backend connection

### 3.1 State machine (`src/core/backend/connection.ts`, pure reducer)

```mermaid
stateDiagram-v2
  [*] --> unconfigured
  unconfigured --> connecting: CONFIGURE(url)
  connecting --> connected_unauthenticated: CHECK_OK (no valid session)
  connecting --> authenticated: CHECK_OK + SESSION_VALID
  connecting --> degraded: CHECK_FAILED
  connected_unauthenticated --> authenticated: SESSION_VALID
  authenticated --> connected_unauthenticated: SESSION_ENDED
  connected_unauthenticated --> degraded: CHECK_FAILED / MANIFEST_EXPIRED
  authenticated --> degraded: CHECK_FAILED / MANIFEST_EXPIRED
  degraded --> connecting: RETRY
  connecting --> unconfigured: CLEAR
  degraded --> unconfigured: CLEAR
  connected_unauthenticated --> unconfigured: CLEAR
  authenticated --> unconfigured: CLEAR
```

- `CHECK_OK` requires both `GET /api/v1/meta/health` and a schema-valid, unexpired
  `GET /api/v1/meta/capabilities`. Session state is tracked separately from transport and is
  revalidated with the server (refresh) after every reconnect; a guest is never promoted to
  `authenticated` from cache.
- `degraded` hides every backend-dependent surface immediately. `wasConnected` decides whether the
  connection pill stays visible (amber "Reconnecting") or hides (first attempt failed).
- Checks run on startup, settings change, every 60 s while a UI is open, on SSE
  `capabilities.changed` / `flags.changed`, and from `chrome.alarms` in the service worker no more
  than every 5 minutes. Manifests are swapped atomically and compared by `config_version`.

### 3.2 Transport and tokens (service worker owned)

`chrome.storage.session` is opened to content scripts by
`chrome/background/sessionAccess.ts`, so it is not a safe place for an access token. Instead:

- The access token lives only in service-worker memory. The refresh token is stored in
  `chrome.storage.local` encrypted with AES-GCM under a non-extractable per-install key kept in the
  extension origin's IndexedDB.
- UIs never hold tokens. They call the backend through `BACKEND_REQUEST` messages (the typed
  `openapi-fetch` client is given a `fetch` that proxies through the worker), and streams
  (chat, ATS keywords, page-analysis status) use a `chrome.runtime.Port` that the worker feeds from
  its own `fetch` + `ReadableStream` reader. Closing the port aborts the request.
- The worker refreshes on 401 once, rotates the refresh token, and broadcasts session changes.
- Only the configured backend origin is reachable; it is requested at runtime as an optional host
  permission when the user connects.

### 3.3 Offline behaviour

Job Assistant, AI chat and admin console are backend-required: they unmount when the backend is
unavailable and do not render from local cache. `features/backend-sync` provides the generic
IndexedDB outbox (idempotency keys, replay on reconnect, "N changes pending sync") for tools that
explicitly declare offline-capable commands.

## 4. Frontend composition (`FeatureHost`)

A frontend feature contribution is local, typed data:

```ts
interface FeatureContribution {
  id: string // 'job_assistant'
  version: string
  module: string // manifest key
  requires: ToolRequirements
  features: Record<string, { capability: string; surfaces: SurfaceId[] }>
  tools?: ToolDefinition[]
  commands?: CommandContribution[]
  entryPoints?: EntryPointContribution[] // header button, FAB, contextual buttons
  contextMenus?: ContextMenuContribution[]
}
```

`FeatureHost` resolves every contribution against the same availability snapshot and swaps a
`FeatureGraph` atomically. Feature components read `useFeature('job_assistant.kanban')`; they never
look at the connection or manifest themselves. The backend can only enable/disable and tune known
local components with values validated by local zod schemas (no HTML, CSS, component names, URLs or
code).

## 5. Backend (`server/`)

Hexagonal modules (`domain` / `application` (use cases + ports) / `adapters` (inbound HTTP/SSE/tasks,
outbound SQLAlchemy/Ollama/email/job sources)) composed by a small container from configuration.
Every feature is a `ModulePlugin` with declared `requires`, settings schema, models (own table
prefix and Alembic branch), routes, tasks, event handlers, flags, permissions, RAG sources, chat
tools, AI tasks and a capability manifest. The loader resolves the dependency graph at startup and
fails with a diagnostic instead of partially enabling a module. Installed-but-not-enabled modules
register metadata only.

```mermaid
flowchart LR
  subgraph Extension
    UI[Side panel / tab UI] -- BACKEND_REQUEST / Port --> SW[Service worker transport]
    CS[Content script overlay] -- Port (sender-checked) --> SW
  end
  SW -- HTTPS + Bearer --> API[FastAPI app]
  API --> Core[core: config, plugins, db, security, events, http]
  API --> Mods[modules: auth, users, admin, flags, audit, ai, rag, chat, email, job_assistant, ...]
  Mods --> Ports[(ports)]
  Ports --> MySQL[(MySQL)]
  Ports --> Ollama[(Ollama)]
  Ports --> Vec[(local HNSW index)]
  Worker[worker: APScheduler local / arq + Redis] --> Ports
```

Key decisions:

- Identifiers are UUIDv7 stored as `CHAR(36)` everywhere (readable, portable across MySQL and the
  SQLite test profile).
- Local-first baseline: MySQL, Ollama, a persistent `local_hnsw` vector index and local file
  storage. Cloud adapters are optional and never constructed unless configured.
- Configuration, later wins: model defaults → `settings.yaml` → `settings.<env>.yaml` → `.env`
  (development only, `BT__` keys only) → process `BT__SECTION__KEY`, validated by
  pydantic-settings (see [CONFIG.md](CONFIG.md)). Each runtime setting declares owner, scope,
  schema, default, sensitivity and `reload_mode`; restart-required keys reject hot edits.
- The first admin is created only by `python -m app.cli admin bootstrap`; no default credentials.

## 6. Conflicts with the build prompt and how they are resolved

| Prompt says | Repo reality | Resolution |
| --- | --- | --- |
| Access token in `chrome.storage.session` | Session storage is exposed to content scripts | Access token stays in service-worker memory; UIs and overlays go through the worker. |
| Tag synced autofill entries with `source: 'job-assistant'` | `normalizeField` drops unknown fields; changing it would fork Form Autofill | A Job Assistant–owned ledger (`tbx.jobAssistant.autofillSync`) records which `global` keys and values were synced. User-edited values win and are never overwritten or removed. Form Autofill files are not modified. |
| Reuse `src/features/api-client` for the backend client | It is the Postman Lite host | New transport in `src/core/backend`. |
| Architecture test "no core module imports from features" | Nine existing `src/core` imports reach into `features/search`, `features/settings` and the bookmarks tool | `tests/architecture-boundaries.test.ts` enforces the rule for all new code and freezes those nine as an allowlist that may only shrink (an entry that no longer exists fails the test). |
| "Not-found / feature-unavailable route" | Unknown routes render `HomePage` | Gated deep links use that same fallback. |
| New `career` / `ai` categories | UI is organized by sections; categories are internal | Add `career` and `ai` categories mapped to the Productivity section; contributions declare `homeSection`, so removal needs no core edit. |
| `identity` permission for Google sign-in | `PERMISSIONS.md` lists `identity` as deliberately not requested | `identity` becomes an optional permission requested only when the user picks Google sign-in on a backend that advertises it. |
| Startup budgets | About 227 KB of home boot headroom but only about 1.5 KB in the service worker, which cannot lazy-load | Backend UI code loads lazily after boot (it is hidden until checked anyway). The worker transport, token store and `zod/mini` manifest schema must be static, so Phase 2 raises the worker budget with a measured note, following the existing comments in the budget script. |
| Python 3.12, MySQL, Ollama locally | Host has Python 3.15 + uv, Docker installed but not running, no MySQL/Ollama | `uv` provisions Python 3.12. Unit and repository tests run on SQLite + fakes; MySQL testcontainers tests skip without Docker and run in CI. |
| Every phase passes `lint` and `test` | On the untouched tree `npm run lint` reports 101 errors and 50 warnings, and 15 tests in 8 files fail (`css-generator`, `cyber-center-tool`, `file-toolkit`, `form-autofill-review-view`, `layout-wireframe-tool`, `protection-controls`, `tasks-tool`, `tool-render`) | Tracked as a baseline: new and changed files lint clean, and each phase adds no lint problems or test failures. Fixing the baseline is a separate decision. |
