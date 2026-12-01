# Chain-based job application detection

Status: **implemented** (2026-12-01). This extends the existing Job Assistant detector; it does not replace `/api/v1/ja/*`.

## Pipeline

1. **Listing / detail** — `pageDetector.ts` scores listing and posting pages with explainable 7-dimension evidence (`confidenceEngine.ts`). Twenty non-job classes (search, tracker, alerts, legal, blog, …) subtract from those scores.
2. **Apply action** — `applyRules.ts` dictionary plus container/href context. Listing “Apply” is not a final submit.
3. **Session chain** — `sessionChain.ts` + `chrome.storage.session`. Cross-tab/redirect/iframe handoff reuses the session only when title/company/requisition agree.
4. **Form + review** — semantic 12-group dictionary, autofill provenance from Form Memory, multi-step tracker, review-page detector (`REVIEW_MODE_WITH_EDITABLE_FIELDS`).
5. **Two-tier submit** — identity ≥ 70% + final Apply → Kanban **Applied** / `SUBMISSION_PENDING`. Confirmation page or Gmail match → **Confirmed** / `EMAIL_CONFIRMED`.
6. **Email** — durable `ja_email_verification_tasks` worker (3 / 5 / 10 / 30 minutes), Gmail deep links, 17 lifecycle types mapped onto the 9 Kanban columns via `detail_status`.

## Persistence

| Store | What |
| --- | --- |
| `chrome.storage.session` | Per-job chain sessions (mismatch guard) |
| `ja_detection_sessions` | Server copy of chain + evidence |
| `ja_email_verification_tasks` | Retrying Gmail verification |
| `ja_applications.submission_status` / `detail_status` / `detection_evidence` | Two-tier + 17-status spine |

## APIs (all under `/api/v1/ja`)

- `POST /detection/sessions`, `GET /detection/sessions/{id}`
- `GET /applications/{id}/timeline`
- `POST /email-verification/schedule`, `GET /email-verification/{id}`
- Existing `POST /jobs/save-detected` and `POST /jobs/mark-applied-detected` (applied now schedules verification)

## UI

In-page cards: **Job detected**, **Tracking active**, **Application submitted**. Application drawer: unified timeline, verification badges, Open Email, collapsible “Why detected?”.
