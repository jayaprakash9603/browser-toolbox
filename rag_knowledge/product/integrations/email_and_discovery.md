---
document_id: integration_email_and_discovery
document_type: integration
module: email
tool: career.job-assistant
category: career
subcategory: integrations
route: /career/job-assistant?tab=settings
implementation_status: partial_stub
source_type: codebase_analysis
source_files:
  - server/app/modules/email/plugin.py
  - server/app/modules/email/adapters/inbound/http.py
  - server/app/modules/discovery/plugin.py
  - server/app/modules/discovery/adapters/inbound/http.py
  - server/app/modules/export/adapters/inbound/http.py
  - server/app/modules/files/adapters/inbound/http.py
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Email Sync, Job Discovery, Export & Files — Actual Implementation Status

This document accurately records which Job Assistant supporting integrations are **implemented** versus **stubbed** in the current codebase so users and the AI assistant receive truthful guidance.

## Email Module (`/api/v1/email/*`) — Classifier Domain Ready, Transport Stubbed

- **Implemented**: SQL persistence tables (`em_accounts`, `em_sync_checkpoints`, `em_messages`), pure-domain application email classifier (`email/domain/classifier.py` covering 12 types including `application_confirmation`, `rejection`, `interview_invitation`, `assessment_received`, `offer_received`) and matcher (`email/domain/matcher.py`), plus REST endpoints for connecting/listing accounts and triggering manual sync.
- **Stubbed / Not Yet Implemented**:
  - `EmailModule` currently binds `ImapStubProvider` rather than a live IMAP/Gmail transport.
  - Gmail OAuth (`POST /api/v1/email/gmail/auth-url`) is referenced in extension background code but is **not implemented** on the server router yet.

## Discovery Module (`/api/v1/discovery/*`) — DB Persistence Real, Feeds Stubbed

- **Implemented**: SQL tables (`disc_saved_searches`, `disc_listings`, `disc_watchlist`), deduplication via `listing_dedupe_hash`, and full CRUD/refresh/watchlist HTTP APIs used by `DiscoveryFeedPanel.tsx`.
- **Stubbed**: Built-in source adapters (`remotive`, `greenhouse_rss`, `lever_feed`) currently generate synthetic stub listings rather than scraping live remote feeds.

## Export Module (`/api/v1/export/*`) — Stubbed

- **Implemented Routes**: `POST /api/v1/export/jobs.csv` (returns stub row `Acme Corp`) and `POST /api/v1/export/import/preview` (stub).
- **Not Implemented Yet**: Excel export (`GET /api/v1/export/applications.xlsx`) referenced in extension background code is not yet implemented on the backend.

## Files Module (`/api/v1/files/*`) — Presigned Stub

- **Implemented**: `fi_uploads` SQL table and presigned upload metadata endpoint returning stub URL `/api/v1/files/stub-upload/...`. Not yet wired to `ResumePanel.tsx` binary file uploads.
