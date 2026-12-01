/**
 * Curated user-guide, navigation, workflow, troubleshooting, and implementation-status
 * overlays for flagship Browser Tool Box tools.
 *
 * Every claim here is grounded in actual inspected source code in this repository.
 * Unimplemented or stubbed backend integrations are explicitly marked so the RAG
 * assistant never hallucinates capabilities.
 */

export const TOOL_OVERLAYS = {
  'career.job-assistant': {
    implementationStatus: 'implemented_with_partial_integrations',
    purpose:
      'Centralized job search workspace inside One Panel for tracking job applications on a Kanban board and list view, browsing discovery feeds, viewing pipeline insights, managing resumes and profile autofill memory, and chatting with the local AI Assistant.',
    problemSolved:
      'Replaces scattered spreadsheets and tabs during a job search by combining manual application tracking, in-page job portal detection, local AI assistance, and pipeline analytics inside the browser side panel.',
    howToUse: [
      'Open One Panel by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).',
      'Locate **Job Assistant** under the **Career** Home section (or open the Command Palette with `Ctrl+K` / `Cmd+K` and search `Job Assistant` / `kanban` / `applications`, or navigate directly to `#/career/job-assistant`).',
      'Prerequisites: Job Assistant requires a running local/configured backend with `modules.job_assistant.enabled: true` and an authenticated user session (`AuthGate` prompts you to sign in or register if not authenticated; check backend connection in Settings -> Backend).',
      'Use the 7 top tabs to switch surfaces: **Pipeline** (`?tab=pipeline`), **List** (`?tab=list`), **Discovery** (`?tab=discovery`), **Insights** (`?tab=dashboard`), **Assistant** (`?tab=assistant`), **Profile** (`?tab=profile`), and **Settings** (`?tab=settings`).',
      'Add a job manually using the **Quick Add** bar at the bottom of the **Pipeline** or **List** tabs: enter title, company, and optional URL/location, and submit to create a job and optionally a `saved` application.',
      'Update application stages on the **Pipeline** Kanban board by dragging cards across columns (`Saved`, `Applied`, `Interview`, `Offer`, `Closed` — note that intermediate statuses like `screening` and `assessment` map into the Kanban columns via `statusColumns.ts`). Click any card or list row to open the **Application Detail Drawer** and use **Undo** to revert the most recent status transition.',
      'Open the **Insights** tab to view live counts by status and pipeline KPIs from `GET /api/v1/ja/dashboard/overview`.',
      'Open the **Assistant** tab (`#/career/job-assistant?tab=assistant`) to ask questions about your live job applications (counts, company statuses, rejections, interviews, skills, reminders) OR ask for navigation and step-by-step user guides for any tool in Browser Tool Box.',
      'Open the **Profile** tab to inspect read-only autofill memory (`GET /api/v1/ja/profile/autofill-memory`) and manage text-based resume records (`ResumePanel`).',
      'Open the **Settings** tab to configure email connection placeholders or job detection preferences.',
    ],
    extraFunctionality: [
      '**Kanban Pipeline & List Views**: Drag-and-drop transitions via `@dnd-kit` calling `POST /api/v1/ja/applications/{id}/transition` with full undo history via `POST /api/v1/ja/applications/{id}/undo` backed by `ja_application_events`.',
      '**Job Portal Detection & Intelligence Pipeline (`src/core/jobDetection/`, `detectorCoordinator.ts`, `JobIntelligenceService`)**: Client-side portal URL matching (`portals.ts`), JSON-LD structured data parsing (`structuredData.ts`), DOM form & resume-upload inspection (`domAnalyzer.ts`), submission confirmation detection (`submissionDetector.ts`), weighted confidence scoring (`scoring.ts`), state machine (`stateMachine.ts`), floating in-page indicator (`indicator.ts`), and privacy-scrubbed payload builder (`buildSanitizedAiPayload`). Connected to backend `POST /api/v1/ja/detect`, `POST /api/v1/ja/application-events`, `GET/PATCH /api/v1/ja/detection-settings`, and `GET/POST /api/v1/ja/review-queue`.',
      '**Job Scraping, Deduplication & Ollama Analysis**: Backend `SafeHttpJobScraper` (`POST /api/v1/ja/scrape`), URL/title/company deduplication (`domain/dedupe.py`), Ollama job description summarization (`POST /api/v1/ja/analyze` via `job_assistant.summarize_job`), structured extraction (`POST /api/v1/ja/ai/extract-job`), form field resolution (`POST /api/v1/ja/ai/resolve-form-fields`), and analytics (`GET /api/v1/ja/analytics`).',
      '**Background Enrichment & Rollups**: Active tasks `job_assistant.job.enrich`, `job_assistant.ai.retry_pending` (every 20m), and `job_assistant.dashboard.rollup` (daily 02:00) populate `ja_stats_daily` and user RAG sources (`ja.jobs`, `ja.applications`, `ja.companies`).',
      '**ATS Keywords Endpoint**: Backend exposes `POST /api/v1/ja/ai/ats-keywords/stream` (SSE heuristic keyword extractor, consent-required). Note: `AtsKeywordsPanel.tsx` exists in the repo but is not currently mounted in `Tool.tsx`.',
      '**Embedded AI Assistant Tab**: Uses shared `ChatWorkspace` connected to `/api/v1/chat/*`, grounded in both the Browser Tool Box product RAG index and live personal SQL queries (`ja_applications`, `ja_jobs`, `ja_companies`, `ja_interviews`, `ja_tasks_reminders`).',
      '**Autofill Sync Ledger (`autofillSyncLedger.ts`)**: Keeps a Job Assistant-owned ledger (`tbx.jobAssistant.autofillSync`) separate from Form Autofill so user-edited autofill values are never overwritten.',
    ],
    limitations: [
      '**Email mailbox transport & Gmail OAuth**: `server/app/modules/email/` includes pure-domain email classification (`classifier.py` with 12 application email types) and matching (`matcher.py`), but `EmailModule` currently binds `ImapStubProvider` and does not expose `POST /api/v1/email/gmail/auth-url` yet.',
      '**Excel export not implemented yet**: Background handler references `GET /api/v1/export/applications.xlsx`, which does not exist yet; `server/app/modules/export/` currently only exposes stub endpoints (`POST /api/v1/export/jobs.csv` and `POST /api/v1/export/import/preview`).',
      '**Discovery feeds use stub sources**: `server/app/modules/discovery/` persists saved searches, watchlists, and listings in SQL with deduplication, but the built-in sources (`remotive`, `greenhouse_rss`, `lever_feed`) currently return synthetic stub listings rather than live remote scraping.',
      '**Partial scheduled jobs**: `job_assistant.job.enrich`, `ai.retry_pending`, and `dashboard.rollup` run real logic, while `job_assistant.reminders.due` and `job_assistant.applications.auto_ghost` currently log `status="checked"` without mutating reminders/statuses.',
      '**Profile editing & resume file upload**: `ProfilePanel` is currently read-only (`GET /api/v1/ja/profile/autofill-memory`, no profile `PATCH` endpoint), and `ResumePanel` creates text-summary records rather than binary file uploads (`ja_resumes.file_id` is not wired from the UI).',
      '**Unmounted UI helpers**: `AtsKeywordsPanel.tsx` and `capture/extractors/generic.ts` are not mounted in `JobAssistantTool` yet.',
    ],
    troubleshooting: [
      '**Job Assistant does not appear in One Panel**: Verify `VITE_FEATURE_JOB_ASSISTANT` is not set to `false`, confirm the backend is reachable in Settings -> Backend, sign in, and ensure `modules.job_assistant.enabled: true` is active in `server/config/settings.development.yaml` (it defaults to `false` in `settings.yaml`).',
      '**404 on `/api/v1/ja/*`**: The `job_assistant` module is dormant on the server. Enable `modules.job_assistant.enabled: true` or set `BT__MODULES__JOB_ASSISTANT__ENABLED=true` and restart the API.',
      '**Assistant tab says AI module is not enabled or cannot reach Ollama**: Enable `modules.ai.enabled: true` (`provider: ollama`), start Ollama at `http://127.0.0.1:11434`, and ensure chat/embedding models are pulled (`ollama pull llama3.2` and `ollama pull nomic-embed-text`).',
      '**Discovery source error for Greenhouse**: The backend expects source IDs `remotive`, `greenhouse_rss`, or `lever_feed` (if the UI sends `greenhouse`, select `remotive` or configure `greenhouse_rss`).',
      '**In-page job detector not activating**: Ensure optional host access is granted for the target job portal and check extension job detector settings stored in `chrome.storage.local` under `job_detector_settings_v1`.',
    ],
    relatedDocs: [
      'product/workflows/job_assistant_workflows.md',
      'product/database/job_assistant_schema.md',
      'product/api_reference/job_assistant_api.md',
      'product/tools/ai_assistant.md',
      'product/integrations/email_and_discovery.md',
    ],
  },

  'ai.assistant': {
    implementationStatus: 'implemented',
    purpose:
      'Local-first AI copilot for Browser Tool Box and Job Assistant, providing streaming answers backed by Ollama, hybrid product-knowledge RAG (tool navigation, user guides, workflows, APIs, troubleshooting), and live personal Job Assistant database queries.',
    problemSolved:
      'Lets users ask natural-language questions to find any of the 99 Browser Tool Box tools, get step-by-step usage guides, troubleshoot issues, or query their real-time job application pipeline without sending data to external cloud LLMs.',
    howToUse: [
      'Open **AI Assistant** from the Command Palette (`Ctrl+K` / `Cmd+K` -> type `AI Assistant` or `chat`), from the **Productivity & Browser** category list, or by opening **Job Assistant** and selecting the **Assistant** tab (`#/career/job-assistant?tab=assistant`).',
      'Ensure you are signed in to your local backend (`AuthGate`) with `modules.chat.enabled: true`, `modules.ai.enabled: true`, and `modules.rag.enabled: true`.',
      'Click **New chat** in the left conversation history rail (`ChatHistoryRail`) or select a previous conversation to resume it.',
      'Pick a starter suggestion chip or type any question into the composer (`ChatComposer`) and press Enter to send.',
      'Ask **product & navigation questions** such as: "How do I open and use the Color Picker?", "Which tool inspects cookies and localStorage?", or "How does Job Assistant Kanban undo work?" — answered from the ingested product RAG vector index.',
      'Ask **personal Job Assistant questions** such as: "How many jobs have I applied for?", "Which companies scheduled interviews?", "What applications were rejected?", or "What skills appear most in my applied jobs?" — answered from live authenticated SQL queries.',
      'Watch status indicators (`Searching Browser Tool Box knowledge…`, `Loading the local model…`, `Writing…`) while SSE tokens stream from `POST /api/v1/chat/conversations/{id}/messages`.',
    ],
    limitations: [
      'Requires an authenticated session against a running FastAPI backend (`server/`) and a reachable local Ollama instance (unless configured with `provider: openai`).',
      'Product documentation answers depend on having ingested `rag_knowledge/` via `npm run rag:ingest` (or `python -m app.cli rag ingest`).',
      'Chat streaming timeout on the frontend is `180_000` ms (3 minutes) in `ChatWorkspace.tsx`.',
    ],
    troubleshooting: [
      '**"The AI module is not enabled on this backend"**: Set `modules.ai.enabled: true` in `server/config/settings.development.yaml` (or `BT__MODULES__AI__ENABLED=true`) and restart the server.',
      '**"Cannot reach Ollama at http://127.0.0.1:11434"**: Start Ollama locally or with `docker compose --profile ai up -d` in `server/`.',
      '**"Ollama is running, but no chat model is ready yet"**: Pull the default models with `ollama pull llama3.2` and `ollama pull nomic-embed-text`.',
      '**Assistant gives generic answers about Browser Tool Box tools**: Run `npm run rag:sync` (or `python -m app.cli rag ingest --path ../rag_knowledge`) and verify chunks exist with `python -m app.cli rag status`.',
    ],
    relatedDocs: [
      'product/tools/career_job_assistant.md',
      'product/workflows/rag_and_ai_workflows.md',
      'product/integrations/ollama_ai.md',
      'product/api_reference/chat_api.md',
      'product/api_reference/rag_api.md',
    ],
  },

  'admin.console': {
    implementationStatus: 'implemented',
    purpose:
      'Administrator control plane inside One Panel for inspecting backend health, managing users, toggling modules and feature flags, editing hot-reloadable runtime settings, and reviewing audit logs.',
    problemSolved:
      'Gives local and self-hosted operators a graphical dashboard for backend administration without manually editing YAML files or querying the database.',
    howToUse: [
      'Create the first administrator account on the backend CLI using `uv run --directory server python -m app.cli admin bootstrap` (there are no default admin credentials).',
      'Sign in with the administrator account inside One Panel, then open **Admin console** via the Command Palette (`Ctrl+K` -> `Admin console`) or direct route `#/admin`.',
      'Open `#/admin` for the overview dashboard. Sidebar (desktop), icon rail (tablet), or hamburger (narrow panel) reaches Users, Modules, Feature flags, Runtime config, Health, Audit log, and Permissions. Search, sort, and Load more apply on users and audit. High-impact writes need Unlock actions (step-up password).',
    ],
    limitations: [
      'Only visible when signed in as an account possessing the `admin.health` capability (bootstrap admin).',
      'Settings marked `reload: restart_required` reject hot edits and require restarting the FastAPI server.',
    ],
    troubleshooting: [
      '**Admin console hidden or 403 Forbidden**: Run `python -m app.cli admin bootstrap` to promote or create an admin user, then sign out and sign back in to refresh capabilities.',
    ],
    relatedDocs: [
      'product/api_reference/admin_api.md',
      'product/configuration/settings_and_flags.md',
      'product/security/security_and_privacy.md',
    ],
  },

  'design.responsive-viewer': {
    implementationStatus: 'implemented',
    purpose:
      'Local Mobile Simulator and multi-device viewport previewer with realistic device frames, rotation, side-by-side comparison, screenshots, and screen recording — running 100% locally without cloud devices.',
    problemSolved:
      'Lets designers and developers test responsive layouts, touch emulation, and mobile frames on any web page directly inside Chrome without external device farms.',
    howToUse: [
      'Open **Responsive Viewer** from the **Design & Accessibility** Home section, Command Palette (`Ctrl+K` -> `Responsive Viewer` / `mobile simulator`), or route `#/tools/design/responsive-viewer`.',
      'You can also launch the simulator directly from any HTTP(S) page via the in-page trigger (`src/simulator-host/content/in-page-trigger.ts`), the context menu, or the global `open-mobile-simulator` shortcut.',
      'Choose a phone/tablet frame, toggle portrait/landscape rotation, compare multiple viewports in Studio mode, or capture screenshots and recordings locally.',
    ],
    limitations: [
      'Sites that send strict `X-Frame-Options` or restrictive CORP/CSP framing headers may still block embedded iframe previews even when framing rules are active.',
      'Built on the frozen upstream Mobile Simulator core (`vendor/mobile-simulator/**`), customized strictly through One Panel host overrides in `src/simulator-host/` and `src/chrome/background/responsiveViewer/`.',
    ],
    troubleshooting: [
      '**Blank iframe inside device frame**: The target website blocks iframe embedding via CSP `frame-ancestors` or `X-Frame-Options`; test using the standalone simulator tab (`simulator.html`) or on localhost.',
    ],
    relatedDocs: ['product/navigation.md', 'product/integrations/chrome_extension_apis.md'],
  },

  'privacy.ad-blocker': {
    implementationStatus: 'implemented',
    purpose:
      'Local declarativeNetRequest ad, tracker, annoyance, and YouTube ad blocker with cosmetic filtering and per-site controls.',
    problemSolved:
      'Blocks intrusive ads and trackers locally in Chromium and Firefox using static DNR rulesets (`ruleset-ads`, `ruleset-privacy`, `ruleset-annoyances`, `ruleset-youtube`) and cosmetic scripts without external telemetry.',
    howToUse: [
      'Open **Ad Blocker** from the **Web & Security** Home section, Command Palette (`Ctrl+K` -> `Ad Blocker`), or route `#/tools/privacy/ad-blocker`.',
      'Enable protection and grant optional `<all_urls>` host permission when prompted so declarative rules and cosmetic scripts can operate across sites.',
      'Toggle individual filter lists (Ads, Privacy, Annoyances, YouTube), view blocked counts, or pause blocking for the current site.',
    ],
    limitations: [
      'Firefox does not support `declarativeNetRequestFeedback`, so per-rule live matched-rule feedback is Chromium-only.',
      'Requires optional `<all_urls>` host permission for cosmetic filtering across arbitrary sites.',
    ],
    troubleshooting: [
      '**Ads still appear after enabling**: Confirm `<all_urls>` host permission is granted and reload the active tab so DNR rulesets and cosmetic scripts apply.',
    ],
    relatedDocs: ['product/tools/privacy_web_protection.md', 'product/integrations/chrome_extension_apis.md'],
  },

  'api.request-builder': {
    implementationStatus: 'implemented',
    purpose:
      'Full-featured HTTP & REST API client embedded in One Panel (powered by the local `postman-lite` host) with request tabs, headers/auth/body editors, collections, environments, and response inspection.',
    problemSolved:
      'Allows testing REST endpoints directly inside the browser side panel without switching to a separate desktop HTTP client.',
    howToUse: [
      'Open **API Request Builder** from the **Develop & QA** Home section, Command Palette (`Ctrl+K` -> `API Request Builder` / `postman` / `http`), or route `#/tools/api/request-builder` (legacy route `#/tools/qa/api-request-builder` also redirects here).',
      'Select an HTTP method (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`), enter a target URL, configure query params, headers, auth, or JSON/form body, and click **Send**.',
      'Inspect status code, timing, response headers, and formatted response body, and save requests to local collections stored via `apiClientStorage.ts`.',
    ],
    limitations: [
      'Cross-origin requests rely on extension fetch / host permissions; restricted browser headers may be controlled by Chromium.',
    ],
    troubleshooting: [
      '**CORS or network error on external API**: Ensure the extension has host permission for the target origin and check whether the target server is reachable from your browser.',
    ],
    relatedDocs: ['product/tools/api_http_interceptor.md', 'product/navigation.md'],
  },

  'api.http-interceptor': {
    implementationStatus: 'implemented',
    purpose:
      'Live HTTP(S) traffic interceptor, request/response modifier, API endpoint discoverer, and replay explorer working across the Side Panel and Chrome DevTools.',
    problemSolved:
      'Helps developers inspect, mock, modify, and replay browser network requests without configuring an external MITM proxy.',
    howToUse: [
      'Open **HTTP Interceptor** from the **Develop & QA** Home section, Command Palette (`Ctrl+K` -> `HTTP Interceptor`), DevTools (`devtools.html`), or route `#/tools/api/http-interceptor`.',
      'Enable capture for the active tab (granting Site Access / optional permissions when requested) to record live `fetch` and `XHR` traffic via `public/interceptor/scripts/`.',
      'Define rewrite/mock rules, filter discovered endpoints, inspect headers/payloads, or replay requests.',
    ],
    limitations: [
      'Requires content-script injection (`main.js` / `isolated.js`) and page access on the inspected tab.',
      '**Not for form filling**: HTTP Interceptor records and edits network traffic; it does **not** apply saved user profile values into HTML form fields. Use **Form Autofill** (`#/tools/productivity/form-autofill`) for that.',
      'There is **no** separate "Form Data" tool in One Panel — do not confuse with Form Autofill.',
    ],
    troubleshooting: [
      '**No requests captured**: Grant Site Access for the active tab, enable capture, and reload the page so the main-world fetch/XHR hook attaches before requests fire.',
    ],
    relatedDocs: ['product/tools/api_request_builder.md', 'product/integrations/chrome_extension_apis.md'],
  },

  'productivity.form-autofill': {
    implementationStatus: 'implemented',
    purpose:
      'Universal form autofill manager powered by `@universal-form-autofill/sdk` with saved profiles, per-site form memory, and global fill/clear keyboard shortcuts.',
    problemSolved:
      'Speeds up repetitive web forms and job applications while keeping autofill profiles stored locally in the browser.',
    howToUse: [
      '**Best match when the user wants to "fill data they entered" or reuse answers on job application / sign-up forms** — this is the primary One Panel tool for that intent (there is NO separate "Form Data" tool).',
      'Open **Form Autofill** via Command Palette (`Ctrl+K` / `Cmd+K` → `Form Autofill`, `autofill`, `fill form`), Home **Popular tools**, the Home **Productivity** workbench, or route `#/tools/productivity/form-autofill`.',
      'In Form Autofill, create or edit profile field values and per-page form memory; save locally (`tbx.formMemory` / SDK store).',
      'On any normal `http://` or `https://` tab, press `Ctrl+Shift+F` (`Command+Shift+F` on macOS) to fill detected fields from saved values, or `Ctrl+Shift+C` to clear filled fields.',
      'Grant Site Access when the tool or page prompts for host permission on the target form.',
      'With Job Assistant: inspect synced profile hints under Job Assistant → Profile, but **fill** forms using this tool (sync uses `tbx.jobAssistant.autofillSync` without overwriting user edits).',
    ],
    limitations: [
      'When used alongside Job Assistant, synced entries are tracked separately in `tbx.jobAssistant.autofillSync` so manual user edits in Form Autofill always win.',
    ],
    troubleshooting: [
      '**Shortcuts do not fill fields on a page**: Confirm the site has host access granted and check Chrome keyboard shortcuts at `chrome://extensions/shortcuts`.',
    ],
    relatedDocs: ['product/tools/career_job_assistant.md', 'product/navigation.md'],
  },

  'design.color-picker': {
    implementationStatus: 'implemented',
    purpose:
      'Pick colors from any web page with an eyedropper loupe, copy values in multiple formats, and browse history and contrast helpers.',
    problemSolved:
      'Lets designers and developers sample on-screen colors without leaving the side panel or opening DevTools.',
    howToUse: [
      'Fastest path: **Command Palette** (`Ctrl+K` / `Cmd+K`) → type `Color Picker`, `eyedropper`, or `pick color` → Enter.',
      'From Home (`#/`): use the **Popular tools** row, or scroll to the **Design & Accessibility** workbench (color swatch ribbon). If design tool cards are stacked, click **Spread N tool cards** to reveal **Color Picker** in the grid.',
      'Direct route: `#/tools/design/color-picker`.',
      'On the tool page, start the screen eyedropper / pick actions and copy HEX, RGB, or HSL to the clipboard.',
      'Do **not** tell users to open a non-existent "Design & Accessibility" top-level menu item outside Home — navigation is via Home workbench tiles, Popular tools, Command Palette, or the tool route above (not `#/categories/design`).',
    ],
    limitations: [
      'Eyedropper capture requires normal page access on `http://` or `https://` tabs.',
    ],
    troubleshooting: [
      '**Tool not visible on Home**: Use Command Palette or `#/tools/design/color-picker`; check that the Design workbench deck is spread, not stacked.',
    ],
    relatedDocs: ['product/guides/tool_intent_routing.md', 'product/navigation.md'],
  },

  'data.data-scraper': {
    implementationStatus: 'implemented',
    purpose:
      'Visual web table and list scraper with automatic heuristic detection, point-and-click CSS selector picking, pagination support, and CSV/Excel/JSON export.',
    problemSolved:
      'Extracts structured datasets from web pages directly into spreadsheets without writing custom scraping scripts.',
    howToUse: [
      'Navigate to the web page you want to scrape, then open **Data Scraper** from the **Web & Security** Home section, Command Palette (`Ctrl+K` -> `Data Scraper`), or route `#/tools/data/data-scraper`.',
      'Grant Site Access on the `SiteAccessBar` if prompted so the page inspector script can read DOM elements.',
      'Run automatic table/list detection or use the point-and-click picker to select repeating items and columns, configure pagination if needed, preview extracted rows, and export to CSV, Excel, or JSON.',
    ],
    limitations: [
      'Requires active page access (`PAGE_ACCESS`, `CONTENT_SCRIPT`) and cannot scrape restricted `chrome://` or browser store pages.',
    ],
    troubleshooting: [
      '**Scraper cannot connect to the tab**: Grant Site Access in the top bar and refresh the target page before starting selection.',
    ],
    relatedDocs: ['product/workflows/browser_extension_workflows.md', 'product/navigation.md'],
  },

  'storage.inspector': {
    implementationStatus: 'implemented',
    purpose:
      'Inspect, search, edit, add, delete, and export `localStorage`, `sessionStorage`, and browser cookies for the active tab.',
    problemSolved:
      'Provides fast side-panel visibility and safe editing of web storage entries without opening full DevTools.',
    howToUse: [
      'Open **Storage Inspector** from the **Browser Toolkit** workspace (`Storage` tab), Command Palette (`Ctrl+K` -> `Storage Inspector` / `localStorage`), or route `#/tools/storage/inspector`.',
      'Grant Site Access (and optional `cookies` permission when inspecting cookies) for the active site.',
      'Switch between storage scopes, filter keys, edit JSON/string values in dialogs, or copy/export snapshots.',
    ],
    limitations: [
      'Cannot inspect restricted internal browser URLs (`chrome://`, `about:`). Cookie inspection requires the optional `cookies` permission.',
    ],
    troubleshooting: [
      '**Storage appears empty**: Ensure the active tab is an `http://` or `https://` page with Site Access enabled, then click Refresh.',
    ],
    relatedDocs: ['product/tools/browser_toolkit.md', 'product/integrations/chrome_extension_apis.md'],
  },
}
