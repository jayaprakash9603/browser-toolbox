---
document_id: workflow_job_assistant
document_type: workflow
module: job_assistant
tool: career.job-assistant
category: career
subcategory: workflows
route: /career/job-assistant
implementation_status: implemented_with_partial_integrations
source_type: codebase_analysis
source_files:
  - src/tools/career/job-assistant/Tool.tsx
  - src/tools/career/job-assistant/KanbanBoard.tsx
  - src/tools/career/job-assistant/QuickAddJobForm.tsx
  - src/core/jobDetection/index.ts
  - src/chrome/content/jobDetector/index.ts
  - src/chrome/background/jobAssistant/detectorCoordinator.ts
  - server/app/modules/job_assistant/application/service.py
  - server/app/modules/job_assistant/adapters/inbound/http.py
  - server/app/modules/job_assistant/adapters/inbound/ai_http.py
  - server/app/modules/chat/application/service.py
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Job Assistant — End-to-End Workflows

## Workflow 1: Quick Add Job & Track on Kanban Board (Implemented)

- **Starting Point**: `#/career/job-assistant?tab=pipeline` or `?tab=list`.
- **User Action**: Submit `QuickAddJobForm` (title, company, URL, location), then drag the resulting card across Kanban columns in `KanbanBoard.tsx` or click **Undo** in `ApplicationDetailDrawer.tsx`.
- **Execution Flow**:
  1. `QuickAddJobForm` validates input and calls `useCreateJob` / `useCreateApplication` in `src/tools/career/job-assistant/api.ts`.
  2. Extension service worker forwards `BACKEND_REQUEST` with bearer JWT to `POST /api/v1/ja/jobs` and `POST /api/v1/ja/applications`.
  3. `JobAssistantService` persists rows into `ja_jobs` and `ja_applications` (default status `saved`).
  4. Dragging a card triggers `POST /api/v1/ja/applications/{id}/transition`, validates status transition via `domain/applications.py`, writes a `status_change` record in `ja_application_events`, and emits domain event `job_assistant.application.status_changed`.
  5. Clicking **Undo** calls `POST /api/v1/ja/applications/{id}/undo`, restoring the previous status from `ja_application_events`.

```mermaid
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
```

## Workflow 2: In-Page Job Portal Detection, Confidence Scoring & Review Queue (Implemented)

- **Starting Point**: User visits a job posting or application form in a normal browser tab.
- **End-to-End Pipeline**:
  1. `detectorCoordinator.ts` injects `job-detector/scripts/detector.js` (`src/chrome/content/jobDetector/index.ts`, `allFrames: true`).
  2. `analyzeDocument()` (`src/core/jobDetection/index.ts`) runs portal URL classification (`portals.ts`), JSON-LD JobPosting parsing (`structuredData.ts`), DOM form & resume-upload inspection (`domAnalyzer.ts`), submission confirmation detection (`submissionDetector.ts`), weighted confidence scoring (`scoring.ts`), and state transitions (`stateMachine.ts`).
  3. `indicator.ts` renders an in-page floating status indicator and prompts on weak signals.
  4. `buildSanitizedAiPayload()` scrubs personal PII before sending optional AI classification to `POST /api/v1/ja/detect` (`JobIntelligenceService.classify_page` -> Ollama task `job_assistant.classify_page` or deterministic fallback).
  5. Browser events are posted to `POST /api/v1/ja/application-events` (`JobIntelligenceService.ingest_browser_event`), which runs URL/company/title deduplication (`domain/dedupe.py`) and confidence decisions (`domain/confidence.py`) to auto-create/update applications or enqueue pending items in `ja_capture_candidates` (`GET /api/v1/ja/review-queue` & `POST /api/v1/ja/review-queue/{candidate_id}/resolve`), and triggers background `job_assistant.job.enrich` (`SafeHttpJobScraper` + Ollama `job_assistant.summarize_job`) plus user RAG indexing (`ja.jobs`, `ja.applications`, `ja.companies`).
  6. Detection settings sync via `GET/PATCH /api/v1/ja/detection-settings` (`ja_detection_settings`); offline events queue locally when unauthenticated/offline.

## Workflow 3: AI Job Extraction & Form Field Resolution (Implemented when AI Module Enabled)

- **Trigger**: `POST /api/v1/ja/ai/extract-job` or `POST /api/v1/ja/ai/resolve-form-fields` (with `X-AI-Consent` header when consent is required).
- **Flow**: `ai_http.py` -> `AIExecutor` (`AI_EXECUTOR`) -> `ProviderRouter` (circuit breaker + daily quota check) -> `OllamaLLM` (`llama3.2`, `format: "json"`) -> JSON schema validation -> returns structured `{title, company, skills}` or suggested form values.
- **Fallback**: `resolve-form-fields` echoes field labels if AI is disabled; `POST /api/v1/ja/ai/page-analysis` currently returns a `202` queued stub (`job_id: null`).

## Workflow 4: Job Assistant AI Copilot — Dual Product RAG + Live Personal DB Retrieval (Implemented)

- **Starting Point**: User asks a question in **Job Assistant -> Assistant** tab (`#/career/job-assistant?tab=assistant`) or standalone **AI Assistant**.
- **Flow**:
  1. `ChatWorkspace.tsx` posts to `POST /api/v1/chat/conversations/{id}/messages` and opens an SSE stream.
  2. `ChatService.stream_reply` emits SSE `status` (`Searching Browser Tool Box knowledge…`).
  3. **Personal Job Data Branch**: If the query asks about the user's applications, companies, rejections, interviews, pending responses, skills, or reminders, `ChatService` invokes live `ja.*` tools registered on `CHAT_TOOLS_REG` (`ja.applications_summary`, `ja.search_applications`, `ja.interviews_overview`, `ja.skills_analytics`, `ja.reminders_and_followups`), querying live SQL tables scoped strictly to `principal.user_id`.
  4. **Product Knowledge RAG Branch**: `ChatService` queries `RagService.search_product()` (hybrid `LocalHnswVectorStore` cosine + `BM25Okapi` over `rag_product_chunks`) to retrieve tool navigation paths, step-by-step user guides, workflows, APIs, and troubleshooting docs.
  5. `ChatService` builds a grounded system prompt (redacting logs via `SecretScanner`) and streams tokens from `OllamaLLM` back to `ChatWorkspace.tsx`.

```mermaid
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
```
