# AI Job Discovery, Resume Matching & Application Intelligence Engine

This document describes the architecture, source-compliance model, scoring formulas, anti-hallucination guardrails, async orchestrator, and REST APIs powering the **Job Discovery & Resume Intelligence Engine** across `server/app/modules/job_assistant`, `server/app/modules/discovery`, `server/app/modules/ai`, and the One Panel browser extension (`src/tools/career/job-assistant`).

## 1. High-Level Architecture

The engine keeps strict hexagonal module boundaries (enforced by `server/tests/architecture/test_boundaries.py`):

- **`ai` module**:
  - `ProviderRouter` wraps local Ollama requests in an `asyncio.Semaphore` (`max_concurrent_llm_requests`, default `2`) so batch resume matching and keyword expansion never overload local inference hardware.
- **`job_assistant` module** (`ja_*` tables):
  - Owns candidate profile CRUD (`GET/PUT /api/v1/ja/profile`), secure local file storage & parsing for PDF/DOCX/TXT/Markdown resumes, immutable resume versioning (`ja_resume_versions`), hybrid 7-dimension job-to-resume matching (`ja_job_match_analyses`), estimated ATS compatibility scoring (`ja_ats_analyses`), and grounded AI resume tailoring (`ja_resume_improvements`).
  - Exposes public ports in `app/modules/job_assistant/api.py`: `JA_RESUME_PORT` (`ResumeIntelligencePort`), `JA_APPLICATION_LOOKUP` (`ApplicationLookupPort`), and transactional outbox event `job_assistant.application.changed`.
  - Registers the `ja.resumes` RAG source (`rag/sources`) for active resume semantic retrieval.
- **`discovery` module** (`disc_*` tables):
  - Declares optional dependencies on `job_assistant`, `ai`, and `rag` and imports `job_assistant` exclusively via `app.modules.job_assistant.api`.
  - Owns search profiles (`disc_search_profiles`), AI/deterministic keyword strategies (`disc_keyword_strategies`), company watchlists & ATS board tokens (`disc_company_watchlist`), normalized canonical discovered jobs (`disc_discovered_jobs`), asynchronous search tasks (`disc_search_tasks`), per-source checkpoint runs (`disc_search_source_runs`), filterable search results (`disc_search_results`), and audit/progress events (`disc_discovery_events`).
  - Subscribes to `job_assistant.application.*` via `register_event_handlers` so application stage changes update `disc_search_results.application_status` live and broadcast `discovery.application_synced` over SSE.

## 2. Source Adapters & Compliance Model

Every outbound HTTP request passes through `SourceHttpGateway` wrapping `SafeHttpClient` (SSRF-safe DNS pinning, private IP blocking, size limits, `robots.txt` checking with 15-minute caching, per-host pacing, 5-minute TTL response caching, and bounded retries on `429`/`5xx`).

| Source ID | Capability | Live Backend Search | Notes |
| --- | --- | --- | --- |
| `remotive` | `official_api` | Yes | Public Remotive Remote Jobs JSON API. |
| `arbeitnow` | `official_api` | Yes | Public Arbeitnow Job Board JSON API. |
| `greenhouse` | `official_api` | Yes (with watched boards) | Public Greenhouse Job Board API (`boards-api.greenhouse.io`). |
| `lever` | `official_api` | Yes (with watched boards) | Public Lever Postings API (`api.lever.co/v0/postings/{company}`). |
| `ashby` | `official_api` | Yes (with watched boards) | Public Ashby Posting API (`api.ashbyhq.com/posting-api/job-board/{slug}`). |
| `smartrecruiters` | `official_api` | Yes (with watched boards) | Public SmartRecruiters Postings API. |
| `adzuna` | `official_api` | Optional (`BT__DISCOVERY__ADZUNA_APP_ID` + `_APP_KEY`) | Reports `unconfigured` / `skipped_unconfigured` cleanly when keys are absent. |
| `jooble` | `official_api` | Optional (`BT__DISCOVERY__JOOBLE_API_KEY`) | Reports `unconfigured` / `skipped_unconfigured` cleanly when key is absent. |
| `rss_feed` | `public_feed` | Yes | Safe XML parser (rejects DTD/entity declarations) for user-configured RSS/Atom feeds. |
| `user_url` | `user_url` | Yes | Parses schema.org `JobPosting` JSON-LD and clean metadata from user-supplied public URLs. |
| `company_careers` | `public_page` | Yes | Auto-discovers Greenhouse/Lever/Ashby/SmartRecruiters boards and `JobPosting` JSON-LD from watched company career pages. |
| `linkedin`, `naukri`, `indeed`, `glassdoor`, `foundit`, `wellfound`, `internshala`, `cutshort`, `hirist`, `iimjobs`, `workday` | `browser_assisted` | Never scraped server-side | Authenticated/bot-protected portals are never scraped past logins or CAPTCHAs. Users browse normally and click **Send to Discovery** in One Panel (`POST /api/v1/discovery/ingest/browser`) to normalize, score, and match the open listing. |

## 3. Deterministic Pre-AI Pipeline

1. **Normalization (`domain/normalization.py`)**: Canonicalizes URLs (strips `utm_*`, `gh_src`, `ref`, trailing slashes), parses salary ranges including Indian LPA (`₹18–28 LPA`) and USD/EUR (`$140k–$180k`), parses experience bounds, extracts canonical skills, and computes SHA-256 `content_hash`.
2. **Cross-Source Deduplication (`domain/dedupe.py`)**: Matches duplicates by `(source, source_job_id)`, `canonical_url`, `(company, requisition_id)`, and fuzzy `(company, title, location)`, merging richer salary/description/skills while recording `provenance.also_seen_on`.
3. **Honest Criteria Filtering (`domain/filtering.py`)**: Classifies every job as `MEETS_CRITERIA`, `DOES_NOT_MEET`, or `INSUFFICIENT_INFO`. Jobs that omit optional fields like salary or years of experience are marked `INSUFFICIENT_INFO` rather than falsely rejected.
4. **Live Application-History Matching (`domain/application_match.py`)**: Queries live `job_assistant` records (never stale embeddings) to classify `NOT_APPLIED`, `ALREADY_APPLIED`, `APPLICATION_IN_PROGRESS`, `POSSIBLY_APPLIED`, `PREVIOUSLY_REJECTED`, or `APPLICATION_STATUS_UNKNOWN`.

## 4. Hybrid Matching, Estimated ATS & Grounded Resume Tailoring

- **7-Dimension Hybrid Match (`job_assistant/domain/matching.py`)**: Evaluates `required_skills`, `preferred_skills`, `role_title`, `experience`, `education`, `location_work_mode`, and `semantic_similarity`. Any dimension whose requirement is unknown/absent is excluded and remaining weights are re-normalized to `1.0` so unknown fields never artificially depress scores.
- **Estimated ATS Compatibility (`job_assistant/domain/ats.py`)**: Always surfaced separately from Job Match Score with an explicit disclaimer explaining it is a transparent heuristic based on required/preferred keyword coverage, experience/education alignment, and document parseability (not an official score from any employer ATS).
- **Zero-Fabrication Guardrail (`job_assistant/domain/improvement.py`)**: Validates AI tailoring proposals against the user's actual resume text and structured profile. Suggestions introducing unverified degrees, certifications, inflated years of experience, or unbacked skills are flagged `is_gap_only=True` and cannot be auto-applied. Applying user-approved edits creates a new immutable `tailored` version in `ja_resume_versions` while leaving original uploaded versions untouched.

## 5. Asynchronous Search Orchestration & Live Sync

- `POST /api/v1/discovery/search` returns `202 Accepted` immediately with a `search_id` and enqueues `discovery.search.run`.
- Stages progress deterministically: `QUEUED` → `INITIALIZING` → `DISCOVERING` → `NORMALIZING` → `FILTERING` → `MATCHING` → `COMPLETED` / `PARTIALLY_COMPLETED` / `FAILED` / `CANCELLED`.
- Every transition broadcasts SSE events (`discovery.search.progress`, `discovery.search.completed`, `discovery.search.failed`) via `RealtimeBroker`, consumed by `useLiveJobAssistantSync()` in the extension (with automatic polling fallback while active).
- Supports cooperative cancellation (`POST /search/{id}/cancel`), targeted retry of failed sources only (`POST /search/{id}/retry`), startup recovery of interrupted runs (`discovery.search.recover`), and recurring daily/weekly profile schedules (`discovery.search.recurring`).

## 6. Key REST Endpoints

- **Profile & Resume Intelligence (`/api/v1/ja/*`)**:
  - `GET/PUT /profile`
  - `GET /resumes/detailed`, `POST /resumes/upload`, `GET /resumes/{id}/detail`, `GET /resumes/{id}/versions`, `PATCH /resumes/{id}/profile`, `POST /resumes/{id}/default`, `GET /resumes/{id}/versions/{ver}/export?format=docx|md|json|original`
  - `POST /resumes/match/{job_id}`, `POST /resumes/ats-analysis/{job_id}`, `POST /resumes/improve/{job_id}`, `POST /resumes/improve/{imp_id}/apply`
- **Job Discovery Engine (`/api/v1/discovery/*`)**:
  - `GET /sources/status`, `GET /kpis`
  - `GET/POST /profiles`, `PATCH/DELETE /profiles/{id}`, `POST /profiles/from-prompt`
  - `POST /keywords/generate`, `GET /profiles/{id}/strategies`, `PUT /profiles/{id}/strategy`
  - `POST /search`, `GET /search/{id}`, `GET /search/{id}/results`, `POST /search/{id}/cancel`, `POST /search/{id}/retry`
  - `GET /history`, `GET /history/compare`, `DELETE /history/{id}`
  - `GET/POST /companies/watchlist`, `DELETE /companies/watchlist/{id}`, `POST /companies/discover-careers`
  - `POST /ingest/browser`, `GET /jobs`, `GET /jobs/{id}`, `POST /jobs/{id}/save`, `POST /jobs/{id}/dismiss`, `POST /jobs/{id}/track`, `POST /jobs/{id}/mark-applied`, `POST /jobs/{id}/verify`, `POST /sync-applications`
