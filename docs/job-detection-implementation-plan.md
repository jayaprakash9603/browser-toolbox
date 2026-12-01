# Job Detection & Application Tracking — Implementation Plan

Status: **implemented through the chain-based architecture (2026-12-01).** Source spec: the "Master Implementation Prompt" (Modules 1–25). See also `docs/job-detection-chain-architecture.md`.

## 0. Current baseline (what already exists)

| Area | Existing | Gap vs spec |
|---|---|---|
| Portal recognition | `src/core/jobDetection/portals.ts` (≈50 portal/ATS host patterns, career subdomain/path heuristics, tracking-param stripping) | Config not externalized; no per-rule version/enabled state; no path-only or query-only rules for many portals; no localized paths |
| Page-type scoring | `pageRules.ts`, `pageDetector.ts` (added this session: portal/listing/detail scores, negatives, popup action) | Not used by the extension UI; no debug output; not persisted |
| Extraction | `structuredData.ts` (JSON-LD, microdata, heuristics), `domAnalyzer.ts` | No explicit AI fallback; salary/posted-date/skills fields partly missing |
| Submission / confirmation | `submissionDetector.ts`, `stateMachine.ts`, `scoring.ts` | Not checked against Module 8–9 scores/states one by one |
| Background | `src/chrome/background/jobAssistant/detectorCoordinator.ts` | No popup wiring for page-type; no offline queue |
| Backend job_assistant | `server/app/modules/job_assistant/` (service, repository, dedupe, `applications.py` status rules, `decide_browser_event_action`) | No `/api/job-detection/*`, `/api/jobs/save-detected`, `/api/applications/session/*` routes |
| Email | `server/app/modules/email/` (12-category classifier, matcher, Gmail adapter, IMAP stub) | 26 categories needed; Outlook adapter missing; scheduled verification missing |
| Ollama | `intelligence.py`, `ai_http.py` | No detection-specific prompts, no concurrency limit for detection tasks |
| Kanban | Existing status enum | Status set in the spec (SAVED → … → OFFER_ACCEPTED, terminal states) not verified against it |

Rule: **reuse the baseline above; do not duplicate it.** Each phase extends the named file or module.

## 1. Phases

Each phase ends with: tests passing, API contract check, existing extension/backend tests still green, and a short note in this file.

### Phase 1 — URL registry and portal recognition (Module 1, 21)

**Status: done (2026-12-01).** Files: `src/core/jobDetection/rules/portals.json` (registry), `portalRegistry.ts` (validator and compiler), `portals.ts` (matcher now reads the registry), `tsconfig.app.json` (`resolveJsonModule`), `tests/job-detection-portal-registry.test.ts`.
- Hosts are exact-or-subdomain only. Path rules use the safe regex validator.
- A portal with an invalid path pattern is skipped entirely, so it can't widen to match its whole host.
- Behavior change: the bare `workday.com` host was removed (it matched Workday's marketing site). Workday matches `myworkdayjobs.com`, `myworkdaysite.com` and `myworkday.com`.
- Added portals: Naukrigulf, Freshersworld, Apna, WorkIndia, Careerbuilder, Talent.com, Jooble, Reed, Totaljobs, SEEK, Jora, Bayt, GulfTalent, EuroJobs, Comeet, ApplicantPro, PageUp, ADP Recruiting. Added country TLD variants for Indeed, Glassdoor, Monster, Adzuna and others.
- Added company-career subdomain labels and localized path tokens (karriere, carrieres, empleos, and others).
- Known limitations: the registry is still TypeScript-loaded JSON (no runtime hot reload); no per-rule analytics yet; localized tokens cover only the languages listed.
- Move the portal/ATS registry out of code into a versioned config (`rules/portals.json`, validated at load). Each rule: id, name, version, enabled, host/path/query patterns, weights, last-updated date.
- Add the missing portals and ATS providers from the spec (Naukri, Foundit, Shine, TimesJobs, Freshersworld, Cutshort, Instahyre, Hirist, Apna, WorkIndia, Internshala, Indeed India, Workday, Greenhouse, Lever, Ashby, SmartRecruiters, iCIMS, Taleo, SuccessFactors, Workable, Teamtailor, Personio, Recruitee, and the rest of the list).
- Localized career paths (`/de/karriere`, `/fr/carrieres`, `/es/empleos`).
- Enforce exact-host or validated-subdomain matching (no brand match in path or query).
- Use `compileRuleRegex` for every configured pattern.
- **Tests:** one case per scenario in Module 24 "Portal recognition".

### Phase 2 — Listing vs. job-detail classification (Module 2–4)

**Status: done (2026-12-01).** Files: `src/core/jobDetection/pageRules.ts` (Module 4.2 detail signatures, `viewjob` and query-ID detail, ATS `/{company}/{id}` paths), `pageDetector.ts` (embedded ATS frames count as an exact ATS signal), `scanScheduler.ts` (new: debounced, coalesced scans with a forced max wait, and a mutation pre-filter), `domAnalyzer.ts` (`boundedText`), `src/chrome/content/jobDetector/index.ts` (observer always attached, one post-load scan, route watcher), tests `job-detection-scan-scheduler.test.ts` and `job-detection-page-classification.test.ts`.
- Fixed a real bug: `textContent` joined adjacent blocks with no space, so "Job Description" followed by text was missed. `boundedText` separates text nodes and skips script/style.
- Behavior change: the content script used to scan only when a form or JSON-LD existed. It now scans once after load and rescans when job-relevant nodes appear, so client-rendered job pages are caught. Cost: one analysis per page load.
- Known limitations: `pushState`/`replaceState` are caught by a 1-second URL poll, not an event hook, because isolated-world scripts can't see page-world history patches. Listing-card clicks are not tracked yet. Weights and thresholds are still in TypeScript, not in the portal config.
- Done in part (`pageDetector.ts`). Remaining: move the weights and thresholds into the portal config; add the detail-page URL signatures from Module 4.2 (`/viewjob?jobId=`, `/job/{slug}-{id}`, etc.); recognize detail pages with no identifier in the URL.
- Add SPA navigation detection (History API hooks + debounced MutationObserver), so a route change triggers re-analysis without a full DOM scan.
- **Tests:** Module 24 "Page classification" (multi-card, single job, no location, no ID, custom URL, dynamic render, SPA navigation, embedded listing, empty results).

### Phase 3 — Universal job extraction (Module 5)

**Status: done (2026-12-01).** Files: `extractionDetails.ts` (aliases, labeled-field reader, work-mode split, description cleaner, salary/experience/date parsers), `jobExtraction.ts` (overlay on the base extractor: structured-data validation, company-source tagging, detail fields), `extractionFallback.ts` (AI fallback: trigger, scrubbed excerpt, grounding, fill-empty merge), `types.ts` (`JobDetailFields`), messaging `JOB_DETECTOR_AI_EXTRACT` (types, background handler to `/api/v1/ja/extract-job`, content-script call), tests `job-detection-extraction.test.ts`.
- Fixed two pre-existing bugs found by the new tests: the title/company splitter used a character class that was really a range (it turned "Platform Engineer" into company "form Engineer"); the Bearer-token scrubber missed "Bearer <token>" with a space, in both `index.ts` (payload to the model) and the new fallback.
- AI rules: only runs when title or description is missing or short (<160 chars) and the user's AI setting is on. The model's title, company and skills are accepted only if they appear verbatim in the excerpt, and they only fill empty fields. The backend's `job_assistant.extract_job` task is reused; the extension sends `consent: true` because the user opted in through settings.
- Known limitations: recruiting-agency detection is not done (a vendor name is not flagged as such); nested list items can lose their order; skills come only from a labelled "Skills" field, not from description text; salary conversions are not validated against currency rules; labelled values are read from the first match on the page.
- Pre-existing failures unchanged: `architecture-boundaries`, `job-assistant-status-columns`.

### Phase 3 — (original spec notes)
- Extend `structuredData.ts` / `domAnalyzer.ts` with all title, company, location, description, and job-field aliases from 5.1–5.5.
- Preserve headings and bullets in the description; strip navigation, cookie banners, footers and duplicates.
- Missing values stay `null`; nothing is invented.
- Add the Ollama fallback only when deterministic extraction misses the title or description. Send a sanitized excerpt, validate the JSON with Pydantic, and fall back to deterministic output on failure.
- **Tests:** JSON-LD present, microdata only, heuristic only, aliases, salary parsing, missing fields, injection text inside a description is not executed.

### Phase 4 — Save Job popup and database integration (Module 4.4, 14, 15)

**Status: done in part (2026-12-01).** Done: save decision logic, save payload, backend save route with a DB migration, tests. Not done: the floating popup UI is not rendered yet (the content script still shows the old indicator); `GET /jobs/detected` and `PATCH /jobs/{id}` are not added (`GET /jobs` and the existing CRUD cover reading and editing).
- Files: `src/core/jobDetection/savePrompt.ts` (action matrix, ignore/remind-later reducer, payload builder), `server/.../adapters/inbound/http.py` (`POST /jobs/save-detected`, `SaveDetectedIn`/`SaveDetectedOut`), `application/service.py` (`save_detected_job`, `track_external_job` takes `extra_job_fields`), `adapters/outbound/models.py` (`portal_type`, `source_type`, `detection_confidence`), migration `f1a2b3c4d5e6_ja_detected_job_columns.py`.
- Saving forces status `saved`. The request model has no status field, so a client cannot set `applied`. Dedupe reuses the canonical-URL match in `track_external_job`.
- Tests: `tests/job-detection-save-prompt.test.ts` (12), `server/tests/modules/job_assistant/test_save_detected.py` (5), migration round-trip (existing `tests/core/test_migrations.py`).
- Known limitations: listing pages get a notice only, but the notice is not drawn yet; the popup is not drawn yet.
- Popup (floating panel, not a modal): Save Job / View Details / Ignore / Remind Me Later. Listing pages get a notice only.
- Backend: `POST /api/jobs/save-detected`, `GET /api/jobs/detected`, `GET /api/jobs/{job_id}`, `PATCH /api/jobs/{job_id}`. Reuse the existing Job model in `job_assistant/adapters/outbound/models.py`; add only the missing columns (salary range fields, canonical URL, portal type, source type, detection confidence) through an Alembic migration.
- Duplicate detection with the existing `dedupe.py`: canonical URL and external ID first; similar titles never auto-merge.
- Saving never sets status to Applied.
- **Tests:** backend contract tests for each route, user-ownership checks, migration up/down, popup action matrix.

### Phase 5 — Apply action and application session (Module 6, 14, 15)

**Status: done in part (2026-12-01).** Done: apply-label dictionary with explicit, ambiguous and negative groups; destination check; "clicking Apply never changes status" rule; the "I'm Interested" label is no longer treated as an open-apply intent.
- Files: `src/core/jobDetection/applyRules.ts`, `submissionDetector.ts` (removed `I'm interested` from the open-apply regex), tests `tests/job-detection-apply-and-submit.test.ts`.
- Reconciled states: the extension already has an 11-state progress enum (`ApplicationProgressState`, used by `stateMachine.ts`). I did not add a second enum. The spec's 12-state list (Module 6.3) was not re-checked line by line, so this is not a verified reconciliation.
- Not done: a dedicated `application_sessions` table and `/applications/session/*` routes. The existing `POST /ja/application-events` (browser-event ingestion with idempotency keys in `ja_browser_events`) already carries the session flow; a new table would duplicate it. The content script does not call `classifyApplyCandidate` yet; it still uses `classifyButtonIntent`.
- Tests for Module 24 "Application workflow" (visible not clicked, clicked with login, form opened, new tab) are covered by `server/tests/modules/job_assistant/test_submission_gate_scenarios.py`, which checks the gate for each scenario.
- Apply-button dictionary (positive, ambiguous, portal-specific labels), checked for visibility, enabled state, and the destination URL. Ambiguous labels ("Get Started", "I'm Interested", "Join Our Talent Community") need DOM and destination context.
- Session state machine covering the 12 states in Module 6.3 and the 11 states in Module 8.4 (reconcile the two lists into one enum).
- Backend: `POST /api/applications/session/start`, `PATCH .../update`, `GET .../{session_id}`; new `application_sessions` table.
- Clicking Apply never changes job status.
- **Tests:** Module 24 "Application workflow" first half (Apply visible but not clicked, Apply clicked and login required, form opened, new tab opened).

### Phase 6 — Form field and completion detection (Module 7)

**Status: done in part (2026-12-01).** Done: sensitivity classifier (secrets, OTPs, tokens, government and bank IDs, demographic questions); completion score normalized over required and optional groups; metadata-only payload with a guard; multi-step progress merge.
- Files: `src/core/jobDetection/formCompletion.ts`, tests `tests/job-detection-form-completion.test.ts` (14 tests). The existing `FieldMetadata` type has no value field, so the no-values guarantee is structural; the guard checks it.
- Not done: the content script does not call these yet, and the existing `analyzeForm` is not switched to them. The session-level wizard merge is a function only, not wired into the state machine.
- Field dictionary from 7.1; per-field metadata from 7.2 (label, required, filled, valid, visible, disabled); never read passwords, OTPs, hidden tokens, or demographic answers.
- Completion score from 7.3 (weights normalized against required fields actually present).
- Multi-step awareness (7.4) with the session state above surviving SPA steps and new tabs.
- Only metadata is sent to the backend, never values. Demographic fields are excluded from AI payloads entirely.
- **Tests:** required fields missing, multi-step, resume uploaded, validation errors, sensitive-field exclusion (assert no values in the payload).

### Phase 7 — Submission and confirmation detection (Module 8, 9)

**Status: done in part (2026-12-01).** Done: confirmation phrases now exclude false positives (profile, resume, alert, draft, account, filter, newsletter context within 90 characters); "Next", "Continue", "Save and Continue" and "Review" are checked as never final; the backend gate has a 14-scenario table and an invariant (no applied record without strong evidence).
- Files: `src/core/jobDetection/confirmationRules.ts` (new), `submissionDetector.ts` (uses the new scanner), tests `tests/job-detection-apply-and-submit.test.ts`, `server/tests/modules/job_assistant/test_submission_gate_scenarios.py`.
- Not done: the submission score in `scoring.ts` was not rewritten. Its no-double-counting rule was reviewed but not changed. The backend routes `POST /applications/session/submit-attempt` and `/confirmation` are not added: the existing `POST /ja/application-events` already handles those event types with idempotency keys.
- Pre-existing gap noted: a confirmation phrase in the body of a page with no application context can still match. The new false-positive rule narrows this but does not remove it.
- Final-submit dictionary (8.1) with context: "Next", "Continue", "Save and Continue", "Review" are never final.
- Submission score (8.3) with the no-double-counting rule.
- Confirmation phrases (9.1) with the false-positive exclusions (9.2): "profile saved", "resume uploaded", "job alert active", "draft saved", "account created".
- Backend: `POST /api/applications/session/submit-attempt` and `POST /api/applications/session/confirmation`, with idempotency keys. Submission attempts with no confirmation stay `SUBMISSION_UNCONFIRMED`.
- The existing `decide_browser_event_action` gate is the single source of truth for status changes.
- **Tests:** submit clicked, validation error, success message, confirmation in a new tab, generic thank-you (no application context), abandoned application.

### Phase 8 — Email intelligence: confirmation matching (Module 10.1–10.3, 11, 14)

**Status: done in part (2026-12-01).** Done: verification schedule (first check at 3 minutes, then 10 / 30 / 120 minute gaps, 4 attempts total), search window (1 hour before to 14 days after submission), status gate that never downgrades a confirmed submission, and matching scenarios.
- Files: `server/app/modules/email/domain/verification.py` (new), tests `server/tests/modules/email/test_verification_and_matching.py` (17 tests). The matcher (`matcher.py`) is unchanged; the tests cover its tiers.
- The schedule values are my choices within the spec's ranges. The search window is also a choice.
- Not done: the Outlook/Microsoft Graph adapter (it needs a live account to test); persistence of verification jobs and email events (no table yet); the `POST /email/application-verification/schedule`, `.../process`, `POST /email/events/classify` and `GET /email/application-events` endpoints; wiring into the existing worker.
- Gmail adapter exists; add the Outlook/Microsoft Graph adapter behind the same provider port.
- Scheduled verification 2–5 minutes after a browser-detected submission. Search window around the submission timestamp, sender and subject keywords only. Retry on a configured schedule with backoff; never downgrade a confirmed browser submission.
- Matching (Module 11) in the priority order given in the spec, with the email scoring table. Ambiguous matches go to review; no arbitrary record is updated.
- Store email events with provider message ID, classification and matched job. Do not store full bodies.
- Endpoints: `POST /api/email/application-verification/schedule`, `.../process`, `POST /api/email/events/classify`, `GET /api/email/application-events`.
- **Tests:** confirmation email, duplicate confirmation, unrelated company, same company with two jobs, delayed email, missing email.

### Phase 9 — Interview, assessment, rejection and offer updates (Module 10.4–10.7, 12)

**Status: done in part (2026-12-01).** Classifier fixes (found by new tests): "We are pleased to offer you the position" was missed, so it is now `offer_received`; "Your interview has been rescheduled" was missed; "thank you for accepting our offer" is `offer_accepted`; a cancelled interview no longer proposes `interviewing` (it proposes nothing, for a person to decide); the day-first date ("8 December 2026") is now extracted, and "December 2026" no longer yields "December 20"; a rejection with no role, application or requisition reference is downgraded to needs-review with no proposed status.
- Files: `server/app/modules/email/domain/classifier.py`, tests `server/tests/modules/email/test_classifier_phase9.py` (17 tests). Existing email tests (22) still pass.
- Not done: the classifier still has the 12 existing categories, not the 26 in 10.2. The phrase lists for 10.4–10.7 were not re-read against the spec, so I did not add categories I could not check. Also not done: the status service (transitions are still in `domain/applications.py`), `POST /applications/{id}/events`, `GET .../timeline`, `PATCH .../status`, and the rule that a rejection must reference the role, which is now enforced only in the classifier.
- Known limitation: for an assessment email, `interview_datetime` can hold the assessment deadline. The field name is misleading.
- Extend the classifier to the 26 categories in 10.2, with the phrase lists from 10.4–10.7. Rejection requires an explicit reference to the application or role ("unfortunately" alone does not count).
- Extract interview date/time/timezone/format/link, assessment type/deadline, and offer salary/start date. Never auto-accept or decline offers.
- Centralize transitions in one status service used by the email engine, browser detector and manual actions. Implement the transition rules in Module 12 exactly. Keep the full event history when status changes.
- Add `POST /api/applications/{id}/events`, `GET .../timeline`, `PATCH .../status`.
- **Tests:** each email category, transition table (allowed and forbidden moves), "no rejection from silence", "no interview completion from elapsed date".

### Phase 10 — Kanban sync, analytics, debugging, feedback (Module 16, 17, 20, 22, 23)

**Status: done in part (2026-12-01).** Done: offline queue with idempotency-key dedupe, bounded size, ordered replay that stops at the first retriable failure, exponential backoff (2s doubling, capped at 10 min, 8 attempts); debug snapshot holding only counts, scores, durations and rule IDs; feedback records (URL without query string, no rule changes, and a test that checks the file imports no rule code); monitoring gate (master switch plus blocked domains including subdomains); retention pruning.
- Files: `src/core/jobDetection/eventQueue.ts`, `diagnostics.ts`, `privacyControls.ts` (new), tests `tests/job-detection-phase10.test.ts` (14 tests).
- Not done: the queue is not yet persisted or connected to the browser-event sender; the Kanban board does not read the status service (there is no new status service yet); no SSE or real-time channel (not checked against `backend-sse`); the worker-based Ollama concurrency limit is not added; the email-tracking off switch and field encryption are not added; the retention limit is not applied to the backend `ja_browser_events` table (only a function exists); the feedback UI buttons are not drawn.
- Kanban board reads from the same status service; add the new states.
- Real-time updates: reuse the existing SSE/WebSocket path if present (check `backend-sse` test helper) instead of a new channel. Add event acknowledgment, retry with exponential backoff, a bounded offline queue, and batching of DOM events. Do not send every mutation.
- Background worker: reuse the existing worker (`server/app/worker.py`, `core/jobs`); add a concurrency limit for Ollama calls (e.g. one at a time for detection, a separate limit for resume analysis).
- Developer debug mode (Module 22): per-page breakdown, rules triggered, durations, AI-fallback use. Store only counts and rule IDs, not page content.
- User feedback actions: "not a job page", "listing page", "individual job", "already applied", "not submitted". Feedback is recorded as data; it never changes rules automatically.
- Privacy controls (Module 23): a toggle to disable page monitoring and an email-tracking off switch; encrypt stored sensitive fields using the existing settings encryption; retention limits for browser events.
- **Tests:** offline queue replay, duplicate event ignored by idempotency key, backoff timing, debug payload contains no page text, feedback does not alter rule files.

## 2. Cross-cutting requirements (apply to every phase)

- **Security:** only permitted page content; no CAPTCHA or login bypass; no automatic Apply/Submit clicks; no cookies, tokens or passwords read; per-user ownership check on every database query; prompt-injection text in job descriptions and emails treated as data.
- **Performance:** no navigation blocking; analysis is debounced; no full-DOM rescan on every mutation.
- **Existing features:** the existing job-assistant tests, discovery tests and extension tests must pass after each phase.
- **Documentation:** each phase updates `docs/job-detection-implementation-plan.md` with status, the files changed and known limitations.

## 3. Deliverables checklist (from the spec's final section)

1. Architecture analysis — section 0 above (refresh at the start of each phase).
2. Changed-file list — recorded per phase in this document.
3. Portal registry and patterns — Phase 1 config.
4. Scoring documentation — `pageRules.ts` comments plus a short doc per phase.
5–10. Listing, detail, extraction, tracking, confirmation, email — Phases 2–9.
11. Database migrations — Phases 4, 5, 8, 9.
12. FastAPI endpoints — listed per phase.
13. Extension communication — Phases 2, 4, 10.
14. Background processing — Phase 10.
15. UI components — Phases 4 and 10 (popup, application status panel, verification badge).
16. Test results — reported at the end of each phase.
17. Known limitations — recorded per phase.
18. How to add a portal or pattern — Phase 1 documentation.

## 4. Suggested order and effort

Phases 1–4 first: they make the feature visible and usable. Phases 5–7 turn it into real tracking. Phase 8 adds email verification. Phases 9–10 finish status automation, Kanban sync and operations. Each phase is independently mergeable behind a feature flag.

## 5. Open decisions

- Keep rules as TypeScript (current) or move to JSON files (spec's suggestion). Recommendation: JSON with a typed loader, so non-developers can edit them.
- Ollama model choice and concurrency limit. Recommendation: one concurrent detection request.
- Whether the email verification scheduler uses the existing worker or a new queue. Recommendation: the existing worker.
