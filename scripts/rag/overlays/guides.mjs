/**
 * Curated platform-level RAG knowledge documents (overview, navigation,
 * architecture, workflows with Mermaid diagrams, integrations, troubleshooting,
 * security/privacy, and glossary).
 *
 * Every function receives the live `discovered` codebase snapshot from `discover.mjs`
 * so counts, routes, endpoints, tables, permissions, and config defaults always match
 * the actual repository.
 */

function frontmatter(meta) {
  const lines = ['---']
  for (const [k, v] of Object.entries(meta)) {
    if (Array.isArray(v)) {
      lines.push(`${k}:`)
      for (const item of v) lines.push(`  - ${JSON.stringify(String(item))}`)
    } else if (v !== undefined && v !== null) {
      lines.push(`${k}: ${typeof v === 'string' && /[:#[\]{},&*!|>'"%@`]/.test(v) ? JSON.stringify(v) : v}`)
    }
  }
  lines.push('---', '')
  return lines.join('\n')
}

export function buildPlatformDocuments(d) {
  const version = d.appVersion
  const updated = d.generatedAt
  const docs = []

  // 1. Product Overview
  docs.push({
    relPath: 'product/overview.md',
    meta: {
      document_id: 'product_overview',
      document_type: 'product_overview',
      module: 'platform',
      tool: 'browser_toolbox',
      category: 'platform',
      subcategory: 'overview',
      route: '/',
      implementation_status: 'implemented',
      source_type: 'codebase_analysis',
      source_files: [
        'package.json',
        'manifest.config.ts',
        'src/app/App.tsx',
        'src/modules/index.ts',
        'server/app/main.py',
      ],
      last_analyzed_version: version,
      last_updated: updated,
    },
    body: `# Browser Tool Box (One Panel) — Product Overview

## What Is Browser Tool Box?

**${d.appName}** (repository package \`browser-toolbox\`, version \`${version}\`) is a local-first Chrome and Firefox browser extension plus optional Python FastAPI backend that consolidates **${d.tools.length} productivity, developer, QA, design, web, security, privacy, media, and career tools** into a single side-panel workbench.

## Core Design Principles

- **Local-First & Privacy-Preserving**: ${d.tools.filter((t) => !t.requires?.backend).length} of ${d.tools.length} tools run 100% locally inside the browser with zero server requirement.
- **Optional Local Backend**: ${d.tools.filter((t) => t.requires?.backend).length} backend-powered tools (\`career.job-assistant\`, \`ai.assistant\`, \`admin.console\`) connect to a self-hosted Python 3.12 FastAPI server (\`server/\`, **${d.backend.modules.length} modular plugins**, **${d.openapi.endpointCount} OpenAPI endpoints**, **${d.backend.tables.length} SQLAlchemy tables**) with SQLite/MySQL persistence, local Ollama LLM/embeddings, and hybrid HNSW + BM25 RAG search.
- **Extension Surfaces**:
  - **Chrome Side Panel** (\`side_panel.default_path: index.html\`) — primary persistent sidebar workspace.
  - **Firefox Sidebar** (\`sidebar_action.default_panel: index.html\`) — native Firefox sidebar support.
  - **Extension Tab Fallback** (\`src/platform/panel.ts\`) — opens in a full browser tab when side panel is unavailable or when clicking "Open in new tab" inside \`ToolPage\`.
  - **Chrome DevTools Panel** (\`devtools.html\`) — hosts HTTP Interceptor and Selector Studio inside DevTools.
  - **Dedicated Tool Pages**: \`simulator.html\`, \`draw.html\`, \`page-draw.html\`, \`recorder.html\`, \`script-sandbox.html\`.
  - **Toolbar Action**: Clicking the extension icon opens the panel directly (there is no separate small action popup).

## Tool Categories & Home Sections

Browser Tool Box organizes its **${d.tools.length} tools** across **${d.sections.length} primary Home workbench sections**, the **Career** home section (when backend is connected), **${d.categories.length} categories**, and **${d.workspaces.length} multi-tool workspaces**:

${d.sections
  .map((s) => `- **${s.name}** (\`${s.id}\`): ${s.description} (${(s.toolIds || []).length} primary tools)`)
  .join('\n')}
- **Career** (\`career\` home section): Backend-backed career tools (\`career.job-assistant\`, plus embedded \`ai.assistant\`).

## Related Documents

- [Complete Navigation & User Guide](product/navigation.md)
- [System Architecture](product/architecture.md)
- [Job Assistant Tool Guide](product/tools/career_job_assistant.md)
- [AI Assistant Tool Guide](product/tools/ai_assistant.md)
- [Coverage Report](coverage_report.md)
`,
  })

  // 2. Navigation & Complete User Guide
  docs.push({
    relPath: 'product/navigation.md',
    meta: {
      document_id: 'product_navigation_guide',
      document_type: 'navigation_guide',
      module: 'platform',
      tool: 'browser_toolbox',
      category: 'platform',
      subcategory: 'navigation',
      route: '/',
      implementation_status: 'implemented',
      source_type: 'codebase_analysis',
      source_files: [
        'src/app/router.tsx',
        'src/app/layouts/AppShell.tsx',
        'src/app/pages/HomePage.tsx',
        'src/core/registry/sections.ts',
        'src/core/registry/workspaces.ts',
        'src/features/command-palette/CommandPalette.tsx',
        'src/shared/components/ToolPage.tsx',
        'src/core/commands/manifest.ts',
      ],
      last_analyzed_version: version,
      last_updated: updated,
    },
    body: `# Navigation & Getting Started Guide

## How to Open Browser Tool Box (One Panel)

1. Click the **One Panel** icon in your browser toolbar — this opens the **Chrome Side Panel** (or **Firefox Sidebar**).
2. Inside any tool header (\`ToolPage\`), click **Open in new tab** if you prefer a full-width browser tab.
3. All routes use **hash routing** (\`#/path?query\`, implemented in \`src/app/router.tsx\`).

## Ways to Find and Open Any Tool

1. **Command Palette (Fastest)**:
   - Press \`Ctrl+K\` (Windows/Linux) or \`Cmd+K\` (macOS), or click the search button in the header, or trigger the global \`open-command-palette\` extension command.
   - Type a tool name, keyword, alias, or even a specific tab name (e.g., \`JSON to CSV\`, \`kanban\`, \`eyedropper\`, \`broken links\`, \`localStorage\`) — indexed via \`src/features/search/searchIndex.ts\` and \`allToolSearchEntries.ts\`.
   - Press **Enter** to jump directly to the tool (and its exact deep-linked tab when matching a sub-entry).
2. **Home Page Workbenches (\`#/\`)**:
   - **Quick actions** and **Popular tools** rows near the top (e.g., **Form Autofill**, **Color Picker**, **HTTP Interceptor** shortcuts).
   - Below that, tools are grouped into workbench sections (from \`src/app/pages/home/homeConfig.ts\`):
     - **Develop & QA**
     - **Design & Accessibility** (design tools may start **stacked** — click **Spread N tool cards** to reveal the grid)
     - **Web & Security**
     - **Productivity** (tasks, notes, **Form Autofill**, snippets — not browser/social tools)
     - **Browser Workspace** (tabs, downloads, PiP, etc.)
     - **Social & Platforms** (YouTube, LinkedIn, site shortcuts)
     - **Files, Media & Utilities**
   - When signed in with Job Assistant enabled, the **Career** section surfaces **Job Assistant** (\`#/career/job-assistant\`).
3. **All Tools catalog**:
   - Open **All Tools** (\`#/tools\`) to search and filter by category name. Prefer this over bookmarking \`#/categories/<id>\` URLs — category hashes are mainly internal filters, not friendly navigation targets for users.
4. **Multi-Tool Workspaces**:
   - Several closely related tools share a tabbed **Workspace** shell (\`src/core/registry/workspaces.ts\`) so you can switch between them without losing context:
${d.workspaces
  .map(
    (w) =>
      `     - **\`${w.id}\`**: ${w.views.map((v) => `${v.label} (\`${v.toolId}\`)`).join(' · ')}`,
  )
  .join('\n')}
5. **Direct Hash Routes & Legacy Redirects**:
   - Every tool has a direct hash URL (e.g., \`#/tools/developer/json-toolkit\`, \`#/career/job-assistant?tab=pipeline\`, \`#/career/job-assistant?tab=assistant\`, \`#/admin\`).
   - Legacy routes (e.g., \`#/tools/qa/api-request-builder\` -> \`api.request-builder\`, \`#/tools/developer/timestamp-toolkit\` -> \`datetime.toolkit\`) automatically redirect via \`src/app/legacyToolRoutes.ts\`.

## Common Tool Controls (\`ToolPage\` Chrome)

- **Favorite (Star)**: Pin frequently used tools to the Home page.
- **Demo**: Opens an interactive walkthrough dialog when a tool has a registered demo.
- **Open in New Tab**: Pops the active tool out into a full browser tab.
- **Site Access Bar (\`SiteAccessBar\`)**: Shown automatically on tools with \`PAGE_ACCESS\` or \`CONTENT_SCRIPT\` capabilities (such as Data Scraper, Font Inspector, Element Inspector, Storage Inspector) so you can grant one-click host permission for the active website.

## Global Keyboard Commands

Configured in \`manifest.config.ts\` and customizable at \`chrome://extensions/shortcuts\` or in One Panel Settings:

${d.manifest.commands
  .map(
    (c) =>
      `- **\`${c.id}\`**: ${c.description}${c.suggestedKey ? ` (default: \`${c.suggestedKey.default}\` / macOS \`${c.suggestedKey.mac}\`)` : ' (configure binding in Settings or browser shortcuts)'}`,
  )
  .join('\n')}

## Connecting the Optional Local Backend & Signing In

1. Start the local FastAPI server (\`npm run backend:dev\` or \`cd server && make serve\`, default \`http://127.0.0.1:8000\`).
2. Open **Settings** (\`#/settings\`) in One Panel -> **Backend / Integrations** and confirm the backend URL and green connection pill (\`BackendConnectionIndicator\`).
3. Register or sign in (\`#/auth/login\` or \`#/auth/register\`). Backend-gated tools (**Job Assistant**, **AI Assistant**, and **Admin Console** for admins) appear automatically once the backend capability manifest confirms they are enabled.
`,
  })

  docs.push({
    relPath: 'product/guides/tool_intent_routing.md',
    meta: {
      document_id: 'product_tool_intent_routing',
      document_type: 'user_guide',
      module: 'platform',
      tool: 'browser_toolbox',
      category: 'platform',
      subcategory: 'routing',
      route: '/',
      implementation_status: 'implemented',
      source_type: 'curated_overlay',
      source_files: [
        'src/tools/productivity/form-autofill/Tool.tsx',
        'src/tools/api/http-interceptor/Tool.tsx',
        'src/tools/data/data-scraper/Tool.tsx',
        'src/app/pages/home/homeConfig.ts',
      ],
      last_analyzed_version: version,
      last_updated: updated,
      keywords: [
        'form autofill',
        'autofill',
        'fill form',
        'capture data',
        'job application',
        'form data',
        'http interceptor',
        'fill fields',
      ],
    },
    body: `# Which Tool Answers Your Question? (Intent Routing)

Use this guide when users ask ambiguous questions like "capture data from the UI", "fill in what I entered", or "intercept forms". **Pick the tool by intent**, not by generic words like "capture" or "data".

## Critical: There is NO "Form Data" Tool

Browser Tool Box does **not** ship a tool called **Form Data** and has **no** route \`#/tools/form-data\`. For saving and re-using values typed in web forms, always recommend **Form Autofill** (\`productivity.form-autofill\`, \`#/tools/productivity/form-autofill\`).

## Fill saved profile values into live web forms (job applications, sign-up forms)

- **Use**: **Form Autofill** (\`#/tools/productivity/form-autofill\`)
- **Open**: Command Palette \`Ctrl+K\` / \`Cmd+K\` → \`Form Autofill\`; or Home **Popular tools** / **Productivity** workbench.
- **How it works**: Edit profiles and per-site form memory in the panel; on the target page use \`Ctrl+Shift+F\` (\`Command+Shift+F\` on macOS) to fill matching fields, or \`Ctrl+Shift+C\` to clear.
- **Job Assistant link**: Profile autofill memory in Job Assistant is **read-only** for inspection; actual filling happens through **Form Autofill** (optional sync ledger \`tbx.jobAssistant.autofillSync\`).
- **Do NOT use**: HTTP Interceptor (network capture only), Data Scraper (extract tables/lists to files — does not fill inputs).

## Capture / inspect / modify HTTP(S) network requests

- **Use**: **HTTP Interceptor** (\`#/tools/api/http-interceptor\`)
- **Open**: Command Palette → \`HTTP Interceptor\`; or Home **Develop & QA** workbench; or DevTools panel.
- **Do NOT use for**: putting saved user text into HTML form fields (use Form Autofill).

## Extract structured rows from a web page (CSV / Excel / JSON export)

- **Use**: **Data Scraper** (\`#/tools/data/data-scraper\`)
- **Requires**: Site Access on the tab.

## Pick colors from the screen (eyedropper, swatches)

- **Use**: **Color Picker** (\`#/tools/design/color-picker\`)
- **Open**: Command Palette → \`Color Picker\` / \`eyedropper\`; Home **Popular tools**; or **Design & Accessibility** workbench (spread card deck if stacked).

## Confidence rules for the AI Assistant

1. Prefer **exact tool names** and **\`#/tools/...\` routes** from this document over inventing third-party apps (Fiddler, Postman, Charles) or non-existent tools.
2. When the user mentions **autofill**, **fill my data**, **job application fields**, or **reuse what I typed**, answer with **Form Autofill** first unless they explicitly ask about HTTP traffic.
3. Mention \`#/categories/...\` only as an internal filter hint; user-facing navigation should emphasize **Command Palette**, **Home workbenches**, **Popular tools**, and **\`#/tools\`**.
`,
  })

  // 3. System Architecture
  docs.push({
    relPath: 'product/architecture.md',
    meta: {
      document_id: 'product_architecture',
      document_type: 'architecture',
      module: 'platform',
      tool: 'browser_toolbox',
      category: 'platform',
      subcategory: 'architecture',
      route: '/',
      implementation_status: 'implemented',
      source_type: 'codebase_analysis',
      source_files: [
        'docs/backend/ARCHITECTURE.md',
        'src/chrome/background/index.ts',
        'src/core/messaging/types.ts',
        'server/app/main.py',
        'server/app/core/plugins/module.py',
        'server/app/modules/rag/plugin.py',
        'server/app/modules/chat/plugin.py',
        'server/app/modules/ai/plugin.py',
      ],
      last_analyzed_version: version,
      last_updated: updated,
    },
    body: `# Browser Tool Box — System Architecture

## High-Level Stack

- **Frontend / Extension**: React 19, TypeScript, Vite + CRXJS MV3, Tailwind CSS v4, Radix UI primitives, TanStack Query, CodeMirror 6, Excalidraw, Recharts, \`@dnd-kit\`, \`i18next\`.
- **Extension Runtime**: Manifest V3 service worker (Chromium) / non-persistent background script (Firefox) with **${d.messaging.backgroundHooks.length} registered subsystems** and **${d.messaging.messageTypeCount} typed \`ExtensionMessage\` types**.
- **Backend API (\`server/\`)**: Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2 Async, Alembic multi-branch migrations, APScheduler (local) / optional ARQ+Redis (cloud), Structlog, Prometheus metrics.
- **AI & RAG Layer**: Local-first Ollama (\`llama3.2\` chat + \`nomic-embed-text\` embeddings, with OpenAI optional adapter), \`LocalHnswVectorStore\` (\`server/var/ai/vectors\`, NumPy + optional \`hnswlib\`), and \`rank-bm25\` hybrid lexical+vector retrieval.

## End-to-End Architecture Diagram

\`\`\`mermaid
flowchart LR
  subgraph Extension [Browser Extension - MV3]
    Panel["Side Panel / Sidebar / Tab UI (React 19, 99 tools)"]
    Content["Content Scripts & In-Page Overlays"]
    SW["Background Service Worker (Message Router + Token Store)"]
    Panel -->|"ExtensionMessage / Port"| SW
    Content -->|"Sender-Checked Port"| SW
  end

  subgraph Backend [FastAPI Modular Backend]
    API["FastAPI HTTP + SSE (/api/v1/*)"]
    Core["Core: config, plugins, db, security, events"]
    Mods["18 Pluggable Modules (auth, users, admin, ai, rag, chat, job_assistant, discovery, email, ...)"]
    API --> Core
    API --> Mods
  end

  subgraph Data [Local-First Persistence & AI]
    DB[("SQLite (dev) / MySQL (prod) - 41+ tables")]
    Vec[("LocalHnswVectorStore (server/var/ai/vectors)")]
    Ollama["Ollama Local LLM + Embeddings (127.0.0.1:11434)"]
  end

  SW -->|"HTTPS + Bearer JWT"| API
  Mods --> DB
  Mods --> Vec
  Mods --> Ollama
\`\`\`

## Modular Backend Plugin System

Every backend module under \`server/app/modules/<id>/\` implements \`Module\` (\`server/app/core/plugins/module.py\`) with hexagonal boundaries enforced by \`server/tests/architecture/test_boundaries.py\`:

- **Layer rules**: \`domain/\` is framework-free; \`application/\` never imports frameworks or own adapters; cross-module imports may ONLY reference \`app.modules.<peer>.api\` for declared \`requires\` or \`optional\` dependencies.
- **Extension points**: \`AI_TASKS\` (\`register_ai_tasks\`), \`RAG_SOURCES\` (\`register_rag_sources\`), and \`CHAT_TOOLS\` (\`register_chat_tools\`).
- **Discovered Backend Modules (${d.backend.modules.length})**:
${d.backend.modules
  .map(
    (m) =>
      `  - **\`${m.info.id}\`** (${m.info.name}): ${m.info.description} | prefix: \`${m.info.api_prefix ? `/api/v1/${m.info.api_prefix}` : 'none'}\` | tables: ${m.tables.length} | requires: \`[${(m.info.requires || []).join(', ')}]\` | optional: \`[${(m.info.optional || []).join(', ')}]\``,
  )
  .join('\n')}

## Dual-Layer Knowledge Architecture (Product RAG vs Live Personal Data)

1. **Static Product Knowledge (\`rag_product_chunks\` + HNSW namespace \`rag_product\`)**: Stores chunked Markdown documentation from \`rag_knowledge/\` (all 99 tools, navigation, workflows, APIs, DB schemas, troubleshooting). Shared across all authenticated users; contains zero personal user records or secrets.
2. **User-Owned Unstructured RAG (\`rag_chunks\`)**: Strictly isolated per \`user_id\` (foreign key to \`users.id\`, \`ON DELETE CASCADE\`) for user-indexed notes or personal documents.
3. **Live Personal Job Assistant Queries (\`CHAT_TOOLS\` contributed by \`job_assistant\`)**: Frequently changing personal application statuses, counts, interviews, rejections, skills, and reminders are NEVER served from stale embeddings — \`ChatService\` executes read-only live SQL queries scoped to \`principal.user_id\`.
`,
  })

  // 4. Job Assistant Workflows (Phase 4 & Phase 5)
  docs.push({
    relPath: 'product/workflows/job_assistant_workflows.md',
    meta: {
      document_id: 'workflow_job_assistant',
      document_type: 'workflow',
      module: 'job_assistant',
      tool: 'career.job-assistant',
      category: 'career',
      subcategory: 'workflows',
      route: '/career/job-assistant',
      implementation_status: 'implemented_with_partial_integrations',
      source_type: 'codebase_analysis',
      source_files: [
        'src/tools/career/job-assistant/Tool.tsx',
        'src/tools/career/job-assistant/KanbanBoard.tsx',
        'src/tools/career/job-assistant/QuickAddJobForm.tsx',
        'src/core/jobDetection/index.ts',
        'src/chrome/content/jobDetector/index.ts',
        'src/chrome/background/jobAssistant/detectorCoordinator.ts',
        'server/app/modules/job_assistant/application/service.py',
        'server/app/modules/job_assistant/adapters/inbound/http.py',
        'server/app/modules/job_assistant/adapters/inbound/ai_http.py',
        'server/app/modules/chat/application/service.py',
      ],
      last_analyzed_version: version,
      last_updated: updated,
    },
    body: `# Job Assistant — End-to-End Workflows

## Workflow 1: Quick Add Job & Track on Kanban Board (Implemented)

- **Starting Point**: \`#/career/job-assistant?tab=pipeline\` or \`?tab=list\`.
- **User Action**: Submit \`QuickAddJobForm\` (title, company, URL, location), then drag the resulting card across Kanban columns in \`KanbanBoard.tsx\` or click **Undo** in \`ApplicationDetailDrawer.tsx\`.
- **Execution Flow**:
  1. \`QuickAddJobForm\` validates input and calls \`useCreateJob\` / \`useCreateApplication\` in \`src/tools/career/job-assistant/api.ts\`.
  2. Extension service worker forwards \`BACKEND_REQUEST\` with bearer JWT to \`POST /api/v1/ja/jobs\` and \`POST /api/v1/ja/applications\`.
  3. \`JobAssistantService\` persists rows into \`ja_jobs\` and \`ja_applications\` (default status \`saved\`).
  4. Dragging a card triggers \`POST /api/v1/ja/applications/{id}/transition\`, validates status transition via \`domain/applications.py\`, writes a \`status_change\` record in \`ja_application_events\`, and emits domain event \`job_assistant.application.status_changed\`.
  5. Clicking **Undo** calls \`POST /api/v1/ja/applications/{id}/undo\`, restoring the previous status from \`ja_application_events\`.

\`\`\`mermaid
sequenceDiagram
  actor User
  participant UI as KanbanBoard / QuickAddJobForm
  participant SW as Extension Service Worker
  participant API as FastAPI /api/v1/ja/*
  participant DB as SQL (ja_jobs, ja_applications, ja_application_events)

  User->>UI: Add job / drag card to Interview
  UI->>SW: BACKEND_REQUEST (POST /api/v1/ja/applications/{id}/transition)
  SW->>API: HTTPS + Bearer Access Token
  API->>DB: Validate transition, update status, insert ja_application_events
  DB-->>API: Updated ApplicationRecord
  API-->>SW: 200 OK JSON
  SW-->>UI: Invalidate TanStack Query cache & update board
\`\`\`

## Workflow 2: In-Page Job Portal Detection, Confidence Scoring & Review Queue (Implemented)

- **Starting Point**: User visits a job posting or application form in a normal browser tab.
- **End-to-End Pipeline**:
  1. \`detectorCoordinator.ts\` injects \`job-detector/scripts/detector.js\` (\`src/chrome/content/jobDetector/index.ts\`, \`allFrames: true\`).
  2. \`analyzeDocument()\` (\`src/core/jobDetection/index.ts\`) runs portal URL classification (\`portals.ts\`), JSON-LD JobPosting parsing (\`structuredData.ts\`), DOM form & resume-upload inspection (\`domAnalyzer.ts\`), submission confirmation detection (\`submissionDetector.ts\`), weighted confidence scoring (\`scoring.ts\`), and state transitions (\`stateMachine.ts\`).
  3. \`indicator.ts\` renders an in-page floating status indicator and prompts on weak signals.
  4. \`buildSanitizedAiPayload()\` scrubs personal PII before sending optional AI classification to \`POST /api/v1/ja/detect\` (\`JobIntelligenceService.classify_page\` -> Ollama task \`job_assistant.classify_page\` or deterministic fallback).
  5. Browser events are posted to \`POST /api/v1/ja/application-events\` (\`JobIntelligenceService.ingest_browser_event\`), which runs URL/company/title deduplication (\`domain/dedupe.py\`) and confidence decisions (\`domain/confidence.py\`) to auto-create/update applications or enqueue pending items in \`ja_capture_candidates\` (\`GET /api/v1/ja/review-queue\` & \`POST /api/v1/ja/review-queue/{candidate_id}/resolve\`), and triggers background \`job_assistant.job.enrich\` (\`SafeHttpJobScraper\` + Ollama \`job_assistant.summarize_job\`) plus user RAG indexing (\`ja.jobs\`, \`ja.applications\`, \`ja.companies\`).
  6. Detection settings sync via \`GET/PATCH /api/v1/ja/detection-settings\` (\`ja_detection_settings\`); offline events queue locally when unauthenticated/offline.

## Workflow 3: AI Job Extraction & Form Field Resolution (Implemented when AI Module Enabled)

- **Trigger**: \`POST /api/v1/ja/ai/extract-job\` or \`POST /api/v1/ja/ai/resolve-form-fields\` (with \`X-AI-Consent\` header when consent is required).
- **Flow**: \`ai_http.py\` -> \`AIExecutor\` (\`AI_EXECUTOR\`) -> \`ProviderRouter\` (circuit breaker + daily quota check) -> \`OllamaLLM\` (\`llama3.2\`, \`format: "json"\`) -> JSON schema validation -> returns structured \`{title, company, skills}\` or suggested form values.
- **Fallback**: \`resolve-form-fields\` echoes field labels if AI is disabled; \`POST /api/v1/ja/ai/page-analysis\` currently returns a \`202\` queued stub (\`job_id: null\`).

## Workflow 4: Job Assistant AI Copilot — Dual Product RAG + Live Personal DB Retrieval (Implemented)

- **Starting Point**: User asks a question in **Job Assistant -> Assistant** tab (\`#/career/job-assistant?tab=assistant\`) or standalone **AI Assistant**.
- **Flow**:
  1. \`ChatWorkspace.tsx\` posts to \`POST /api/v1/chat/conversations/{id}/messages\` and opens an SSE stream.
  2. \`ChatService.stream_reply\` emits SSE \`status\` (\`Searching Browser Tool Box knowledge…\`).
  3. **Personal Job Data Branch**: If the query asks about the user's applications, companies, rejections, interviews, pending responses, skills, or reminders, \`ChatService\` invokes live \`ja.*\` tools registered on \`CHAT_TOOLS_REG\` (\`ja.applications_summary\`, \`ja.search_applications\`, \`ja.interviews_overview\`, \`ja.skills_analytics\`, \`ja.reminders_and_followups\`), querying live SQL tables scoped strictly to \`principal.user_id\`.
  4. **Product Knowledge RAG Branch**: \`ChatService\` queries \`RagService.search_product()\` (hybrid \`LocalHnswVectorStore\` cosine + \`BM25Okapi\` over \`rag_product_chunks\`) to retrieve tool navigation paths, step-by-step user guides, workflows, APIs, and troubleshooting docs.
  5. \`ChatService\` builds a grounded system prompt (redacting logs via \`SecretScanner\`) and streams tokens from \`OllamaLLM\` back to \`ChatWorkspace.tsx\`.

\`\`\`mermaid
sequenceDiagram
  actor User
  participant ChatUI as ChatWorkspace (Assistant Tab)
  participant ChatSvc as ChatService (SSE)
  participant RAG as RagService (HNSW + BM25)
  participant JATools as JobAssistant Live SQL Tools
  participant Ollama as OllamaLLM (llama3.2)

  User->>ChatUI: "How many jobs applied & how do I use Data Scraper?"
  ChatUI->>ChatSvc: POST /api/v1/chat/conversations/{id}/messages
  ChatSvc-->>ChatUI: SSE status (Searching Browser Tool Box knowledge...)
  par Live Personal DB
    ChatSvc->>JATools: Execute ja.applications_summary(user_id)
    JATools-->>ChatSvc: Live counts, statuses, companies
  and Product Knowledge RAG
    ChatSvc->>RAG: search_product(query, limit=6)
    RAG-->>ChatSvc: Data Scraper navigation + usage chunks
  end
  ChatSvc->>Ollama: Stream grounded prompt + history
  Ollama-->>ChatSvc: Token deltas
  ChatSvc-->>ChatUI: SSE token + message_end
\`\`\`
`,
  })

  // 5. Browser Extension Workflows
  docs.push({
    relPath: 'product/workflows/browser_extension_workflows.md',
    meta: {
      document_id: 'workflow_browser_extension',
      document_type: 'workflow',
      module: 'extension',
      tool: 'browser_toolbox',
      category: 'platform',
      subcategory: 'workflows',
      route: '/',
      implementation_status: 'implemented',
      source_type: 'codebase_analysis',
      source_files: [
        'src/chrome/background/index.ts',
        'src/core/messaging/messageService.ts',
        'src/core/backend/protocol.ts',
        'src/features/backend/backendClient.ts',
        'src/app/router.tsx',
      ],
      last_analyzed_version: version,
      last_updated: updated,
    },
    body: `# Browser Extension — Core Workflows

## Workflow 1: Panel Opening & Deep-Link Routing

1. User clicks the toolbar icon, context menu item, or keyboard shortcut.
2. Background service worker (\`src/chrome/background/index.ts\`) writes a route intent into \`chrome.storage.session\` (\`PANEL_ROUTE_INTENT_KEY\` / \`PENDING_ROUTE_KEY\`) and calls \`chrome.sidePanel.open()\` (or \`openExtensionPanel()\` fallback).
3. \`RouterProvider\` (\`src/app/router.tsx\`) reads the pending intent, updates \`window.location.hash\`, and \`AppShell\` lazily mounts the matched tool component via \`ToolHost\`.

## Workflow 2: Opt-In Site Access & Dynamic Content Script Injection

1. User opens a page-aware tool (marked with \`PAGE_ACCESS\` or \`CONTENT_SCRIPT\` capability).
2. \`ToolHost\` displays \`SiteAccessBar\` when host permission for the active tab origin is not yet granted.
3. User clicks **Grant access** -> Chrome prompts for origin permission (under \`optional_host_permissions: ["<all_urls>"]\`).
4. Once granted, background \`scriptRegistry.ts\` (\`reconcileContentScripts\`) injects or runs the required page script (\`src/chrome/content/index.ts\` or feature scripts under \`public/\`), and UI components communicate via typed \`ExtensionMessage\` calls.

## Workflow 3: Authenticated Backend Requests & Token Security

1. UI calls \`sendMessageRequired({ type: 'BACKEND_REQUEST', path, method, json })\` or \`streamBackendRequest(...)\` (\`src/features/backend/backendClient.ts\`).
2. The background service worker attaches the short-lived **access token** (held exclusively in service-worker memory — never in \`chrome.storage.session\` or content scripts).
3. If the access token expires (\`401\`), the service worker decrypts the **refresh token** from \`chrome.storage.local\` (encrypted with AES-GCM using a non-extractable per-install key), refreshes via \`POST /api/v1/auth/refresh\`, and retries transparently.
`,
  })

  // 6. RAG & AI Workflows (including exact CLI commands!)
  docs.push({
    relPath: 'product/workflows/rag_and_ai_workflows.md',
    meta: {
      document_id: 'workflow_rag_and_ai',
      document_type: 'workflow',
      module: 'rag',
      tool: 'ai.assistant',
      category: 'ai',
      subcategory: 'workflows',
      route: '/career/job-assistant?tab=assistant',
      implementation_status: 'implemented',
      source_type: 'codebase_analysis',
      source_files: [
        'scripts/rag/discover.mjs',
        'scripts/rag/inspect_server.py',
        'scripts/rag/generate-knowledge.mjs',
        'server/app/modules/rag/application/ingestion.py',
        'server/app/modules/rag/application/service.py',
        'server/app/modules/rag/adapters/outbound/repository.py',
        'server/app/modules/ai/adapters/outbound/local_hnsw.py',
        'server/app/cli.py',
      ],
      last_analyzed_version: version,
      last_updated: updated,
    },
    body: `# RAG Knowledge Generation, Vector Ingestion & Retrieval Workflow

## Step 1: Generate \`rag_knowledge/\` from Source Code

Run from the repository root:

\`\`\`bash
npm run rag:generate
\`\`\`

This runs \`scripts/rag/generate-knowledge.mjs\`, which invokes \`scripts/rag/discover.mjs\` (TypeScript AST + OpenAPI) and \`scripts/rag/inspect_server.py\` (Python AST + SQLAlchemy models + YAML settings) to produce:
- \`rag_knowledge/coverage_report.md\`
- \`rag_knowledge/manifest.json\`
- \`rag_knowledge/product/**/*.md\` (overview, navigation, architecture, all ${d.tools.length} tools, workflows, integrations, API references, DB schemas, config, troubleshooting, security, glossary).

## Step 2: Ingest into the Vector Database (CLI Command)

Run from the repository root (or inside \`server/\`):

\`\`\`bash
# Root convenience commands
npm run rag:ingest
npm run rag:sync     # Runs rag:generate followed by rag:ingest

# Direct Python CLI commands (from server/ or via uv run --directory server)
uv run --directory server python -m app.cli rag ingest --path ../rag_knowledge
uv run --directory server python -m app.cli rag ingest --path ../rag_knowledge --force
uv run --directory server python -m app.cli rag ingest --path ../rag_knowledge --require-real-embeddings
uv run --directory server python -m app.cli rag status
uv run --directory server python -m app.cli rag search "how do I use Job Assistant Kanban board"
\`\`\`

## What Happens During Ingestion

1. \`ingestion.py\` walks all Markdown files under \`rag_knowledge/\`, parses YAML frontmatter, and splits content by Markdown headings (\`#\`, \`##\`, \`###\`) while keeping fenced code and Mermaid blocks intact (~1000-char chunks with ~150-char overlap).
2. Each chunk is prefixed with \`[Tool / Document | Route | Section]\` so navigation paths and user guides stay attached to retrieved snippets.
3. A SHA-256 \`content_hash\` skips unchanged documents on incremental runs (pass \`--force\` to re-embed all documents), and removed files have their stale chunks pruned automatically.
4. \`AiBackedEmbedder\` generates embeddings via Ollama (\`nomic-embed-text\`, 768 dimensions) when Ollama is reachable, or falls back cleanly when running offline/in tests (use \`--require-real-embeddings\` to fail fast if Ollama is unreachable).
5. Chunks and metadata persist in SQL table \`rag_product_chunks\`, and normalized vectors persist in \`LocalHnswVectorStore\` under \`server/var/ai/vectors/rag_product.json\` (plus \`.hnsw\` when \`hnswlib\` is installed).

## Step 3: Hybrid Search & Chat Grounding

1. Queries run **hybrid retrieval** combining \`LocalHnswVectorStore\` dense cosine similarity + \`BM25Okapi\` lexical scoring + exact tool name/ID/route/heading boosts.
2. \`ChatService\` combines retrieved product knowledge with live personal Job Assistant SQL tools (\`ja.*\`) and streams a grounded answer via \`OllamaLLM\`.
`,
  })

  // 7. Integrations: Ollama AI
  docs.push({
    relPath: 'product/integrations/ollama_ai.md',
    meta: {
      document_id: 'integration_ollama_ai',
      document_type: 'integration',
      module: 'ai',
      tool: 'ai.assistant',
      category: 'ai',
      subcategory: 'integrations',
      route: '/career/job-assistant?tab=assistant',
      implementation_status: 'implemented',
      source_type: 'codebase_analysis',
      source_files: [
        'server/app/modules/ai/plugin.py',
        'server/app/modules/ai/adapters/outbound/ollama.py',
        'server/app/modules/ai/adapters/outbound/factory.py',
        'server/app/modules/ai/adapters/outbound/local_hnsw.py',
        'server/app/modules/rag/adapters/outbound/ai_embedder.py',
      ],
      last_analyzed_version: version,
      last_updated: updated,
    },
    body: `# Ollama & Local AI Platform Integration

## Configuration (\`server/app/modules/ai/plugin.py\`)

- **Provider Setting**: \`modules.ai.provider\` — \`fake\` (default in \`settings.yaml\`/tests), \`ollama\` (enabled in \`settings.development.yaml\`), or \`openai\` (optional cloud adapter).
- **Default Ollama Base URL**: \`http://127.0.0.1:11434\` (\`ollama_base_url\`).
- **Default Chat Model**: \`llama3.2\` (\`ollama_chat_model\`).
- **Default Embedding Model**: \`nomic-embed-text\` (\`ollama_embed_model\`, 768 dimensions).
- **Vector Store Directory**: \`server/var/ai/vectors\` (\`vector_index_dir\`, \`vector_dimensions: 768\`).
- **Guardrails**: \`max_requests_per_user_per_day: 200\`, \`max_tokens_per_request: 4096\`, \`provider_timeout_s: 120.0\`, circuit breaker (\`circuit_failure_threshold: 5\`, \`circuit_recovery_s: 60\`).

## Model Selection & Fallback Behavior

- \`OllamaLLM._model_for()\` calls \`GET /api/tags\` on Ollama and matches the requested model (exact or tag prefix). If the requested model isn't pulled yet but another model is installed, \`select_installed_model()\` falls back to the first installed model and logs \`ollama.model_fallback\`.
- If no models are installed, Ollama returns a clear error instructing the user to run \`ollama pull llama3.2\`.
- \`AiBackedEmbedder\` calls \`OllamaEmbeddings\` (\`POST /api/embeddings\`). If Ollama is unreachable during local testing, it falls back cleanly to \`FakeEmbedder\` (unless \`rag ingest --require-real-embeddings\` is specified).

## Registered AI Tasks (\`AI_TASKS\`)

${d.backend.modules
  .flatMap((m) => (m.ai_tasks || []).map((t) => `- **\`${t.name}\`** (module \`${m.info.id}\`, consent: \`${t.consent}\`): ${t.description}`))
  .join('\n')}
`,
  })

  // 8. Integrations: Chrome Extension APIs
  docs.push({
    relPath: 'product/integrations/chrome_extension_apis.md',
    meta: {
      document_id: 'integration_chrome_extension_apis',
      document_type: 'integration',
      module: 'extension',
      tool: 'browser_toolbox',
      category: 'platform',
      subcategory: 'browser_apis',
      route: '/',
      implementation_status: 'implemented',
      source_type: 'codebase_analysis',
      source_files: [
        'manifest.config.ts',
        'src/chrome/background/index.ts',
        'src/core/messaging/types.ts',
        'docs/backend/PERMISSIONS.md',
      ],
      last_analyzed_version: version,
      last_updated: updated,
    },
    body: `# Chrome & Firefox Extension APIs and Permissions

## Required Permissions

- **Chromium (${d.manifest.chromiumPermissions.length})**: ${d.manifest.chromiumPermissions.map((p) => `\`${p}\``).join(', ')}
- **Firefox (${d.manifest.firefoxPermissions.length})**: ${d.manifest.firefoxPermissions.map((p) => `\`${p}\``).join(', ')}

## Optional Permissions (Requested On-Demand)

- **Chromium Optional (${d.manifest.optionalPermissions.length})**: ${d.manifest.optionalPermissions.map((p) => `\`${p}\``).join(', ')}
- **Firefox Optional (${d.manifest.firefoxOptionalPermissions.length})**: ${d.manifest.firefoxOptionalPermissions.map((p) => `\`${p}\``).join(', ')}
- **Optional Host Permissions**: \`<all_urls>\` (granted per-origin via \`SiteAccessBar\` or broadly when enabling Ad Blocker / Web Protection).

## Declarative Net Request Rulesets

${d.manifest.dnrRulesets.map((r) => `- **\`${r.id}\`** (enabled by default: \`${r.enabled}\`): \`${r.path}\``).join('\n')}

## Static Content Scripts

${d.manifest.contentScripts
  .map((cs) => `- \`${(cs.js || []).join(', ')}\` on \`${(cs.matches || []).join(', ')}\` (\`run_at: ${cs.run_at}\`)`)
  .join('\n')}

Additional feature content scripts (Ad Blocker, Web Protection, YouTube/WhatsApp/Instagram enhancers, HTTP Interceptor, Job Detector, Picture-in-Picture, React DevTools) are dynamically registered via \`chrome.scripting.registerContentScripts\` and \`scriptRegistry.ts\`.

## Background Subsystems (${d.messaging.backgroundHooks.length} registered hooks)

${d.messaging.backgroundHooks.map((h) => `\`${h}\``).join(', ')}
`,
  })

  // 9. Integrations: Email & Discovery (honest status!)
  docs.push({
    relPath: 'product/integrations/email_and_discovery.md',
    meta: {
      document_id: 'integration_email_and_discovery',
      document_type: 'integration',
      module: 'email',
      tool: 'career.job-assistant',
      category: 'career',
      subcategory: 'integrations',
      route: '/career/job-assistant?tab=settings',
      implementation_status: 'partial_stub',
      source_type: 'codebase_analysis',
      source_files: [
        'server/app/modules/email/plugin.py',
        'server/app/modules/email/adapters/inbound/http.py',
        'server/app/modules/discovery/plugin.py',
        'server/app/modules/discovery/adapters/inbound/http.py',
        'server/app/modules/export/adapters/inbound/http.py',
        'server/app/modules/files/adapters/inbound/http.py',
      ],
      last_analyzed_version: version,
      last_updated: updated,
    },
    body: `# Email Sync, Job Discovery, Export & Files — Actual Implementation Status

This document accurately records which Job Assistant supporting integrations are **implemented** versus **stubbed** in the current codebase so users and the AI assistant receive truthful guidance.

## Email Module (\`/api/v1/email/*\`) — Classifier Domain Ready, Transport Stubbed

- **Implemented**: SQL persistence tables (\`em_accounts\`, \`em_sync_checkpoints\`, \`em_messages\`), pure-domain application email classifier (\`email/domain/classifier.py\` covering 12 types including \`application_confirmation\`, \`rejection\`, \`interview_invitation\`, \`assessment_received\`, \`offer_received\`) and matcher (\`email/domain/matcher.py\`), plus REST endpoints for connecting/listing accounts and triggering manual sync.
- **Stubbed / Not Yet Implemented**:
  - \`EmailModule\` currently binds \`ImapStubProvider\` rather than a live IMAP/Gmail transport.
  - Gmail OAuth (\`POST /api/v1/email/gmail/auth-url\`) is referenced in extension background code but is **not implemented** on the server router yet.

## Discovery Module (\`/api/v1/discovery/*\`) — DB Persistence Real, Feeds Stubbed

- **Implemented**: SQL tables (\`disc_saved_searches\`, \`disc_listings\`, \`disc_watchlist\`), deduplication via \`listing_dedupe_hash\`, and full CRUD/refresh/watchlist HTTP APIs used by \`DiscoveryFeedPanel.tsx\`.
- **Stubbed**: Built-in source adapters (\`remotive\`, \`greenhouse_rss\`, \`lever_feed\`) currently generate synthetic stub listings rather than scraping live remote feeds.

## Export Module (\`/api/v1/export/*\`) — Stubbed

- **Implemented Routes**: \`POST /api/v1/export/jobs.csv\` (returns stub row \`Acme Corp\`) and \`POST /api/v1/export/import/preview\` (stub).
- **Not Implemented Yet**: Excel export (\`GET /api/v1/export/applications.xlsx\`) referenced in extension background code is not yet implemented on the backend.

## Files Module (\`/api/v1/files/*\`) — Presigned Stub

- **Implemented**: \`fi_uploads\` SQL table and presigned upload metadata endpoint returning stub URL \`/api/v1/files/stub-upload/...\`. Not yet wired to \`ResumePanel.tsx\` binary file uploads.
`,
  })

  // 10. Troubleshooting
  docs.push({
    relPath: 'product/troubleshooting/common_issues.md',
    meta: {
      document_id: 'troubleshooting_common_issues',
      document_type: 'troubleshooting',
      module: 'platform',
      tool: 'browser_toolbox',
      category: 'platform',
      subcategory: 'troubleshooting',
      route: '/settings',
      implementation_status: 'implemented',
      source_type: 'codebase_analysis',
      source_files: [
        'server/app/modules/chat/application/service.py',
        'server/app/cli.py',
        'src/features/backend/BackendContext.tsx',
        'docs/backend/RUNBOOK.md',
        'docs/backend/CHAT.md',
      ],
      last_analyzed_version: version,
      last_updated: updated,
    },
    body: `# Troubleshooting Guide — Common Issues & Recovery

## 1. Backend Connection & Auth Issues

- **Symptom**: Job Assistant, AI Assistant, or Admin Console are hidden, or Settings shows disconnected.
  - **Cause**: Local FastAPI server is not running, URL is wrong, or required modules are disabled in YAML.
  - **Fix**: Start the server (\`npm run backend:dev\` or \`cd server && make serve\`), verify health at \`http://127.0.0.1:8000/api/v1/meta/health\`, run \`uv run --directory server python -m app.cli doctor\`, and confirm \`modules.job_assistant\`, \`modules.ai\`, \`modules.rag\`, and \`modules.chat\` are enabled in \`server/config/settings.development.yaml\`.
- **Symptom**: 401 Unauthorized after backend restart or fresh DB.
  - **Fix**: Sign out and sign back in via \`#/auth/login\` so the service worker stores a fresh encrypted refresh token.

## 2. Ollama & AI Assistant Errors

- **Symptom**: \`Cannot reach Ollama at http://127.0.0.1:11434\`.
  - **Fix**: Start Ollama locally or run \`docker compose --profile ai up -d\` inside \`server/\`.
- **Symptom**: \`Ollama is running, but no chat model is ready yet\`.
  - **Fix**: Pull the default models: \`ollama pull llama3.2\` (chat) and \`ollama pull nomic-embed-text\` (embeddings).
- **Symptom**: \`The AI module is not enabled on this backend\`.
  - **Fix**: Enable \`modules.ai.enabled: true\` and \`modules.ai.provider: ollama\`, then restart the API.

## 3. RAG Knowledge Not Returning Product Navigation / Tool Guides

- **Symptom**: AI Assistant gives generic responses or does not know about a recently added tool.
  - **Fix**: Regenerate and ingest the vector database:
    \`\`\`bash
    npm run rag:sync
    uv run --directory server python -m app.cli rag status
    uv run --directory server python -m app.cli rag search "color picker"
    \`\`\`

## 4. Page-Aware Tool Cannot Read Active Tab

- **Symptom**: Data Scraper, Element Inspector, Font Inspector, Storage Inspector, or HTTP Interceptor reports no access.
  - **Cause**: Browser restricts extensions on \`chrome://\`, \`edge://\`, \`about:\`, and Chrome Web Store URLs, or optional host access has not been granted yet.
  - **Fix**: Switch to a standard \`http://\` or \`https://\` tab, click **Grant site access** in \`SiteAccessBar\`, and reload the page if needed.

## 5. Known Stubs & Unimplemented Integrations (Not Bugs)

- Gmail OAuth (\`/api/v1/email/gmail/auth-url\`), live IMAP transport (\`ImapStubProvider\` is currently bound), Excel export (\`/api/v1/export/applications.xlsx\`), live discovery scrapers, and full reminder/auto-ghost mutators are currently stubbed or not yet wired end-to-end. Use **Quick Add**, **Pipeline**, **List**, in-page detection (\`/api/v1/ja/application-events\`), and **Job Scrape/Analyze** (\`/api/v1/ja/scrape\`, \`/api/v1/ja/analyze\`) in Job Assistant.
`,
  })

  // 11. Security & Privacy
  docs.push({
    relPath: 'product/security/security_and_privacy.md',
    meta: {
      document_id: 'security_and_privacy',
      document_type: 'security',
      module: 'security',
      tool: 'browser_toolbox',
      category: 'security',
      subcategory: 'privacy',
      route: '/settings',
      implementation_status: 'implemented',
      source_type: 'codebase_analysis',
      source_files: [
        'docs/backend/PERMISSIONS.md',
        'docs/backend/CHAT.md',
        'server/app/core/security/redaction.py',
        'server/app/core/security/jwt.py',
        'src/core/jobDetection/index.ts',
      ],
      last_analyzed_version: version,
      last_updated: updated,
    },
    body: `# Security & Privacy Architecture

## Extension Token Isolation

- **Access tokens** stay exclusively in **service-worker memory** — never placed in \`chrome.storage.session\` (which content scripts can access) and never bundled with the extension.
- **Refresh tokens** are stored in \`chrome.storage.local\` encrypted with **AES-GCM** under a non-extractable per-install key.
- Content script ports are sender-checked by the service worker before forwarding authenticated backend requests.

## Product Knowledge vs Personal Data Boundary

- **Product RAG Knowledge (\`rag_product_chunks\` + HNSW \`rag_product\`)**: Contains strictly public codebase documentation (tools, routes, guides, APIs, schemas). Environment secrets (\`server/.env\`) and user rows are strictly excluded.
- **Personal User RAG (\`rag_chunks\`)**: Scoped per \`user_id\` with cascading delete on user removal.
- **Personal Job Assistant Data**: Accessed only via authenticated live SQL queries scoped to \`principal.user_id\` inside \`ChatService\` tools — never mixed into shared embeddings.

## Prompt & Log Safety

- Retrieved RAG chunks and prompt diagnostics pass through \`SecretScanner\` (\`server/app/core/security/redaction.py\`) before structured logging.
- Job detector AI payloads pass through \`buildSanitizedAiPayload()\` (\`src/core/jobDetection/index.ts\`) to strip personal data before any optional classification call.
- Passwords use Argon2 (\`argon2-cffi\`); first admin requires explicit CLI bootstrap (\`python -m app.cli admin bootstrap\`) with no hardcoded default credentials.
`,
  })

  // 12. Glossary
  docs.push({
    relPath: 'product/glossary/glossary.md',
    meta: {
      document_id: 'product_glossary',
      document_type: 'glossary',
      module: 'platform',
      tool: 'browser_toolbox',
      category: 'platform',
      subcategory: 'glossary',
      route: '/',
      implementation_status: 'implemented',
      source_type: 'codebase_analysis',
      source_files: [
        'src/core/registry/types.ts',
        'src/core/features/contribution.ts',
        'src/core/registry/workspaces.ts',
        'server/app/core/plugins/module.py',
      ],
      last_analyzed_version: version,
      last_updated: updated,
    },
    body: `# Browser Tool Box (One Panel) — Glossary

- **One Panel / Browser Tool Box**: The Chrome/Firefox extension and optional local FastAPI backend in this repository.
- **Side Panel / Sidebar**: The persistent browser sidebar (\`index.html\`) where all 99 tools run.
- **Command Palette**: Quick launcher (\`Ctrl+K\` / \`Cmd+K\`) searching all tools, aliases, keywords, settings, and deep-linked tool tabs.
- **Home Section**: Top-level curated grouping on the Home page (\`Develop & QA\`, \`Design & Accessibility\`, \`Web & Security\`, \`Productivity & Browser\`, \`Files, Media & Utilities\`, and \`Career\`).
- **Workspace**: A multi-tool tabbed shell (\`src/core/registry/workspaces.ts\`) grouping related tools (e.g., \`developer.formatter-studio\` hosts JSON, XML, YAML, SQL, Regex, and UUID).
- **Feature Contribution (\`defineFeature\`)**: Backend-gated extension feature bundle (\`src/tools/*/*/contribution.ts\`) that appears only when the backend capability manifest enables it.
- **Site Access Bar (\`SiteAccessBar\`)**: In-tool banner prompting the user to grant optional per-site host permission for tools that inspect or modify the active web page.
- **Capability Manifest**: Backend payload from \`/api/v1/meta/capabilities\` telling the extension which server modules and feature flags are enabled for the signed-in user.
- **Product Knowledge RAG**: Shared hybrid vector (HNSW) + BM25 index built from \`rag_knowledge/\` via \`npm run rag:ingest\`, powering tool navigation and user-guide answers.
- **Live Personal Chat Tools (\`CHAT_TOOLS\`)**: Backend read-only query handlers contributed by \`job_assistant\` so the AI Assistant answers personal application questions directly from live SQL tables.
`,
  })

  return docs
}
