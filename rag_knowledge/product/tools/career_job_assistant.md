---
document_id: tool_career_job_assistant
document_type: tool_documentation
module: job_assistant
tool: career.job-assistant
tool_name: Job Assistant
category: career
subcategory: career
route: /career/job-assistant
implementation_status: implemented_with_partial_integrations
source_type: codebase_analysis
source_files:
  - src/tools/career/job-assistant/contribution.ts
  - src/tools/career/job-assistant/Tool.tsx
  - src/tools/career/job-assistant/ApplicationDetailDrawer.tsx
  - src/tools/career/job-assistant/ApplicationListView.tsx
  - src/tools/career/job-assistant/KanbanBoard.tsx
  - src/tools/career/job-assistant/ProfilePanel.tsx
  - src/tools/career/job-assistant/QuickAddJobForm.tsx
  - src/tools/career/job-assistant/ResumePanel.tsx
  - src/tools/career/job-assistant/ReviewQueuePanel.tsx
  - src/tools/career/job-assistant/SettingsPanel.tsx
  - src/tools/career/job-assistant/api.ts
  - src/tools/career/job-assistant/autofillSyncLedger.ts
  - src/tools/career/job-assistant/capture/extractors/generic.ts
  - src/tools/career/job-assistant/capture/extractors/index.ts
  - src/chrome/background/jobAssistant/detectorCoordinator.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Job Assistant (`career.job-assistant`)

## Tool Identity
- **Tool ID**: `career.job-assistant`
- **Tool Name**: Job Assistant
- **Category**: Career (`career`)
- **Home Workbench (UI label on `#/`)**: **Productivity** (`productivity`) — **Career** section when backend Job Assistant is enabled
- **Route**: `#/career/job-assistant`
- **Availability**: Requires connected local/self-hosted FastAPI backend (auth: `authenticated`), capability `job_assistant.applications`.
- **Implementation Status**: `implemented_with_partial_integrations`
- **Frontend Entry File**: `src/tools/career/job-assistant/Tool.tsx`
- **Backend Module**: `job_assistant` (`/api/v1/ja`)
- **Search Keywords & Aliases**: jobs, applications, career, kanban, resume

## What It Does & Functionality
Centralized job search workspace inside One Panel for tracking job applications on a Kanban board and list view, browsing discovery feeds, viewing pipeline insights, managing resumes and profile autofill memory, and chatting with the local AI Assistant.

**Problem Solved**: Replaces scattered spreadsheets and tabs during a job search by combining manual application tracking, in-page job portal detection, local AI assistance, and pipeline analytics inside the browser side panel.

### Key Capabilities
- **Kanban Pipeline & List Views**: Drag-and-drop transitions via `@dnd-kit` calling `POST /api/v1/ja/applications/{id}/transition` with full undo history via `POST /api/v1/ja/applications/{id}/undo` backed by `ja_application_events`.
- **Job Portal Detection & Intelligence Pipeline (`src/core/jobDetection/`, `detectorCoordinator.ts`, `JobIntelligenceService`)**: Client-side portal URL matching (`portals.ts`), JSON-LD structured data parsing (`structuredData.ts`), DOM form & resume-upload inspection (`domAnalyzer.ts`), submission confirmation detection (`submissionDetector.ts`), weighted confidence scoring (`scoring.ts`), state machine (`stateMachine.ts`), floating in-page indicator (`indicator.ts`), and privacy-scrubbed payload builder (`buildSanitizedAiPayload`). Connected to backend `POST /api/v1/ja/detect`, `POST /api/v1/ja/application-events`, `GET/PATCH /api/v1/ja/detection-settings`, and `GET/POST /api/v1/ja/review-queue`.
- **Job Scraping, Deduplication & Ollama Analysis**: Backend `SafeHttpJobScraper` (`POST /api/v1/ja/scrape`), URL/title/company deduplication (`domain/dedupe.py`), Ollama job description summarization (`POST /api/v1/ja/analyze` via `job_assistant.summarize_job`), structured extraction (`POST /api/v1/ja/ai/extract-job`), form field resolution (`POST /api/v1/ja/ai/resolve-form-fields`), and analytics (`GET /api/v1/ja/analytics`).
- **Background Enrichment & Rollups**: Active tasks `job_assistant.job.enrich`, `job_assistant.ai.retry_pending` (every 20m), and `job_assistant.dashboard.rollup` (daily 02:00) populate `ja_stats_daily` and user RAG sources (`ja.jobs`, `ja.applications`, `ja.companies`).
- **ATS Keywords Endpoint**: Backend exposes `POST /api/v1/ja/ai/ats-keywords/stream` (SSE heuristic keyword extractor, consent-required). Note: `AtsKeywordsPanel.tsx` exists in the repo but is not currently mounted in `Tool.tsx`.
- **Embedded AI Assistant Tab**: Uses shared `ChatWorkspace` connected to `/api/v1/chat/*`, grounded in both the Browser Tool Box product RAG index and live personal SQL queries (`ja_applications`, `ja_jobs`, `ja_companies`, `ja_interviews`, `ja_tasks_reminders`).
- **Autofill Sync Ledger (`autofillSyncLedger.ts`)**: Keeps a Job Assistant-owned ledger (`tbx.jobAssistant.autofillSync`) separate from Form Autofill so user-edited autofill values are never overwritten.

- **Sub-Views / Tabs (15)**: Match & ATS Analysis (`comparison`), Job Description (`description`), Provenance & Criteria (`provenance`), Discover ( ) (`discover`), Profiles & Keywords (`profiles`), Companies & Sources (`sources`), History & Compare (`history`), Pipeline (`pipeline`), List (`list`), Review (`review`), Discovery (`discovery`), Insights (`dashboard`), Assistant (`assistant`), Profile (`profile`), Settings (`settings`)
- **Supported Formats & Outputs**: JSON, Markdown, Excel (XLSX), CSS, PDF
- **Supported Websites / Targets**: LinkedIn (linkedin.com)
- **Extension Capabilities**: `SIDE_PANEL`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open One Panel by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).
2. Locate **Job Assistant** under the **Career** Home section (or open the Command Palette with `Ctrl+K` / `Cmd+K` and search `Job Assistant` / `kanban` / `applications`, or navigate directly to `#/career/job-assistant`).
3. Prerequisites: Job Assistant requires a running local/configured backend with `modules.job_assistant.enabled: true` and an authenticated user session (`AuthGate` prompts you to sign in or register if not authenticated; check backend connection in Settings -> Backend).
4. Use the 7 top tabs to switch surfaces: **Pipeline** (`?tab=pipeline`), **List** (`?tab=list`), **Discovery** (`?tab=discovery`), **Insights** (`?tab=dashboard`), **Assistant** (`?tab=assistant`), **Profile** (`?tab=profile`), and **Settings** (`?tab=settings`).
5. Add a job manually using the **Quick Add** bar at the bottom of the **Pipeline** or **List** tabs: enter title, company, and optional URL/location, and submit to create a job and optionally a `saved` application.
6. Update application stages on the **Pipeline** Kanban board by dragging cards across columns (`Saved`, `Applied`, `Interview`, `Offer`, `Closed` — note that intermediate statuses like `screening` and `assessment` map into the Kanban columns via `statusColumns.ts`). Click any card or list row to open the **Application Detail Drawer** and use **Undo** to revert the most recent status transition.
7. Open the **Insights** tab to view live counts by status and pipeline KPIs from `GET /api/v1/ja/dashboard/overview`.
8. Open the **Assistant** tab (`#/career/job-assistant?tab=assistant`) to ask questions about your live job applications (counts, company statuses, rejections, interviews, skills, reminders) OR ask for navigation and step-by-step user guides for any tool in Browser Tool Box.
9. Open the **Profile** tab to inspect read-only autofill memory (`GET /api/v1/ja/profile/autofill-memory`) and manage text-based resume records (`ResumePanel`).
10. Open the **Settings** tab to configure email connection placeholders or job detection preferences.

## Frontend Implementation
- **Files in Tool Directory (33, ~9667 LOC)**: `src/tools/career/job-assistant/ApplicationDetailDrawer.tsx`, `src/tools/career/job-assistant/ApplicationListView.tsx`, `src/tools/career/job-assistant/KanbanBoard.tsx`, `src/tools/career/job-assistant/ProfilePanel.tsx`, `src/tools/career/job-assistant/QuickAddJobForm.tsx`, `src/tools/career/job-assistant/ResumePanel.tsx`, `src/tools/career/job-assistant/ReviewQueuePanel.tsx`, `src/tools/career/job-assistant/SettingsPanel.tsx`, `src/tools/career/job-assistant/Tool.tsx`, `src/tools/career/job-assistant/api.ts`, `src/tools/career/job-assistant/autofillSyncLedger.ts`, `src/tools/career/job-assistant/capture/extractors/generic.ts`, `src/tools/career/job-assistant/capture/extractors/index.ts`, `src/tools/career/job-assistant/contribution.ts`, `src/tools/career/job-assistant/dashboard/DashboardPanel.tsx` (+18 more)
- **UI Sections / Headings**: Personal Notes, Job Details, Application & Detection Confidence, AI Job Analysis, Linked Email Updates ( ), Activity Timeline, Pipeline Stage Funnel, Applications by Portal, Daily Application Trend ( ), Upcoming Interviews ( ), Pending Assessments ( ), Recent Applications, Auto-Discover Company Career Page / ATS Board, Add Direct ATS Board or Career URL, Watched Companies ( ), Search Profile & Recurring Schedule
- **Primary Actions / Buttons**: Save notes, Undo, Scrape page, Re-analyze, Delete application, Discover & Add to Watchlist, Add to Watchlist, Open Tracked Application, Tailor Resume, Track, Mark Applied, Verify URL, Unsave job, Dismiss job
- **Inputs / Form Controls**: Add interview prep notes, recruiter name, follow-up dates…, Filter by role, company, portal…, Company name (e.g. Stripe), Website or careers URL (e.g. https://stripe.com/jobs), Company, Acme Corp, ATS Provider, Board Token / Slug, e.g. stripe, Careers URL (optional)
- **Dialogs / Drawers**: AI Resume Tailoring Assistant
- **UI Patterns Detected**: search/filter, sorting, Recharts visualizations, drag-and-drop (@dnd-kit), loading state, empty state, error state
- **Core Dependencies**: `@/core/backend`, `@/core/features/contribution`, `@/core/form-memory/model`, `@/core/jobDetection`, `@/core/messaging`, `@/core/registry`
- **Feature Dependencies**: `@/features/ai-chat/ChatWorkspace`, `@/features/backend/AuthGate`, `@/features/backend/BackendContext`, `@/features/backend/backendClient`

## Backend & Extension Messaging
- **Extension Messages Dispatched**: `GET_READABLE_TEXT`, `JOB_ASSISTANT_EXPORT_EXCEL`, `JOB_ASSISTANT_GMAIL_CONNECT`, `JOB_DETECTOR_GET_SETTINGS`, `JOB_DETECTOR_GET_TAB_CONTEXT`, `JOB_DETECTOR_UPDATE_SETTINGS`
- **Background / Content Handlers**: `src/chrome/background/jobAssistant/detectorCoordinator.ts`
- **Backend Endpoints (85 in OpenAPI for `job_assistant`)**:
  - `GET /api/v1/ja/profile/autofill-memory` (authenticated, op: `jaGetAutofillMemory`)
  - `GET /api/v1/ja/dashboard/overview` (authenticated, op: `jaDashboardOverview`)
  - `GET /api/v1/ja/jobs` (authenticated, op: `jaListJobs`)
  - `POST /api/v1/ja/jobs` (authenticated, op: `jaCreateJob`)
  - `GET /api/v1/ja/applications` (authenticated, op: `jaListApplications`)
  - `POST /api/v1/ja/applications` (authenticated, op: `jaCreateApplication`)
  - `POST /api/v1/ja/applications/{application_id}/transition` (authenticated, op: `jaTransitionApplication`)
  - `POST /api/v1/ja/applications/{application_id}/undo` (authenticated, op: `jaUndoApplicationTransition`)
  - `GET /api/v1/ja/companies` (authenticated, op: `jaListCompanies`)
  - `POST /api/v1/ja/companies` (authenticated, op: `jaCreateCompanies`)
  - `GET /api/v1/ja/companies/{entity_id}` (authenticated, op: `jaGetCompanies`)
  - `PATCH /api/v1/ja/companies/{entity_id}` (authenticated, op: `jaUpdateCompanies`)
  - `DELETE /api/v1/ja/companies/{entity_id}` (authenticated, op: `jaDeleteCompanies`)
  - `GET /api/v1/ja/resumes` (authenticated, op: `jaListResumes`)
  - `POST /api/v1/ja/resumes` (authenticated, op: `jaCreateResumes`)
  - `GET /api/v1/ja/resumes/{entity_id}` (authenticated, op: `jaGetResumes`)
  - `PATCH /api/v1/ja/resumes/{entity_id}` (authenticated, op: `jaUpdateResumes`)
  - `DELETE /api/v1/ja/resumes/{entity_id}` (authenticated, op: `jaDeleteResumes`)
  - `GET /api/v1/ja/answers` (authenticated, op: `jaListAnswers`)
  - `POST /api/v1/ja/answers` (authenticated, op: `jaCreateAnswers`)
  - See full reference in `product/api_reference/job_assistant_api.md`.

## Data & Storage
- **Local Extension Storage Keys**: `tbx.jobAssistant.autofillSync`
- **Backend Database Tables (24)**: `ja_profiles`, `ja_profile_experiences`, `ja_profile_educations`, `ja_profile_skills`, `ja_resumes`, `ja_resume_versions`, `ja_job_match_analyses`, `ja_ats_analyses`, `ja_resume_improvements`, `ja_answer_bank`, `ja_companies`, `ja_jobs`, `ja_applications`, `ja_application_events`, `ja_contacts`, `ja_application_contacts`, `ja_interviews`, `ja_tasks_reminders`, `ja_capture_candidates`, `ja_application_form_snapshots`, `ja_documents`, `ja_stats_daily`, `ja_detection_settings`, `ja_browser_events`

## Permissions, Integrations & Limitations

### Known Limitations & Implementation Status
- **Email mailbox transport & Gmail OAuth**: `server/app/modules/email/` includes pure-domain email classification (`classifier.py` with 12 application email types) and matching (`matcher.py`), but `EmailModule` currently binds `ImapStubProvider` and does not expose `POST /api/v1/email/gmail/auth-url` yet.
- **Excel export not implemented yet**: Background handler references `GET /api/v1/export/applications.xlsx`, which does not exist yet; `server/app/modules/export/` currently only exposes stub endpoints (`POST /api/v1/export/jobs.csv` and `POST /api/v1/export/import/preview`).
- **Discovery feeds use stub sources**: `server/app/modules/discovery/` persists saved searches, watchlists, and listings in SQL with deduplication, but the built-in sources (`remotive`, `greenhouse_rss`, `lever_feed`) currently return synthetic stub listings rather than live remote scraping.
- **Partial scheduled jobs**: `job_assistant.job.enrich`, `ai.retry_pending`, and `dashboard.rollup` run real logic, while `job_assistant.reminders.due` and `job_assistant.applications.auto_ghost` currently log `status="checked"` without mutating reminders/statuses.
- **Profile editing & resume file upload**: `ProfilePanel` is currently read-only (`GET /api/v1/ja/profile/autofill-memory`, no profile `PATCH` endpoint), and `ResumePanel` creates text-summary records rather than binary file uploads (`ja_resumes.file_id` is not wired from the UI).
- **Unmounted UI helpers**: `AtsKeywordsPanel.tsx` and `capture/extractors/generic.ts` are not mounted in `JobAssistantTool` yet.

## Troubleshooting
- **Job Assistant does not appear in One Panel**: Verify `VITE_FEATURE_JOB_ASSISTANT` is not set to `false`, confirm the backend is reachable in Settings -> Backend, sign in, and ensure `modules.job_assistant.enabled: true` is active in `server/config/settings.development.yaml` (it defaults to `false` in `settings.yaml`).
- **404 on `/api/v1/ja/*`**: The `job_assistant` module is dormant on the server. Enable `modules.job_assistant.enabled: true` or set `BT__MODULES__JOB_ASSISTANT__ENABLED=true` and restart the API.
- **Assistant tab says AI module is not enabled or cannot reach Ollama**: Enable `modules.ai.enabled: true` (`provider: ollama`), start Ollama at `http://127.0.0.1:11434`, and ensure chat/embedding models are pulled (`ollama pull llama3.2` and `ollama pull nomic-embed-text`).
- **Discovery source error for Greenhouse**: The backend expects source IDs `remotive`, `greenhouse_rss`, or `lever_feed` (if the UI sends `greenhouse`, select `remotive` or configure `greenhouse_rss`).
- **In-page job detector not activating**: Ensure optional host access is granted for the target job portal and check extension job detector settings stored in `chrome.storage.local` under `job_detector_settings_v1`.

## Related Tools & Documents
- **Related Knowledge Docs**: `product/workflows/job_assistant_workflows.md`, `product/database/job_assistant_schema.md`, `product/api_reference/job_assistant_api.md`, `product/tools/ai_assistant.md`, `product/integrations/email_and_discovery.md`
