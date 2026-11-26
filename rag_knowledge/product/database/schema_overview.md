---
document_id: database_schema_overview
document_type: database_schema
module: database
tool: backend
category: database
subcategory: schema
route: /api/v1/meta/health
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - server/app/modules/ai/adapters/outbound/models.py
  - server/app/modules/audit/adapters/outbound/models.py
  - server/app/modules/auth/adapters/outbound/models.py
  - server/app/modules/chat/adapters/outbound/models.py
  - server/app/modules/discovery/adapters/outbound/models.py
  - server/app/modules/email/adapters/outbound/models.py
  - server/app/modules/files/adapters/outbound/models.py
  - server/app/modules/flags/adapters/outbound/models.py
  - server/app/modules/job_assistant/adapters/outbound/models.py
  - server/app/modules/notifications/adapters/outbound/models.py
  - server/app/modules/rag/adapters/outbound/models.py
  - server/app/modules/users/adapters/outbound/models.py
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Backend Database Schema Overview

Browser Tool Box uses SQLAlchemy 2 Async with Alembic multi-branch migrations supporting **SQLite** (local dev under `server/var/`) and **MySQL 8** (production). All primary keys use UUIDv7 stored as `CHAR(36)`.

## Summary (56 Tables across 12 Owners)

- **`ai`** (2): `ai_runs`, `ai_cache`
- **`audit`** (1): `audit_logs`
- **`auth`** (4): `auth_sessions`, `auth_refresh_tokens`, `auth_tokens`, `auth_identities`
- **`chat`** (2): `chat_conversations`, `chat_messages`
- **`discovery`** (11): `disc_saved_searches`, `disc_listings`, `disc_watchlist`, `disc_search_profiles`, `disc_keyword_strategies`, `disc_company_watchlist`, `disc_discovered_jobs`, `disc_search_tasks`, `disc_search_source_runs`, `disc_search_results`, `disc_discovery_events`
- **`email`** (4): `em_accounts`, `em_sync_checkpoints`, `em_messages`, `em_sync_logs`
- **`files`** (1): `fi_uploads`
- **`flags`** (1): `feature_flags`
- **`job_assistant`** (24): `ja_profiles`, `ja_profile_experiences`, `ja_profile_educations`, `ja_profile_skills`, `ja_resumes`, `ja_resume_versions`, `ja_job_match_analyses`, `ja_ats_analyses`, `ja_resume_improvements`, `ja_answer_bank`, `ja_companies`, `ja_jobs`, `ja_applications`, `ja_application_events`, `ja_contacts`, `ja_application_contacts`, `ja_interviews`, `ja_tasks_reminders`, `ja_capture_candidates`, `ja_application_form_snapshots`, `ja_documents`, `ja_stats_daily`, `ja_detection_settings`, `ja_browser_events`
- **`notifications`** (1): `ntf_notifications`
- **`rag`** (2): `rag_chunks`, `rag_product_chunks`
- **`users`** (3): `users`, `user_roles`, `user_settings`

## Non-Job-Assistant Tables

## Module: `ai`

### `ai_runs` (`AiRunRow` — owner: `ai`)
- **Source**: `server/app/modules/ai/adapters/outbound/models.py`
- **Inherited Columns**: id (PK, UUIDv7)
- **Columns**:
  - `user_id`: `String(ID_LENGTH)` (nullable, indexed)
  - `task`: `String(120)` (NOT NULL)
  - `provider`: `String(32)` (NOT NULL)
  - `model`: `String(120)` (NOT NULL)
  - `status`: `String(16)` (NOT NULL)
  - `prompt_tokens`: `Integer` (NOT NULL)
  - `completion_tokens`: `Integer` (NOT NULL)
  - `cached`: `Boolean` (NOT NULL)
  - `meta`: `'metadata'` (NOT NULL)
  - `created_at`: `UTCDateTime()` (NOT NULL)
- **Indexes**: `Index('ix_ai_runs_user_id_created_at', 'user_id', 'created_at')`

### `ai_cache` (`AiCacheRow` — owner: `ai`)
- **Source**: `server/app/modules/ai/adapters/outbound/models.py`
- **Columns**:
  - `cache_key`: `String(64)` (PK, NOT NULL)
  - `payload`: `JsonType` (NOT NULL)
  - `expires_at`: `UTCDateTime()` (NOT NULL, indexed)

## Module: `audit`

### `audit_logs` (`AuditLogRow` — owner: `audit`)
- **Source**: `server/app/modules/audit/adapters/outbound/models.py`
- **Inherited Columns**: id (PK, UUIDv7)
- **Columns**:
  - `action`: `String(120)` (NOT NULL)
  - `actor_id`: `String(ID_LENGTH)` (nullable, indexed)
  - `actor_type`: `String(16)` (NOT NULL)
  - `target_type`: `String(60)` (nullable)
  - `target_id`: `String(ID_LENGTH)` (nullable, indexed)
  - `outcome`: `String(16)` (NOT NULL)
  - `changed_keys`: `JsonType` (NOT NULL)
  - `meta`: `'metadata'` (NOT NULL)
  - `request_id`: `String(64)` (nullable)
  - `ip_fingerprint`: `String(32)` (nullable)
  - `created_at`: `UTCDateTime()` (NOT NULL)
- **Indexes**: `Index('ix_audit_logs_created_at_id', 'created_at', 'id')`, `Index('ix_audit_logs_action_created_at', 'action', 'created_at')`

## Module: `auth`

### `auth_sessions` (`SessionRow` — owner: `auth`)
- **Source**: `server/app/modules/auth/adapters/outbound/models.py`
- **Inherited Columns**: id (PK, UUIDv7)
- **Columns**:
  - `user_id`: `String(ID_LENGTH)` (NOT NULL, FK -> users.id)
  - `remember`: `Boolean` (NOT NULL)
  - `created_at`: `UTCDateTime()` (NOT NULL)
  - `last_seen_at`: `UTCDateTime()` (NOT NULL)
  - `expires_at`: `UTCDateTime()` (NOT NULL)
  - `revoked_at`: `UTCDateTime()` (nullable)
  - `revoke_reason`: `String(40)` (nullable)
  - `ip_fingerprint`: `String(64)` (nullable)
  - `user_agent`: `String(200)` (nullable)
- **Indexes**: `Index('ix_auth_sessions_user_active', 'user_id', 'revoked_at')`

### `auth_refresh_tokens` (`RefreshTokenRow` — owner: `auth`)
- **Source**: `server/app/modules/auth/adapters/outbound/models.py`
- **Inherited Columns**: id (PK, UUIDv7)
- **Columns**:
  - `session_id`: `String(ID_LENGTH)` (NOT NULL, indexed, FK -> auth_sessions.id)
  - `token_hash`: `String(HASH_LENGTH)` (NOT NULL, unique)
  - `parent_id`: `String(ID_LENGTH)` (nullable)
  - `created_at`: `UTCDateTime()` (NOT NULL)
  - `expires_at`: `UTCDateTime()` (NOT NULL)
  - `used_at`: `UTCDateTime()` (nullable)
  - `revoked_at`: `UTCDateTime()` (nullable)

### `auth_tokens` (`OneTimeTokenRow` — owner: `auth`)
- **Source**: `server/app/modules/auth/adapters/outbound/models.py`
- **Inherited Columns**: id (PK, UUIDv7)
- **Columns**:
  - `purpose`: `String(24)` (NOT NULL)
  - `user_id`: `String(ID_LENGTH)` (NOT NULL, FK -> users.id)
  - `token_hash`: `String(HASH_LENGTH)` (NOT NULL)
  - `created_at`: `UTCDateTime()` (NOT NULL)
  - `expires_at`: `UTCDateTime()` (NOT NULL)
  - `consumed_at`: `UTCDateTime()` (nullable)
  - `details`: `JsonType` (nullable)
- **Unique Constraints**: `UniqueConstraint('purpose', 'token_hash')`
- **Indexes**: `Index('ix_auth_tokens_user_purpose', 'user_id', 'purpose', 'created_at')`

### `auth_identities` (`IdentityRow` — owner: `auth`)
- **Source**: `server/app/modules/auth/adapters/outbound/models.py`
- **Inherited Columns**: id (PK, UUIDv7)
- **Columns**:
  - `provider`: `String(20)` (NOT NULL)
  - `subject`: `String(255)` (NOT NULL)
  - `user_id`: `String(ID_LENGTH)` (NOT NULL, indexed, FK -> users.id)
  - `created_at`: `UTCDateTime()` (NOT NULL)
- **Unique Constraints**: `UniqueConstraint('provider', 'subject')`

## Module: `chat`

### `chat_conversations` (`ChatConversationRow` — owner: `chat`)
- **Source**: `server/app/modules/chat/adapters/outbound/models.py`
- **Inherited Columns**: id (PK, UUIDv7), created_at, updated_at, deleted_at (soft delete), version, user_id (FK -> users.id, CASCADE)
- **Columns**:
  - `title`: `String(200)` (nullable)

### `chat_messages` (`ChatMessageRow` — owner: `chat`)
- **Source**: `server/app/modules/chat/adapters/outbound/models.py`
- **Inherited Columns**: id (PK, UUIDv7)
- **Columns**:
  - `conversation_id`: `String(ID_LENGTH)` (NOT NULL, indexed, FK -> chat_conversations.id)
  - `user_id`: `String(ID_LENGTH)` (NOT NULL, indexed, FK -> users.id)
  - `role`: `String(16)` (NOT NULL)
  - `content`: `Text` (NOT NULL)
  - `created_at`: `UTCDateTime()` (NOT NULL)

## Module: `discovery`

### `disc_saved_searches` (`DiscSavedSearchRow` — owner: `discovery`)
- **Source**: `server/app/modules/discovery/adapters/outbound/models.py`
- **Columns**:
  - `name`: `String(120)` (NOT NULL)
  - `source`: `String(40)` (NOT NULL)
  - `query`: `String(240)` (NOT NULL)
  - `filters`: `JsonType` (NOT NULL)
  - `enabled`: `Boolean` (NOT NULL)

### `disc_listings` (`DiscListingRow` — owner: `discovery`)
- **Source**: `server/app/modules/discovery/adapters/outbound/models.py`
- **Columns**:
  - `source`: `String(40)` (NOT NULL, indexed)
  - `external_id`: `String(120)` (NOT NULL)
  - `title`: `String(240)` (NOT NULL)
  - `company`: `String(160)` (nullable)
  - `location`: `String(160)` (nullable)
  - `url`: `Text()` (nullable)
  - `dedupe_hash`: `String(64)` (NOT NULL, indexed)
  - `posted_at`: `UTCDateTime()` (nullable)
  - `raw`: `JsonType` (NOT NULL)
- **Unique Constraints**: `UniqueConstraint('user_id', 'dedupe_hash', name='uq_disc_listings_user_hash')`

### `disc_watchlist` (`DiscWatchlistRow` — owner: `discovery`)
- **Source**: `server/app/modules/discovery/adapters/outbound/models.py`
- **Inherited Columns**: user_id (FK -> users.id, CASCADE), id (PK, UUIDv7)
- **Columns**:
  - `listing_id`: `String(ID_LENGTH)` (NOT NULL, FK -> disc_listings.id)
  - `created_at`: `UTCDateTime()` (NOT NULL)
- **Unique Constraints**: `UniqueConstraint('user_id', 'listing_id', name='uq_disc_watchlist_user_listing')`

### `disc_search_profiles` (`DiscSearchProfileRow` — owner: `discovery`)
- **Source**: `server/app/modules/discovery/adapters/outbound/models.py`
- **Columns**:
  - `name`: `String(140)` (NOT NULL)
  - `is_active`: `Boolean` (NOT NULL)
  - `resume_id`: `String(ID_LENGTH)` (nullable, indexed)
  - `professional_profile`: `JsonType` (NOT NULL)
  - `job_preferences`: `JsonType` (NOT NULL)
  - `search_preferences`: `JsonType` (NOT NULL)
  - `matching_weights`: `JsonType` (NOT NULL)
  - `search_frequency`: `String(24)` (NOT NULL)
  - `recurring_paused`: `Boolean` (NOT NULL)
  - `last_run_at`: `UTCDateTime()` (nullable)
  - `next_run_at`: `UTCDateTime()` (nullable, indexed)

### `disc_keyword_strategies` (`DiscKeywordStrategyRow` — owner: `discovery`)
- **Source**: `server/app/modules/discovery/adapters/outbound/models.py`
- **Inherited Columns**: user_id (FK -> users.id, CASCADE), created_at, updated_at, id (PK, UUIDv7)
- **Columns**:
  - `profile_id`: `String(ID_LENGTH)` (NOT NULL, indexed, FK -> disc_search_profiles.id)
  - `primary_titles`: `JsonType` (NOT NULL)
  - `alternative_titles`: `JsonType` (NOT NULL)
  - `required_skills`: `JsonType` (NOT NULL)
  - `preferred_skills`: `JsonType` (NOT NULL)
  - `keyword_combinations`: `JsonType` (NOT NULL)
  - `boolean_queries`: `JsonType` (NOT NULL)
  - `excluded_keywords`: `JsonType` (NOT NULL)
  - `location_queries`: `JsonType` (NOT NULL)
  - `reasoning`: `Text()` (nullable)
  - `source_mode`: `String(32)` (NOT NULL)
  - `model_version`: `String(80)` (nullable)
  - `approved`: `Boolean` (NOT NULL)

### `disc_company_watchlist` (`DiscCompanyWatchlistRow` — owner: `discovery`)
- **Source**: `server/app/modules/discovery/adapters/outbound/models.py`
- **Columns**:
  - `company_name`: `String(160)` (NOT NULL)
  - `normalized_name`: `String(160)` (NOT NULL, indexed)
  - `company_domain`: `String(255)` (nullable)
  - `website_url`: `String(500)` (nullable)
  - `careers_url`: `String(500)` (nullable)
  - `ats_type`: `String(40)` (nullable)
  - `board_token`: `String(160)` (nullable)
  - `last_discovered_at`: `UTCDateTime()` (nullable)
  - `last_status`: `String(32)` (NOT NULL)
- **Unique Constraints**: `UniqueConstraint('user_id', 'normalized_name', name='uq_disc_company_watch_user_name')`

### `disc_discovered_jobs` (`DiscDiscoveredJobRow` — owner: `discovery`)
- **Source**: `server/app/modules/discovery/adapters/outbound/models.py`
- **Columns**:
  - `source`: `String(40)` (NOT NULL, indexed)
  - `source_job_id`: `String(160)` (NOT NULL)
  - `source_capability`: `String(32)` (NOT NULL)
  - `job_title`: `String(240)` (NOT NULL)
  - `normalized_title`: `String(240)` (NOT NULL, indexed)
  - `company_name`: `String(160)` (nullable)
  - `normalized_company`: `String(160)` (nullable, indexed)
  - `company_domain`: `String(255)` (nullable, indexed)
  - `company_logo_url`: `String(500)` (nullable)
  - `location`: `String(200)` (nullable)
  - `work_mode`: `String(32)` (nullable)
  - `employment_type`: `String(48)` (nullable)
  - `experience_required`: `String(120)` (nullable)
  - `experience_min_years`: `Float()` (nullable)
  - `experience_max_years`: `Float()` (nullable)
  - `salary_range`: `String(160)` (nullable)
  - `salary_min`: `Integer` (nullable)
  - `salary_max`: `Integer` (nullable)
  - `salary_currency`: `String(12)` (nullable)
  - `job_category`: `String(80)` (nullable)
  - `job_description`: `Text()` (nullable)
  - `ai_summary`: `Text()` (nullable)
  - `required_skills`: `JsonType` (NOT NULL)
  - `preferred_skills`: `JsonType` (NOT NULL)
  - `job_url`: `String(1000)` (nullable)
  - `canonical_url`: `String(1000)` (nullable, indexed)
  - `requisition_id`: `String(120)` (nullable, indexed)
  - `posted_at`: `UTCDateTime()` (nullable, indexed)
  - `first_seen_at`: `UTCDateTime()` (NOT NULL)
  - `last_verified_at`: `UTCDateTime()` (NOT NULL)
  - `availability_status`: `String(24)` (NOT NULL)
  - `content_hash`: `String(64)` (NOT NULL, indexed)
  - `dedupe_key`: `String(64)` (NOT NULL, indexed)
  - `data_origin`: `String(24)` (NOT NULL)
  - `provenance`: `JsonType` (NOT NULL)
- **Unique Constraints**: `UniqueConstraint('user_id', 'dedupe_key', name='uq_disc_discovered_jobs_user_dedupe')`
- **Indexes**: `Index('ix_disc_discovered_jobs_user_src_id', 'user_id', 'source', 'source_job_id')`

### `disc_search_tasks` (`DiscSearchTaskRow` — owner: `discovery`)
- **Source**: `server/app/modules/discovery/adapters/outbound/models.py`
- **Inherited Columns**: user_id (FK -> users.id, CASCADE), created_at, updated_at, id (PK, UUIDv7)
- **Columns**:
  - `search_profile_id`: `String(ID_LENGTH)` (nullable, indexed)
  - `resume_id`: `String(ID_LENGTH)` (nullable)
  - `resume_version_id`: `String(ID_LENGTH)` (nullable)
  - `trigger_kind`: `String(24)` (NOT NULL)
  - `priority`: `String(16)` (NOT NULL)
  - `search_status`: `String(32)` (NOT NULL, indexed)
  - `current_stage`: `String(40)` (NOT NULL)
  - `progress_percentage`: `Integer` (NOT NULL)
  - `total_sources`: `Integer` (NOT NULL)
  - `completed_sources`: `Integer` (NOT NULL)
  - `failed_sources`: `Integer` (NOT NULL)
  - `total_jobs_discovered`: `Integer` (NOT NULL)
  - `jobs_deduplicated`: `Integer` (NOT NULL)
  - `jobs_processed`: `Integer` (NOT NULL)
  - `jobs_failed`: `Integer` (NOT NULL)
  - `jobs_filtered`: `Integer` (NOT NULL)
  - `jobs_matched`: `Integer` (NOT NULL)
  - `jobs_already_applied`: `Integer` (NOT NULL)
  - `cancel_requested`: `Boolean` (NOT NULL)
  - `started_at`: `UTCDateTime()` (nullable)
  - `completed_at`: `UTCDateTime()` (nullable)
  - `keywords_snapshot`: `JsonType` (NOT NULL)
  - `sources_snapshot`: `JsonType` (NOT NULL)
  - `profile_snapshot`: `JsonType` (NOT NULL)
  - `error_summary`: `Text()` (nullable)
- **Indexes**: `Index('ix_disc_search_tasks_user_created', 'user_id', 'created_at')`

### `disc_search_source_runs` (`DiscSearchSourceRunRow` — owner: `discovery`)
- **Source**: `server/app/modules/discovery/adapters/outbound/models.py`
- **Inherited Columns**: user_id (FK -> users.id, CASCADE), created_at, updated_at, id (PK, UUIDv7)
- **Columns**:
  - `search_id`: `String(ID_LENGTH)` (NOT NULL, indexed, FK -> disc_search_tasks.id)
  - `source_id`: `String(40)` (NOT NULL)
  - `capability`: `String(32)` (NOT NULL)
  - `status`: `String(24)` (NOT NULL)
  - `attempts`: `Integer` (NOT NULL)
  - `jobs_found`: `Integer` (NOT NULL)
  - `from_cache`: `Boolean` (NOT NULL)
  - `duration_ms`: `Integer` (nullable)
  - `error_message`: `Text()` (nullable)
  - `started_at`: `UTCDateTime()` (nullable)
  - `completed_at`: `UTCDateTime()` (nullable)
- **Unique Constraints**: `UniqueConstraint('search_id', 'source_id', name='uq_disc_source_runs_search_source')`

### `disc_search_results` (`DiscSearchResultRow` — owner: `discovery`)
- **Source**: `server/app/modules/discovery/adapters/outbound/models.py`
- **Inherited Columns**: user_id (FK -> users.id, CASCADE), created_at, updated_at, id (PK, UUIDv7)
- **Columns**:
  - `search_id`: `String(ID_LENGTH)` (NOT NULL, indexed, FK -> disc_search_tasks.id)
  - `discovered_job_id`: `String(ID_LENGTH)` (NOT NULL, indexed, FK -> disc_discovered_jobs.id)
  - `filter_status`: `String(24)` (NOT NULL, indexed)
  - `filter_reasons`: `JsonType` (NOT NULL)
  - `match_status`: `String(24)` (NOT NULL)
  - `job_match_score`: `Integer` (nullable, indexed)
  - `match_band`: `String(32)` (nullable)
  - `ats_compatibility_score`: `Integer` (nullable, indexed)
  - `required_keyword_coverage`: `Integer` (nullable)
  - `preferred_keyword_coverage`: `Integer` (nullable)
  - `matching_skills`: `JsonType` (NOT NULL)
  - `missing_skills`: `JsonType` (NOT NULL)
  - `match_summary`: `JsonType` (NOT NULL)
  - `ats_summary`: `JsonType` (NOT NULL)
  - `application_status`: `String(32)` (NOT NULL, indexed)
  - `matched_application_id`: `String(ID_LENGTH)` (nullable, indexed)
  - `matched_application_stage`: `String(32)` (nullable)
  - `matched_applied_at`: `UTCDateTime()` (nullable)
  - `application_match_reason`: `String(120)` (nullable)
  - `is_saved`: `Boolean` (NOT NULL, indexed)
  - `is_dismissed`: `Boolean` (NOT NULL, indexed)
  - `analysis_origin`: `String(24)` (NOT NULL)
- **Unique Constraints**: `UniqueConstraint('search_id', 'discovered_job_id', name='uq_disc_search_results_pair')`
- **Indexes**: `Index('ix_disc_search_results_user_score', 'user_id', 'search_id', 'job_match_score')`

### `disc_discovery_events` (`DiscDiscoveryEventRow` — owner: `discovery`)
- **Source**: `server/app/modules/discovery/adapters/outbound/models.py`
- **Inherited Columns**: user_id (FK -> users.id, CASCADE), created_at, updated_at, id (PK, UUIDv7)
- **Columns**:
  - `search_id`: `String(ID_LENGTH)` (nullable, indexed)
  - `event_type`: `String(48)` (NOT NULL)
  - `payload`: `JsonType` (NOT NULL)

## Module: `email`

### `em_accounts` (`EmAccountRow` — owner: `email`)
- **Source**: `server/app/modules/email/adapters/outbound/models.py`
- **Columns**:
  - `address`: `String(320)` (NOT NULL)
  - `provider`: `String(32)` (NOT NULL)
  - `token_ciphertext`: `Text()` (NOT NULL)
  - `token_key_id`: `String(32)` (NOT NULL)
  - `refresh_token_ciphertext`: `Text()` (nullable)
  - `token_expires_at`: `UTCDateTime()` (nullable)
  - `oauth_scopes`: `String(512)` (nullable)
  - `sync_enabled`: `Boolean` (NOT NULL)
  - `preferred_sync_hour_utc`: `Integer` (NOT NULL)
  - `lookback_days`: `Integer` (NOT NULL)
  - `notify_on_updates`: `Boolean` (NOT NULL)
  - `last_error`: `String(400)` (nullable)
  - `consecutive_failures`: `Integer` (NOT NULL)
  - `last_sync_at`: `UTCDateTime()` (nullable)
- **Unique Constraints**: `UniqueConstraint('user_id', 'address', name='uq_em_accounts_user_address')`

### `em_sync_checkpoints` (`EmSyncCheckpointRow` — owner: `email`)
- **Source**: `server/app/modules/email/adapters/outbound/models.py`
- **Inherited Columns**: user_id (FK -> users.id, CASCADE), id (PK, UUIDv7)
- **Columns**:
  - `account_id`: `String(ID_LENGTH)` (NOT NULL, indexed, FK -> em_accounts.id)
  - `last_uid`: `String(64)` (nullable)
  - `history_id`: `String(64)` (nullable)
  - `last_status`: `String(32)` (nullable)
  - `last_error`: `String(400)` (nullable)
  - `last_sync_at`: `UTCDateTime()` (nullable)
  - `created_at`: `UTCDateTime()` (NOT NULL)
  - `updated_at`: `UTCDateTime()` (NOT NULL)
- **Unique Constraints**: `UniqueConstraint('account_id', name='uq_em_sync_checkpoints_account')`

### `em_messages` (`EmMessageRow` — owner: `email`)
- **Source**: `server/app/modules/email/adapters/outbound/models.py`
- **Columns**:
  - `account_id`: `String(ID_LENGTH)` (NOT NULL, indexed, FK -> em_accounts.id)
  - `external_message_id`: `String(160)` (NOT NULL)
  - `thread_id`: `String(160)` (nullable)
  - `sender_name`: `String(200)` (nullable)
  - `sender_email`: `String(320)` (nullable)
  - `recipient_email`: `String(320)` (nullable)
  - `subject`: `String(500)` (NOT NULL)
  - `snippet`: `String(600)` (NOT NULL)
  - `received_at`: `UTCDateTime()` (nullable)
  - `email_type`: `String(40)` (NOT NULL)
  - `suggested_status`: `String(32)` (nullable)
  - `classification_confidence`: `Float()` (nullable)
  - `match_confidence`: `Float()` (nullable)
  - `match_state`: `String(24)` (NOT NULL)
  - `match_tier`: `String(40)` (nullable)
  - `matched_application_id`: `String(ID_LENGTH)` (nullable)
  - `extracted_company`: `String(160)` (nullable)
  - `extracted_role`: `String(240)` (nullable)
  - `extracted_reference_id`: `String(120)` (nullable)
  - `extracted_payload`: `JsonType` (NOT NULL)
  - `applied_to_application`: `Boolean` (NOT NULL)
  - `conflict_reason`: `String(300)` (nullable)
  - `summary`: `String(400)` (nullable)
- **Unique Constraints**: `UniqueConstraint('user_id', 'account_id', 'external_message_id', name='uq_em_messages_user_account_ext')`
- **Indexes**: `Index('ix_em_messages_user_match', 'user_id', 'match_state')`, `Index('ix_em_messages_user_app', 'user_id', 'matched_application_id')`

### `em_sync_logs` (`EmSyncLogRow` — owner: `email`)
- **Source**: `server/app/modules/email/adapters/outbound/models.py`
- **Inherited Columns**: user_id (FK -> users.id, CASCADE), id (PK, UUIDv7)
- **Columns**:
  - `account_id`: `String(ID_LENGTH)` (NOT NULL, indexed, FK -> em_accounts.id)
  - `trigger`: `String(24)` (NOT NULL)
  - `status`: `String(24)` (NOT NULL)
  - `messages_fetched`: `Integer` (NOT NULL)
  - `messages_new`: `Integer` (NOT NULL)
  - `job_emails_found`: `Integer` (NOT NULL)
  - `applications_updated`: `Integer` (NOT NULL)
  - `review_items_created`: `Integer` (NOT NULL)
  - `conflicts_found`: `Integer` (NOT NULL)
  - `error_message`: `String(400)` (nullable)
  - `started_at`: `UTCDateTime()` (NOT NULL)
  - `finished_at`: `UTCDateTime()` (nullable)
- **Indexes**: `Index('ix_em_sync_logs_user_started', 'user_id', 'started_at')`

## Module: `files`

### `fi_uploads` (`FileUploadRow` — owner: `files`)
- **Source**: `server/app/modules/files/adapters/outbound/models.py`
- **Inherited Columns**: id (PK, UUIDv7), created_at, updated_at, deleted_at (soft delete), version, user_id (FK -> users.id, CASCADE)
- **Columns**:
  - `filename`: `String(255)` (NOT NULL)
  - `content_type`: `String(120)` (NOT NULL)
  - `size_bytes`: `Integer` (NOT NULL)
  - `storage_key`: `String(500)` (NOT NULL)
  - `status`: `String(16)` (NOT NULL)

## Module: `flags`

### `feature_flags` (`FeatureFlagRow` — owner: `flags`)
- **Source**: `server/app/modules/flags/adapters/outbound/models.py`
- **Inherited Columns**: id (PK, UUIDv7)
- **Columns**:
  - `key`: `String(120)` (NOT NULL)
  - `scope`: `String(8)` (NOT NULL)
  - `subject`: `String(ID_LENGTH)` (NOT NULL)
  - `enabled`: `Boolean` (NOT NULL)
  - `note`: `String(240)` (nullable)
  - `updated_by`: `String(ID_LENGTH)` (nullable)
  - `updated_at`: `UTCDateTime()` (NOT NULL)
- **Unique Constraints**: `UniqueConstraint('key', 'scope', 'subject')`

## Module: `notifications`

### `ntf_notifications` (`NotificationRow` — owner: `notifications`)
- **Source**: `server/app/modules/notifications/adapters/outbound/models.py`
- **Inherited Columns**: id (PK, UUIDv7), created_at, updated_at, deleted_at (soft delete), version, user_id (FK -> users.id, CASCADE)
- **Columns**:
  - `kind`: `String(40)` (NOT NULL)
  - `title`: `String(200)` (NOT NULL)
  - `body`: `Text` (NOT NULL)
  - `read_at`: `UTCDateTime()` (nullable)

## Module: `rag`

### `rag_chunks` (`RagChunkRow` — owner: `rag`)
- **Source**: `server/app/modules/rag/adapters/outbound/models.py`
- **Inherited Columns**: id (PK, UUIDv7), created_at, updated_at, deleted_at (soft delete), version, user_id (FK -> users.id, CASCADE)
- **Columns**:
  - `source_id`: `String(80)` (NOT NULL)
  - `document_id`: `String(120)` (NOT NULL)
  - `position`: `Integer` (NOT NULL)
  - `text`: `Text` (NOT NULL)
  - `embedding`: `JsonType` (nullable)
- **Unique Constraints**: `UniqueConstraint('user_id', 'source_id', 'document_id', 'position', name='uq_rag_chunks_user_doc_pos')`
- **Indexes**: `Index('ix_rag_chunks_user_source', 'user_id', 'source_id')`

### `rag_product_chunks` (`RagProductChunkRow` — owner: `rag`)
- **Source**: `server/app/modules/rag/adapters/outbound/models.py`
- **Inherited Columns**: id (PK, UUIDv7), created_at, updated_at, deleted_at (soft delete), version
- **Columns**:
  - `source_id`: `String(80)` (NOT NULL)
  - `document_id`: `String(160)` (NOT NULL)
  - `position`: `Integer` (NOT NULL)
  - `section_title`: `String(200)` (NOT NULL)
  - `text`: `Text` (NOT NULL)
  - `metadata_json`: `JsonType` (NOT NULL)
  - `content_hash`: `String(64)` (NOT NULL)
  - `embedding`: `JsonType` (nullable)
- **Unique Constraints**: `UniqueConstraint('source_id', 'document_id', 'position', name='uq_rag_product_chunks_doc_pos')`
- **Indexes**: `Index('ix_rag_product_chunks_source', 'source_id')`, `Index('ix_rag_product_chunks_doc', 'document_id')`

## Module: `users`

### `users` (`UserRow` — owner: `users`)
- **Source**: `server/app/modules/users/adapters/outbound/models.py`
- **Inherited Columns**: created_at, updated_at, id (PK, UUIDv7)
- **Columns**:
  - `email`: `String(320)` (NOT NULL, unique)
  - `email_verified_at`: `UTCDateTime()` (nullable)
  - `display_name`: `String(120)` (nullable)
  - `password_hash`: `String(255)` (nullable)
  - `status`: `String(16)` (NOT NULL)
  - `must_change_password`: `Boolean` (NOT NULL)
  - `failed_login_count`: `Integer` (NOT NULL)
  - `locked_until`: `UTCDateTime()` (nullable)
  - `last_login_at`: `UTCDateTime()` (nullable)
  - `perm_version`: `Integer` (NOT NULL)

### `user_roles` (`UserRoleRow` — owner: `users`)
- **Source**: `server/app/modules/users/adapters/outbound/models.py`
- **Columns**:
  - `user_id`: `String(ID_LENGTH)` (PK, NOT NULL, FK -> users.id)
  - `role`: `String(32)` (PK, NOT NULL)
  - `granted_by`: `String(ID_LENGTH)` (nullable)
  - `granted_at`: `UTCDateTime()` (NOT NULL)

### `user_settings` (`UserSettingRow` — owner: `users`)
- **Source**: `server/app/modules/users/adapters/outbound/models.py`
- **Columns**:
  - `user_id`: `String(ID_LENGTH)` (PK, NOT NULL, FK -> users.id)
  - `namespace`: `String(40)` (PK, NOT NULL)
  - `data`: `JsonType` (NOT NULL)
  - `version`: `Integer` (NOT NULL)
  - `updated_at`: `UTCDateTime()` (NOT NULL)

## Alembic Migrations

- `c80deb2ca717` (branch: `["core"]`): initial core tables — `server/app/core/db/migrations/versions/c80deb2ca717_initial_core_tables.py`
- `f82ad4b91c30` (branch: `["ai"]`): initial ai tables — `server/app/modules/ai/migrations/versions/f82ad4b91c30_initial_ai_tables.py`
- `cf6660b442b1` (branch: `["audit"]`): initial audit tables — `server/app/modules/audit/migrations/versions/cf6660b442b1_initial_audit_tables.py`
- `d57e95b8a76f` (branch: `["auth"]`): initial auth tables — `server/app/modules/auth/migrations/versions/d57e95b8a76f_initial_auth_tables.py`
- `f527b3c9d021` (branch: `["chat"]`): initial chat tables — `server/app/modules/chat/migrations/versions/f52g7b3c9d02_initial_chat_tables.py`
- `8b0d2f4a6c8e` (branch: `null`): discovery engine profiles, keyword strategies, tasks, jobs, results and events — `server/app/modules/discovery/migrations/versions/8b0d2f4a6c8e_discovery_engine_tables.py`
- `a1b2c3d4e5f6` (branch: `["discovery"]`): initial discovery tables — `server/app/modules/discovery/migrations/versions/a1b2c3d4e5f6_initial_discovery_tables.py`
- `b2c3d4e5f6a7` (branch: `["email"]`): initial email tables — `server/app/modules/email/migrations/versions/b2c3d4e5f6a7_initial_email_tables.py`
- `e5f6a7b8c9d0` (branch: `null`): email intelligence tables and oauth sync fields — `server/app/modules/email/migrations/versions/e5f6a7b8c9d0_email_intelligence.py`
- `b749d5e1f224` (branch: `["files"]`): initial fi tables — `server/app/modules/files/migrations/versions/b749d5e1f224_initial_fi_tables.py`
- `76476f884375` (branch: `["flags"]`): initial flags tables — `server/app/modules/flags/migrations/versions/76476f884375_initial_flags_tables.py`
- `5cb9ad48e8cb` (branch: `["job_assistant"]`): initial ja tables — `server/app/modules/job_assistant/migrations/versions/5cb9ad48e8cb_initial_ja_tables.py`
- `7a9c1e3b5d7f` (branch: `null`): ja resume intelligence, versioning, hybrid match, ats and improvements — `server/app/modules/job_assistant/migrations/versions/7a9c1e3b5d7f_ja_resume_intelligence.py`
- `9c1e3b5d7f01` (branch: `null`): align job assistant column lengths with ORM models — `server/app/modules/job_assistant/migrations/versions/9c1e3b5d7f01_ja_column_length_alignment.py`
- `c3d4e5f6a7b8` (branch: `null`): ja stats daily read model — `server/app/modules/job_assistant/migrations/versions/c3d4e5f6a7b8_ja_stats_daily.py`
- `d4e5f6a7b8c9` (branch: `null`): ja detection intelligence, enrichment fields, settings and browser events — `server/app/modules/job_assistant/migrations/versions/d4e5f6a7b8c9_ja_detection_intelligence.py`
- `a638c4d0e113` (branch: `["notifications"]`): initial ntf tables — `server/app/modules/notifications/migrations/versions/a638c4d0e113_initial_ntf_tables.py`
- `e41f6a2b8c01` (branch: `["rag"]`): initial rag tables — `server/app/modules/rag/migrations/versions/e41f6a2b8c01_initial_rag_tables.py`
- `f63a8c4d9e02` (branch: `null`): add product knowledge chunks — `server/app/modules/rag/migrations/versions/f63a8c4d9e02_add_product_knowledge_chunks.py`
- `9b4a96377f68` (branch: `["users"]`): initial users tables — `server/app/modules/users/migrations/versions/9b4a96377f68_initial_users_tables.py`
