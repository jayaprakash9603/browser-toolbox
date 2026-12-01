# Frontend-Backend Contract for Job-Page Detection, Confidence, and Staged Capture

Scope: how the browser extension and the job_assistant backend should talk about job-page detection, confidence, multi-stage application progress, and page capture. Facts are cited inline. Everything labelled **Proposal** or in an *Inferences* list is a design recommendation, not a sourced fact. Codebase facts cite file paths in the repo at `D:\Projects\browser-toolbox`. Web sources were checked on 2026-12-01; several vendor docs have no visible date, which is noted where it matters.

---

## 1. Comparable systems: event design, idempotency keys, batching, retry

### Takeaway
Mature event pipelines converge on three rules: a client-generated unique ID per event that is reused on every retry, batching with hard size caps, and retry only for transient failures (5xx, 429, timeouts) with exponential backoff and jitter. Client-side idempotency is only half the answer; the server must also dedupe over a bounded window.

### Cited Findings
- Stripe: all POST requests accept an idempotency key; keys are client-generated (V4 UUID suggested), up to 255 characters, and should not contain personal identifiers. The server stores the status and body of the first request and replays them on retry, including 500s. Keys may be pruned after at least 24 hours, and reuse after pruning creates a new request. Parameters are compared with the original, and a mismatch is an error. Results are not saved if validation fails before endpoint execution. — [Stripe, Idempotent requests](https://docs.stripe.com/api/idempotent_requests); [Stripe, Idempotency](https://docs.stripe.com/idempotency)
- Stripe API v2 changes the retry semantics: retries do not repeat successful operations and the server completes failed or partial work. — [Stripe, Idempotent requests](https://docs.stripe.com/api/idempotent_requests)
- Amplitude HTTP V2: each request holds at most 2,000 events and under 1 MB (413 otherwise). Per user or device, 30 events per second on the realtime endpoint (429 otherwise). Every event gets an `insert_id` that stays the same across retries. The server ignores a repeat of an `insert_id` seen in the past 7 days. Retry table: 200 done; 400 drop rejected events and resend the rest; 413 split; 429 wait 30s (60s for project limit); 500/502/504 retry with backoff, events may have been accepted; 503 retry, events not accepted; network error or timeout retry, acceptance unknown. Backoff with jitter; the sample code caps attempts at 6. — [Amplitude, Batch and retry HTTP V2 API requests](https://amplitude.com/docs/apis/analytics/http-api-batching-retries)
- Segment: clients generate a `messageId` (UUIDv4 in most cases) and the pipeline dedupes it with a sliding window per source. Batch endpoint limit: 500 KB per request, 32 KB per event. Permanent 4xx errors are not retried; rate limits return `Retry-After`. The window length is not stated in the sources found. — [Twilio Segment, HTTP API source](https://www.twilio.com/docs/segment/connections/sources/catalog/libraries/server/http-api); [Segment blog, exactly-once delivery](https://segment.com/blog/exactly-once-delivery); [Twilio support on duplicate submissions from retries](https://support.twilio.com/hc/en-us/articles/50534883266203-Prevent-Duplicate-API-Submissions-from-Segment-Destination-Functions-on-Retries)
- Idempotent consumer: brokers with at-least-once delivery redeliver, so handlers must record processed IDs and skip repeats. Ordering is only lightly covered; one source notes per-aggregate monotonic IDs can be exploited, and that semantic duplicates with different IDs are not caught by ID-based dedupe. — [microservices.io, Idempotent Consumer](https://microservices.io/patterns/communication-style/idempotent-consumer.html); [Milan Jovanovic, Idempotent consumer](https://milanjovanovic.tech/blog/idempotent-consumer-handling-duplicate-messages/)
- Job-tracking extensions (vendor-described, unverified): ApplyTrack documents that it reads data only when the user clicks Submit and offers manual entry when detection fails ([ApplyTrack docs](https://mintlify.com/philtechphilips/applytrack/extension/usage)). Jobossy and ITrackApply claim automatic detection on popular job boards and some company sites ([Jobossy listing](https://chromewebstore.google.com/detail/jobossy/ikbklofpkopbljohhajgiohhkpcdfege); [ITrackApply listing](https://chromewebstore.google.com/detail/itrackapply/jbilaigpjdbljgafemjhocndajnlpgjg)). Most listings are limited to specific boards; I found no independent reviews confirming reliability.

### Inferences
- The strongest comparable pattern is "capture on Submit click, verify on confirmation", which matches what ApplyTrack documents. Stage-by-stage streaming is rarer in the sources found, so it carries more design risk.
- Stripe's "store the first response and replay it" fits this codebase better than "accept and ignore", because the extension needs the server's decision (for example, whether to show the popup) on retry.
- Amplitude's rule that the same `insert_id` is reused across retries is the direct match for the existing extension outbox, which already uses `Idempotency-Key`.

### Gaps
- No public documentation from a job tracker describes its event schema or dedupe window. The above is inferred from general pipelines.
- Segment's dedupe window length is not stated in the sources I could reach. Do not rely on a specific number without checking.

---

## 2. Should the backend fetch the job URL itself, or use the client DOM snapshot?

### Takeaway
Fetch on the server only for public, unauthenticated, canonical job-listing URLs, and only for description and identity enrichment. Use the client's sanitized DOM snapshot for anything session-bound: application forms, review pages, and confirmation pages. After submission, the server should not refetch the application or confirmation URL, because the server's anonymous session would not see what the candidate saw.

### Cited Findings
- The backend already has `SafeHttpJobScraper` that fetches public pages with SafeHttpClient, enforces robots.txt, applies a rate limit, allows only `text/html` and `application/xhtml+xml`, caches results, and cleans HTML to about 12,000 characters. — `server\app\modules\job_assistant\adapters\outbound\scraper.py` (lines 106–130, 157–260, 265+). The scrape endpoint is `POST /scrape` (`operation_id jaScrapeJobPage`) in `adapters\inbound\http.py` lines 290–297.
- Chrome MV3 service workers stop after 30 seconds of inactivity, a fetch response that takes more than 30 seconds triggers shutdown, and a single request over 5 minutes can stop the worker. Events and extension API calls reset the idle timer. — [Chrome, Service worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle). The page is undated, and a 2024-era Chrome blog conflicts on the 5-minute limit ([Chrome blog, longer ESW lifetimes](https://developer.chrome.com/blog/longer-esw-lifetimes?authuser=252)). Treat the 5-minute number as uncertain.
- OWASP: the server must not trust client-side data, and server services can be called directly, so inputs must be validated as if the user controls them. — [OWASP Web Frontend Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Web_Frontend_Security_Cheat_Sheet.html)

### Inferences (trade-offs)
| Dimension | Server fetch | Client DOM snapshot |
|---|---|---|
| Freshness | Current at fetch time; can detect a closed posting | Reflects what the user saw at that moment |
| Login-walled pages | Fails (no candidate cookies) | Works, since the candidate already has access |
| Privacy | Server sees only the URL, not candidate data; but it sees the URL, which may hold tokens | Snapshot can contain PII unless sanitized; must be scrubbed on the client |
| Bot blocking | Likely blocked (403, CAPTCHA); retrying evades nothing and should stop | Not affected, since the browser is the real user |
| Cost | Outbound requests, rate limits, per-domain politeness | Bytes per request, client CPU for sanitizing |
| Forgery | Server-observed content is authoritative | Client can alter it; must be treated as a claim |

**Proposal: rule for each applies.**
1. Detection-time enrichment of a public listing URL (no query tokens, no session path): server fetch, cached (for example 24 hours), subject to robots and rate limits. The extension sends only the canonical URL.
2. Any URL that required a session (application form, review, confirmation, any page with a candidate-specific token in the path or query): never server-fetched. Client sends a sanitized snapshot only if the backend needs it for a decision it cannot make from events alone.
3. Login-walled or bot-blocked listings: fall back to the snapshot. Do not attempt evasion, and do not retry beyond a capped count.
4. Confirmation detection: rely on the client's sanitized confirmation text and rule IDs, not on a server refetch.

### Gaps
- No public source measures how often job boards block server-side fetches. Treat that as an operational unknown to measure in Phase 3.

---

## 3. Confidence communication: score, band, reasons, family evidence, and server re-scoring

### Takeaway
Send a band and opaque reason IDs, not raw page text. Treat the client's numeric score as an unverified hint. The server should re-derive the decision from the sanitized features it receives and from its own gates, so a modified extension can add noise but cannot create an "applied" record on its own.

### Cited Findings (codebase, facts)
- Extension bands in `src\core\jobDetection\pageRules.ts` (lines 578–593): IGNORE 0–19, MONITOR 20–39, CONTINUE_ANALYSIS 40–59, RECOGNIZED 60–74, HIGH 75–89, VERY_HIGH 90–100. The identity popup threshold is `IDENTITY_DISPLAY_THRESHOLD = 60` (`src\core\jobDetection\pageIdentity.ts` line 20).
- The backend gate `decide_browser_event_action` in `server\app\modules\job_assistant\domain\confidence.py` (lines 56–115): `USER_CONFIRMED_SAVE` always applies. `CONFIRMATION_DETECTED` gives `confirmed` only if submission ≥ 70 and title or company is present. `APPLICATION_SUBMITTED` gives `applied` if title is present and identity ≥ 70, or submission ≥ 65 with title and company. `SUBMISSION_ATTEMPTED` with submission ≥ 55 becomes a review candidate. The docstring says: "high form-fill scores alone never create an applied record."
- Backend `DEFAULT_WEIGHTS` (same file, lines 6–17) sum to 100 across ten features, including `resumeUploaded` (15) and `applicationForm` (15), which are fill-side features.
- The existing ingest endpoint takes `detection_confidence: float = Field(ge=0, le=100)` (`adapters\inbound\http.py` line 79), but `intelligence.py` line 39 uses `confidence: float = Field(default=0.5, ge=0.0, le=1.0)`. Two scales are in use (0–100 and 0–1). Flag for cleanup.
- Browser-event payload keys: `intelligence.py` reads `confidence.overallScore`, `portalConfidence`, `jobIdentityConfidence`, `intentConfidence`, and `submissionConfidence` from the client (lines 205–211).

### Cited Findings (general)
- OWASP: "if a security decision is ambiguous, perform it on the server"; client logic cannot enforce security because users can change it; important business rules must be duplicated on the server. — [OWASP Web Frontend Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Web_Frontend_Security_Cheat_Sheet.html)
- CWE-602 advises duplicating client-side security checks on the server. — [MITRE CWE-602](https://cwe.mitre.org/data/definitions/602)

### Inferences and Proposal
- **Band conflict (must resolve):** the requested bands (60–69 silent, 70–80 identity popup, above 80 eligible) do not match the existing `pageRules.ts` bands (RECOGNIZED starts at 60, HIGH at 75). Pick one table and make the constants shared. Proposal: keep the requested numeric thresholds, and rename the enum to `SILENT / PROMPT / ELIGIBLE` so the UI band is not confused with the analytic band.
- **Message shape (Proposal):**
  ```
  score: { overall: 0-100 int, band: "SILENT"|"PROMPT"|"ELIGIBLE", ruleSetVersion: "v1" }
  reasons: ["PORTAL_RECOGNIZED", "TITLE_FOUND", "FORM_DETECTED", ...]   // enum codes only
  families: { identity: 0-3, form: 0-3, submission: 0-3, confirmation: 0-3 }   // counts or levels, no text
  ```
  No free-text reason strings, no selector strings, no page text in the score block.
- **Anti-forgery (Proposal):** the server computes its own `serverScore` from the features it accepts, marks each feature with a trust tier (`serverFetched` > `snapshotRescored` > `clientAsserted`), and caps the score contributed by `clientAsserted` features. The client score is stored for analytics only and is never used as a write gate. Writes that create or move to `applied` or `confirmed` require either a `serverFetched` signal or a `snapshotRescored` confirmation signal, matching the existing gate.
- **Server re-scoring of the snapshot (Proposal):** the server runs the same rule set on the sanitized snapshot (version pinned to `ruleSetVersion`). If the server's score disagrees with the client's band by more than a set tolerance, log the mismatch (counts only) and use the server score. Rules are shipped to the client, so the client could run a modified copy; the server must not trust the client's rule output.
- **Where the snapshot fails:** a forged snapshot can still claim anything. The server can only make claims weaker or stronger on the basis of the snapshot's structure, not prove its truth. Accept that residual risk and make the consequence bounded: a forged snapshot can at most produce a `review candidate`, never an automatic `applied` without corroborating events.

### Gaps
- The `detection_confidence` scale mismatch (0–100 vs 0–1) needs a decision and a migration.
- No public source gives calibrated thresholds for job-page detection. The numbers should be tuned on labeled sessions, not chosen from theory.

---

## 4. State machine for a multi-stage application, and handling of out-of-order and duplicate events

### Takeaway
Keep two layers apart. The extension owns a session state machine (candidate → stage N → review → submit attempted → confirmed or failed). The backend owns the application status, which already has a transition table (`server\app\modules\job_assistant\domain\applications.py`, `can_transition`). Stage events move only the progress record, never the application status, and status only moves forward except for explicit user action.

### Cited Findings (codebase)
- Application status lives in `domain\applications.py` (`APPLICATION_STATUSES`, `_ALLOWED`, `can_transition`, `InvalidTransition`). Existing statuses include saved, applied, confirmed, screening, assessment, interview_scheduled, interviewing, offer, accepted, rejected, withdrawn, ghosted.
- Backend browser event types (`domain\confidence.py` lines 33–46): JOB_VIEWED, APPLICATION_STARTED, FORM_IN_PROGRESS, RESUME_UPLOADED, FORM_COMPLETED, SUBMISSION_ATTEMPTED, APPLICATION_SUBMITTED, CONFIRMATION_DETECTED, SUBMISSION_FAILED, USER_CONFIRMED_SAVE. The requested set (detected, stage_started, field_inventory, stage_completed, submit_attempted, confirmation_seen, dom_snapshot) does not map one-to-one; see the mapping below.
- Dedupe: `intelligence.py` lines 177–185 look up an existing event by `(user_id, idempotencyKey)`. Repository has a unique constraint `uq_ja_browser_events_idem` on `(user_id, idempotency_key)` (`adapters\outbound\models.py` line 509). **Defect:** when the key is missing, the server falls back to `f"ja_evt_{utcnow().timestamp()}"` (`intelligence.py` line 180). A time-based key is never a retry key, so the fallback defeats dedupe. Remove it and reject events without a key.
- Extension idempotency: `src\core\jobDetection\eventQueue.ts` implements a bounded queue, enqueue-time dedupe by key, backoff of 2s base doubling to a 10-minute cap (`BACKOFF_BASE_MS`, `BACKOFF_MAX_MS`, `backoffDelayMs`). `src\chrome\background\backend\handlers.ts` forwards `Idempotency-Key` (lines 326–384). `src\chrome\background\jobAssistant\detectorCoordinator.ts` dedupes with an in-memory map of 60 seconds (lines 46, 113–118), which is lost when the service worker restarts.
- Content-script keys (`src\chrome\content\jobDetector\index.ts` lines 260, 323, 358): `ja_applied_<session>_<canonical>` and `ja_save_<session>_<canonical>` are stable across retries. `ja_draft_<session>_<Date.now()>` is stable only once enqueued; re-triggering creates a new draft, which is intended but should be documented.

### Proposal: event mapping
| Requested event | Existing backend type | Application status effect |
|---|---|---|
| detected | JOB_VIEWED (score ≥ 70 identity present) | none; may create `saved` only via explicit save |
| stage_started | APPLICATION_STARTED / FORM_IN_PROGRESS | none (progress record) |
| field_inventory | FORM_IN_PROGRESS (names and types only) | none |
| stage_completed | FORM_COMPLETED / RESUME_UPLOADED | none |
| submit_attempted | SUBMISSION_ATTEMPTED | review candidate only (per existing gate) |
| confirmation_seen | CONFIRMATION_DETECTED | confirmed or review candidate, per existing gate |
| dom_snapshot | (new) | none; used only for re-scoring |

Add the new types to `BROWSER_EVENT_TYPES` in a versioned schema instead of overloading old names.

### Proposal: state machine
- **Extension session:** `IDLE → CANDIDATE (band ≥ 60) → PROMPTED (70–80, awaiting user) → ENGAGED (stage_started) → STAGE_N (stage_completed increments N) → REVIEW → SUBMIT_ATTEMPTED → CONFIRMED | FAILED (returns to REVIEW or STAGE_N) → CLOSED (timeout, navigation away)`.
- **Backend progress record:** `(applicationId, sessionId) → { highestStage, lastSeq, status_hint }`. Stage index only increases. Events with a lower stage index are stored but do not regress progress.
- **Application status:** `saved → applied → confirmed`, using `can_transition`. Stage events never change it.

### Proposal: out-of-order and duplicate events
- **Duplicates:** same `idempotencyKey` and same payload hash returns the stored ack (Stripe-style replay). Same key with a different payload hash returns 409 and logs a count. Dedupe window: at least 7 days, matching Amplitude's window, which is longer than the extension's 60 seconds.
- **Out of order:** each event carries `(sessionId, seq)`. Store by `seq`; do not block on gaps. Apply monotonic rules to progress (stage index max) and to status (only through `can_transition`). A late `stage_started` after `confirmed` is stored and does not reopen anything.
- **Late confirmation or reversal:** a `SUBMISSION_FAILED` after `CONFIRMED` does not demote status; it is recorded for review.

### Gaps
- No source gives a standard for ordering across a multi-stage ATS flow. The above is a design choice. Verify with recorded sessions.

---

## 5. What must never leave the browser, and enforcement on both sides

### Takeaway
Use an allowlist, not a denylist. The extension sends only whitelisted fields built from DOM structure and labels, never from `.value`. The server rejects any field outside the schema and scans for PII shapes. Demographic answers, passwords, and tokens are excluded at the source and rejected at the server.

### Cited Findings
- OWASP: "Never transmit secrets to the client"; "Anything sent to the client can be read or modified by the user." Browser cryptography does not protect plaintext from malicious code in the page. — [OWASP Web Frontend Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Web_Frontend_Security_Cheat_Sheet.html)
- Chrome storage: `chrome.storage.local` is 10 MB by default (5 MB in Chrome 113 and earlier), raised with `unlimitedStorage`; `chrome.storage.session` is cleared on reload, update, disable, and browser restart; `localStorage` is not available to extension service workers. — [Chrome storage API](https://developer.chrome.com/docs/extensions/reference/api/storage); search results were inconsistent on the session figures, so check the current reference before relying on them.
- The codebase already uses Pydantic models for the browser-event endpoint (`adapters\inbound\http.py`). **Not verified:** whether those models set `extra="forbid"`. Check before relying on it.

### Proposal: never-leave list
1. Passwords: any `input[type=password]`, any autocomplete token containing `password`. Never read or log.
2. Values typed by the candidate: never read `.value`, `.checked`, `.files`, or `textContent` of form controls. Structure only (name, type, required, option count, option label text only for non-personal fields).
3. Demographic answers (gender, race, ethnicity, veteran, disability, age, sexual orientation, pronouns): send presence and count only, never the selected answer or its label.
4. Tokens and identifiers: cookies, `localStorage`, `sessionStorage`, Authorization headers, CSRF tokens, applicant IDs, and any query or path segment that looks like a token. Canonical URL strips query strings except an allowlist.
5. Resume: send filename hash and byte size only. Never the file bytes or parsed contents.
6. Snapshot PII: remove all input values, scripts, hidden inputs, and form text; scrub emails, phone numbers, and street addresses by regex; cap size (for example 200 KB) and element count.

### Proposal: enforcement
- **Client:** a single `sanitizeOutbound(payload)` function that is the only path to `fetch`. It builds each payload from a whitelist of fields and never reads form values. Unit tests fill fixture forms with canary strings (for example `CANARY-PW-123`, `canary@example.test`) and assert that no canary appears in any outbound body. Run the tests in CI.
- **Server:** Pydantic `extra="forbid"` on every browser-event model; reject unknown keys with 422. A PII scanner (email, phone, long digit runs, known token prefixes) on all string fields; on hit, drop the field and count the event as `redacted`. Log counts, never values.
- **Storage:** the extension keeps candidate drafts in `chrome.storage.session` (cleared on restart) rather than `local`, unless the user opts in.

### Gaps
- Regex PII detection has false positives and negatives. The design depends on the client allowlist as the primary control; the server scanner is a backstop.

---

## 6. Constraints in the existing codebase and what they imply

### Facts
- Offline queue with idempotency keys and backoff already exists (`src\core\jobDetection\eventQueue.ts`), and the backend already dedupes by `(user_id, idempotency_key)` with a unique index.
- The backend stores `detection_confidence`, `portal_confidence`, `job_identity_confidence`, `intent_confidence`, `submission_confidence` on applications and browser events.
- The backend has a strict submission gate (`decide_browser_event_action`) and an application transition table.
- The backend already has a safe public-page scraper.

### Implications
1. The contract can reuse the existing queue and `Idempotency-Key` header; the change is the envelope (`eventId`, `seq`, `schemaVersion`, `ruleSetVersion`) and a batch endpoint, not a new transport.
2. Fix the time-based idempotency fallback before adding any new event type.
3. Unify band thresholds between `pageRules.ts` and the requested contract, and move the constants to one shared file that both sides import (or generate from one JSON file, as `src\core\jobDetection\rules\portals.json` already does for portals).
4. The 60-second in-memory dedupe in `detectorCoordinator.ts` should defer to backend idempotency once events are persisted.
5. Stage events need a progress table or a JSON column on the application. This is a schema change and needs an Alembic migration (the module already has `migrations/versions`).

---

## 7. Proposed contract (v1)

### Bands (client, UI and send gating; server remains authoritative)
- **< 60 (IGNORE / MONITOR):** no popup, no network. Local only.
- **60–69 (SILENT):** no popup. Send one `detected` event with canonical URL, score, band, reason codes, and family counts. No snapshot, no title text.
- **70–80 (PROMPT):** show the identity popup. Hold the candidate in `chrome.storage.session` as a pending candidate. Send `detected` with identity fields only after the user accepts or after a stage event arrives. Declined candidates are not sent.
- **> 80 (ELIGIBLE):** stage events are sent (`stage_started`, `field_inventory`, `stage_completed`, `submit_attempted`, `confirmation_seen`) in batches. The server may create or update the application record, subject to the backend gate.

### Event envelope (v1)
```
{
  "eventId": "uuid-v4",               // unique per event, reused on retry
  "idempotencyKey": "<sessionId>:<type>:<stage>:<canonicalUrlHash>",
  "sessionId": "uuid-v4",
  "seq": 17,                          // per-session monotonic counter
  "type": "stage_completed",
  "schemaVersion": 1,
  "ruleSetVersion": "v1",
  "clientTs": "2026-12-01T10:00:00Z",
  "score": { "overall": 84, "band": "ELIGIBLE" },
  "reasons": ["PORTAL_RECOGNIZED", "FORM_DETECTED"],
  "families": { "identity": 2, "form": 3, "submission": 0, "confirmation": 0 },
  "payload": { ... type-specific, allowlisted ... }
}
```

### Batching and retry
- Batch up to 20 events or 64 KB per request (well under Amplitude's and Segment's limits). Flush at `submit_attempted`, `confirmation_seen`, and on a 5-second idle timer.
- Retry: 5xx, 429, network error, and timeout retry with exponential backoff and jitter, reusing the existing `backoffDelayMs` with jitter added and a maximum of 8 attempts, then park for 24 hours. Other 4xx: drop the rejected events, log a count, keep the rest. Keys are never regenerated.
- Use `chrome.alarms` (minimum 30 seconds, Chrome 120+) to flush the queue after the service worker restarts; do not rely on timers.

### What the frontend sends at each step
| Step | Sent | Not sent |
|---|---|---|
| Detected (SILENT) | canonical URL, score, band, reasons, family counts | snapshot, page text |
| Detected (PROMPT, after accept) | above plus title, company as allowlisted fields | form values |
| stage_started | stage index, stage kind, field count | field values |
| field_inventory | field name, type, required flag, option count; demographic presence only | any value, demographic answers |
| stage_completed | stage index, fields completed count, validation error count | values |
| submit_attempted | stage index, bounded button label | values |
| confirmation_seen | rule IDs and bounded confirmation text (scrubbed) | full page |
| dom_snapshot | only when required (see section 2 rule) | unsanitized DOM |

### When the backend fetches vs when the frontend passes a snapshot
- Backend fetch: public, unauthenticated, canonical listing URL, for enrichment, cached, robots-compliant.
- Frontend snapshot: any session-bound page, and any listing the backend cannot fetch (login wall, bot block). Never for a refetch after submission.

### Phased rollout
- **Phase 0 (fixes, no behaviour change):** unify band constants; remove the time-based idempotency fallback; add `extra="forbid"` to browser-event models after checking current state; write the canary test for outbound payloads.
- **Phase 1:** add the envelope fields and `seq`; map events onto existing types; send only `detected`, `submit_attempted`, `confirmation_seen`. Backend dedupes on `idempotencyKey` and stores progress by `seq`.
- **Phase 2:** add stage events and `field_inventory` with the progress table (migration). Batching and `chrome.alarms` flush.
- **Phase 3:** dom_snapshot on demand, server-side re-scoring with `ruleSetVersion`, and the server fetch for public listings with the existing scraper. Measure fetch block rates.
- **Phase 4:** tune thresholds on labeled sessions; publish metrics on mismatch between client band and server score.

---

## Source list
- Stripe, Idempotent requests: https://docs.stripe.com/api/idempotent_requests
- Stripe, Idempotency: https://docs.stripe.com/idempotency
- Amplitude, Batch and retry HTTP V2 API requests: https://amplitude.com/docs/apis/analytics/http-api-batching-retries
- Twilio Segment, HTTP API source: https://www.twilio.com/docs/segment/connections/sources/catalog/libraries/server/http-api
- Segment blog, exactly-once delivery: https://segment.com/blog/exactly-once-delivery
- microservices.io, Idempotent Consumer: https://microservices.io/patterns/communication-style/idempotent-consumer.html
- OWASP Web Frontend Security Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Web_Frontend_Security_Cheat_Sheet.html
- OWASP Secure Coding Practices, checklist (via search snippet): https://owasp.org/www-project-secure-coding-practices-quick-reference-guide/stable-en/02-checklist/05-checklist
- MITRE CWE-602: https://cwe.mitre.org/data/definitions/602
- Chrome, Service worker lifecycle: https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle
- Chrome, storage API: https://developer.chrome.com/docs/extensions/reference/api/storage
- ApplyTrack docs (vendor): https://mintlify.com/philtechphilips/applytrack/extension/usage
- Jobossy listing (vendor): https://chromewebstore.google.com/detail/jobossy/ikbklofpkopbljohhajgiohhkpcdfege
- ITrackApply listing (vendor): https://chromewebstore.google.com/detail/itrackapply/jbilaigpjdbljgafemjhocndajnlpgjg

Codebase references (repo paths, not web):
- `server\app\modules\job_assistant\domain\confidence.py`
- `server\app\modules\job_assistant\domain\applications.py`
- `server\app\modules\job_assistant\application\intelligence.py`
- `server\app\modules\job_assistant\adapters\inbound\http.py`
- `server\app\modules\job_assistant\adapters\outbound\models.py`
- `server\app\modules\job_assistant\adapters\outbound\scraper.py`
- `src\core\jobDetection\eventQueue.ts`
- `src\core\jobDetection\pageRules.ts`
- `src\core\jobDetection\pageIdentity.ts`
- `src\chrome\background\backend\handlers.ts`
- `src\chrome\background\jobAssistant\detectorCoordinator.ts`
- `src\chrome\content\jobDetector\index.ts`
