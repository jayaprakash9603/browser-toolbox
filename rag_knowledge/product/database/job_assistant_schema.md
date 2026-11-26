---
document_id: database_job_assistant_schema
document_type: database_schema
module: job_assistant
tool: career.job-assistant
category: career
subcategory: database
route: /career/job-assistant
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - server/app/modules/job_assistant/adapters/outbound/models.py
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Job Assistant Database Schema (`ja_*` Tables)

The `job_assistant` module owns **24 tables** storing user profiles, resumes, answer banks, companies, jobs, applications, status event history, contacts, interviews, reminders, capture candidates, form snapshots, generated documents, and daily stats rollups. All user records are isolated by `user_id` (FK -> `users.id`, `ON DELETE CASCADE`) and use soft delete (`deleted_at`) on `JaEntity` models.

## Personal Data Separation Rule

- Product documentation is stored in `rag_product_chunks` (no `user_id`) and HNSW namespace `rag_product`.
- Live personal Job Assistant queries in the AI Assistant (`ja.applications_summary`, `ja.search_applications`, `ja.interviews_overview`, `ja.skills_analytics`, `ja.reminders_and_followups`) read directly from these SQL tables scoped to the authenticated `user_id` rather than relying on stale embeddings.

### `ja_profiles` (`JaProfileRow` — owner: `job_assistant`)
- **Source**: `server/app/modules/job_assistant/adapters/outbound/models.py`
- **Inherited Columns**: id (PK, UUIDv7), created_at, updated_at, deleted_at (soft delete), version, user_id (FK -> users.id, CASCADE)
- **Columns**:
  - `display_name`: `String(120)` (nullable)
  - `headline`: `String(240)` (nullable)
  - `email`: `String(320)` (nullable)
  - `phone`: `String(40)` (nullable)
  - `location`: `String(160)` (nullable)
  - `linkedin_url`: `String(500)` (nullable)
  - `github_url`: `String(500)` (nullable)
  - `portfolio_url`: `String(500)` (nullable)
  - `work_authorization`: `String(120)` (nullable)
  - `notice_period_days`: `Integer` (nullable)
  - `years_experience`: `Integer` (nullable)
  - `remote_preference`: `String(32)` (nullable)
  - `willing_to_relocate`: `Boolean` (nullable)
  - `default_resume_id`: `String(ID_LENGTH)` (nullable)
  - `extra`: `JsonType` (NOT NULL)

### `ja_profile_experiences` (`JaProfileExperienceRow` — owner: `job_assistant`)
- **Source**: `server/app/modules/job_assistant/adapters/outbound/models.py`
- **Inherited Columns**: user_id (FK -> users.id, CASCADE), created_at, updated_at
- **Columns**:
  - `id`: `String(36) UUIDv7` (PK, NOT NULL)
  - `profile_id`: `String(ID_LENGTH)` (NOT NULL, FK -> ja_profiles.id)
  - `company`: `String(160)` (NOT NULL)
  - `title`: `String(160)` (NOT NULL)
  - `location`: `String(160)` (nullable)
  - `started_on`: `String(16)` (nullable)
  - `ended_on`: `String(16)` (nullable)
  - `description`: `Text()` (nullable)
  - `sort_order`: `Integer` (NOT NULL)

### `ja_profile_educations` (`JaProfileEducationRow` — owner: `job_assistant`)
- **Source**: `server/app/modules/job_assistant/adapters/outbound/models.py`
- **Inherited Columns**: user_id (FK -> users.id, CASCADE), created_at, updated_at
- **Columns**:
  - `id`: `String(36) UUIDv7` (PK, NOT NULL)
  - `profile_id`: `String(ID_LENGTH)` (NOT NULL, FK -> ja_profiles.id)
  - `school`: `String(160)` (NOT NULL)
  - `degree`: `String(120)` (nullable)
  - `field`: `String(120)` (nullable)
  - `started_on`: `String(16)` (nullable)
  - `ended_on`: `String(16)` (nullable)
  - `sort_order`: `Integer` (NOT NULL)

### `ja_profile_skills` (`JaProfileSkillRow` — owner: `job_assistant`)
- **Source**: `server/app/modules/job_assistant/adapters/outbound/models.py`
- **Inherited Columns**: user_id (FK -> users.id, CASCADE), created_at, updated_at
- **Columns**:
  - `id`: `String(36) UUIDv7` (PK, NOT NULL)
  - `profile_id`: `String(ID_LENGTH)` (NOT NULL, FK -> ja_profiles.id)
  - `name`: `String(120)` (NOT NULL)
  - `level`: `String(32)` (nullable)
  - `years`: `Integer` (nullable)
  - `category`: `String(80)` (nullable)
  - `sort_order`: `Integer` (NOT NULL)

### `ja_resumes` (`JaResumeRow` — owner: `job_assistant`)
- **Source**: `server/app/modules/job_assistant/adapters/outbound/models.py`
- **Inherited Columns**: id (PK, UUIDv7), created_at, updated_at, deleted_at (soft delete), version, user_id (FK -> users.id, CASCADE)
- **Columns**:
  - `label`: `String(120)` (NOT NULL)
  - `file_id`: `String(ID_LENGTH)` (nullable)
  - `parsed`: `JsonType` (NOT NULL)
  - `tailored_for_job_id`: `String(ID_LENGTH)` (nullable)
  - `ats_score`: `Integer` (nullable)
  - `active_version_id`: `String(ID_LENGTH)` (nullable)
  - `is_default`: `Boolean` (NOT NULL)
  - `parse_status`: `String(32)` (NOT NULL)
  - `source_filename`: `String(240)` (nullable)
  - `mime_type`: `String(120)` (nullable)

### `ja_resume_versions` (`JaResumeVersionRow` — owner: `job_assistant`)
- **Source**: `server/app/modules/job_assistant/adapters/outbound/models.py`
- **Inherited Columns**: user_id (FK -> users.id, CASCADE), created_at, updated_at, id (PK, UUIDv7)
- **Columns**:
  - `resume_id`: `String(ID_LENGTH)` (NOT NULL, indexed, FK -> ja_resumes.id)
  - `version_number`: `Integer` (NOT NULL)
  - `parent_version_id`: `String(ID_LENGTH)` (nullable)
  - `storage_key`: `String(300)` (nullable)
  - `original_filename`: `String(240)` (nullable)
  - `mime_type`: `String(120)` (nullable)
  - `file_size_bytes`: `Integer` (nullable)
  - `sha256_hash`: `String(64)` (nullable, indexed)
  - `raw_text`: `Text()` (nullable)
  - `structured_profile`: `JsonType` (NOT NULL)
  - `readability_report`: `JsonType` (NOT NULL)
  - `source_kind`: `String(24)` (NOT NULL)
  - `tailored_for_job_id`: `String(ID_LENGTH)` (nullable, indexed)
  - `is_active`: `Boolean` (NOT NULL)
- **Unique Constraints**: `UniqueConstraint('resume_id', 'version_number', name='uq_ja_resume_versions_num')`

### `ja_job_match_analyses` (`JaJobMatchAnalysisRow` — owner: `job_assistant`)
- **Source**: `server/app/modules/job_assistant/adapters/outbound/models.py`
- **Inherited Columns**: user_id (FK -> users.id, CASCADE), created_at, updated_at, id (PK, UUIDv7)
- **Columns**:
  - `job_ref_id`: `String(64)` (NOT NULL, indexed)
  - `job_source_kind`: `String(24)` (NOT NULL)
  - `resume_id`: `String(ID_LENGTH)` (NOT NULL, indexed)
  - `resume_version_id`: `String(ID_LENGTH)` (NOT NULL, indexed)
  - `job_content_hash`: `String(64)` (NOT NULL, indexed)
  - `config_version`: `String(32)` (NOT NULL)
  - `model_version`: `String(80)` (NOT NULL)
  - `job_match_score`: `Integer` (NOT NULL)
  - `match_band`: `String(32)` (NOT NULL)
  - `dimension_scores`: `JsonType` (NOT NULL)
  - `weights_used`: `JsonType` (NOT NULL)
  - `unknown_dimensions`: `JsonType` (NOT NULL)
  - `matching_skills`: `JsonType` (NOT NULL)
  - `partial_skills`: `JsonType` (NOT NULL)
  - `missing_skills`: `JsonType` (NOT NULL)
  - `matching_experience`: `Text()` (nullable)
  - `experience_gap`: `Text()` (nullable)
  - `education_compatibility`: `String(40)` (nullable)
  - `location_compatibility`: `String(40)` (nullable)
  - `strengths`: `JsonType` (NOT NULL)
  - `weaknesses`: `JsonType` (NOT NULL)
  - `recommendations`: `JsonType` (NOT NULL)
  - `evidence_map`: `JsonType` (NOT NULL)
  - `explanation_source`: `String(32)` (NOT NULL)
  - `analyzed_at`: `UTCDateTime()` (NOT NULL)
- **Indexes**: `Index('ix_ja_match_cache_key', 'user_id', 'resume_version_id', 'job_content_hash', 'config_version', 'model_version')`

### `ja_ats_analyses` (`JaAtsAnalysisRow` — owner: `job_assistant`)
- **Source**: `server/app/modules/job_assistant/adapters/outbound/models.py`
- **Inherited Columns**: user_id (FK -> users.id, CASCADE), created_at, updated_at, id (PK, UUIDv7)
- **Columns**:
  - `job_ref_id`: `String(64)` (NOT NULL, indexed)
  - `resume_id`: `String(ID_LENGTH)` (NOT NULL, indexed)
  - `resume_version_id`: `String(ID_LENGTH)` (NOT NULL, indexed)
  - `job_content_hash`: `String(64)` (NOT NULL, indexed)
  - `config_version`: `String(32)` (NOT NULL)
  - `model_version`: `String(80)` (NOT NULL)
  - `job_match_score`: `Integer` (NOT NULL)
  - `required_keyword_coverage`: `Integer` (NOT NULL)
  - `preferred_keyword_coverage`: `Integer` (NOT NULL)
  - `experience_match`: `Integer` (nullable)
  - `education_match`: `Integer` (nullable)
  - `resume_readability`: `Integer` (NOT NULL)
  - `estimated_ats_compatibility`: `Integer` (NOT NULL)
  - `missing_keywords`: `JsonType` (NOT NULL)
  - `matched_keywords`: `JsonType` (NOT NULL)
  - `formatting_risks`: `JsonType` (NOT NULL)
  - `section_completeness`: `JsonType` (NOT NULL)
  - `strengths`: `JsonType` (NOT NULL)
  - `weaknesses`: `JsonType` (NOT NULL)
  - `recommendations`: `JsonType` (NOT NULL)
  - `formula_breakdown`: `JsonType` (NOT NULL)
  - `analyzed_at`: `UTCDateTime()` (NOT NULL)
- **Indexes**: `Index('ix_ja_ats_cache_key', 'user_id', 'resume_version_id', 'job_content_hash', 'config_version', 'model_version')`

### `ja_resume_improvements` (`JaResumeImprovementRow` — owner: `job_assistant`)
- **Source**: `server/app/modules/job_assistant/adapters/outbound/models.py`
- **Inherited Columns**: user_id (FK -> users.id, CASCADE), created_at, updated_at, id (PK, UUIDv7)
- **Columns**:
  - `resume_id`: `String(ID_LENGTH)` (NOT NULL, indexed)
  - `resume_version_id`: `String(ID_LENGTH)` (NOT NULL, indexed)
  - `job_ref_id`: `String(64)` (NOT NULL, indexed)
  - `job_title`: `String(240)` (nullable)
  - `company_name`: `String(160)` (nullable)
  - `suggestions`: `JsonType` (NOT NULL)
  - `summary`: `Text()` (nullable)
  - `status`: `String(24)` (NOT NULL)
  - `applied_version_id`: `String(ID_LENGTH)` (nullable)
  - `model_version`: `String(80)` (NOT NULL)

### `ja_answer_bank` (`JaAnswerBankRow` — owner: `job_assistant`)
- **Source**: `server/app/modules/job_assistant/adapters/outbound/models.py`
- **Inherited Columns**: id (PK, UUIDv7), created_at, updated_at, deleted_at (soft delete), version, user_id (FK -> users.id, CASCADE)
- **Columns**:
  - `question`: `String(500)` (NOT NULL)
  - `variants`: `JsonType` (NOT NULL)
  - `answer`: `Text()` (NOT NULL)
  - `tags`: `JsonType` (NOT NULL)
  - `last_used_at`: `UTCDateTime()` (nullable)
  - `success_count`: `Integer` (NOT NULL)

### `ja_companies` (`JaCompanyRow` — owner: `job_assistant`)
- **Source**: `server/app/modules/job_assistant/adapters/outbound/models.py`
- **Inherited Columns**: id (PK, UUIDv7), created_at, updated_at, deleted_at (soft delete), version, user_id (FK -> users.id, CASCADE)
- **Columns**:
  - `name`: `String(160)` (NOT NULL)
  - `normalized_name`: `String(160)` (nullable, indexed)
  - `domain`: `String(255)` (nullable)
  - `careers_url`: `String(500)` (nullable)
  - `ats_type`: `String(40)` (nullable)
  - `industry`: `String(80)` (nullable)
  - `location`: `String(160)` (nullable)
  - `notes`: `Text()` (nullable)
  - `logo_url`: `String(500)` (nullable)
  - `watchlisted`: `Boolean` (NOT NULL)

### `ja_jobs` (`JaJobRow` — owner: `job_assistant`)
- **Source**: `server/app/modules/job_assistant/adapters/outbound/models.py`
- **Inherited Columns**: id (PK, UUIDv7), created_at, updated_at, deleted_at (soft delete), version, user_id (FK -> users.id, CASCADE)
- **Columns**:
  - `source`: `String(40)` (nullable)
  - `external_id`: `String(120)` (nullable)
  - `url`: `String(1000)` (nullable)
  - `canonical_url`: `String(1000)` (nullable, indexed)
  - `dedupe_hash`: `String(64)` (nullable, indexed)
  - `title`: `String(240)` (NOT NULL)
  - `company_id`: `String(ID_LENGTH)` (nullable, indexed)
  - `company_name`: `String(160)` (nullable)
  - `location`: `String(160)` (nullable)
  - `remote_type`: `String(32)` (nullable)
  - `work_mode`: `String(32)` (nullable)
  - `employment_type`: `String(48)` (nullable)
  - `seniority`: `String(40)` (nullable)
  - `experience_required`: `String(120)` (nullable)
  - `salary_range_text`: `String(120)` (nullable)
  - `salary_min`: `Integer` (nullable)
  - `salary_max`: `Integer` (nullable)
  - `salary_currency`: `String(8)` (nullable)
  - `salary_period`: `String(16)` (nullable)
  - `posted_at`: `UTCDateTime()` (nullable)
  - `expires_at`: `UTCDateTime()` (nullable)
  - `description_raw`: `Text()` (nullable)
  - `description_clean`: `Text()` (nullable)
  - `job_summary`: `Text()` (nullable)
  - `required_skills`: `JsonType` (NOT NULL)
  - `preferred_skills`: `JsonType` (NOT NULL)
  - `technical_skills`: `JsonType` (NOT NULL)
  - `soft_skills`: `JsonType` (NOT NULL)
  - `responsibilities`: `JsonType` (NOT NULL)
  - `qualifications`: `JsonType` (NOT NULL)
  - `education_requirements`: `JsonType` (NOT NULL)
  - `job_category`: `String(80)` (nullable)
  - `job_keywords`: `JsonType` (NOT NULL)
  - `interview_prep_topics`: `JsonType` (NOT NULL)
  - `requisition_id`: `String(120)` (nullable)
  - `portal_name`: `String(80)` (nullable)
  - `scraped_at`: `UTCDateTime()` (nullable)
  - `ai_analyzed_at`: `UTCDateTime()` (nullable)
  - `ai_status`: `String(24)` (NOT NULL)
  - `extracted`: `JsonType` (NOT NULL)
  - `is_stale`: `Boolean` (NOT NULL)
- **Unique Constraints**: `UniqueConstraint('user_id', 'source', 'external_id', name='uq_ja_jobs_user_source_ext')`
- **Indexes**: `Index('ix_ja_jobs_user_created_at', 'user_id', 'created_at')`, `Index('ix_ja_jobs_user_company', 'user_id', 'company_id')`

### `ja_applications` (`JaApplicationRow` — owner: `job_assistant`)
- **Source**: `server/app/modules/job_assistant/adapters/outbound/models.py`
- **Inherited Columns**: id (PK, UUIDv7), created_at, updated_at, deleted_at (soft delete), version, user_id (FK -> users.id, CASCADE)
- **Columns**:
  - `job_id`: `String(ID_LENGTH)` (nullable, indexed)
  - `company_id`: `String(ID_LENGTH)` (nullable, indexed)
  - `company_name`: `String(160)` (nullable)
  - `company_domain`: `String(255)` (nullable)
  - `status`: `String(32)` (NOT NULL)
  - `stage_order`: `Integer` (nullable)
  - `priority`: `Integer` (nullable)
  - `excitement`: `Integer` (nullable)
  - `source`: `String(40)` (nullable)
  - `portal_name`: `String(80)` (nullable)
  - `job_url`: `String(1000)` (nullable)
  - `application_url`: `String(1000)` (nullable)
  - `external_application_id`: `String(120)` (nullable, indexed)
  - `requisition_id`: `String(120)` (nullable, indexed)
  - `candidate_id`: `String(120)` (nullable)
  - `confirmation_reference`: `String(120)` (nullable)
  - `resume_uploaded`: `Boolean` (NOT NULL)
  - `resume_filename`: `String(160)` (nullable)
  - `application_started_at`: `UTCDateTime()` (nullable)
  - `applied_at`: `UTCDateTime()` (nullable)
  - `confirmation_received_at`: `UTCDateTime()` (nullable)
  - `applied_via`: `String(40)` (nullable)
  - `resume_id`: `String(ID_LENGTH)` (nullable)
  - `cover_letter_id`: `String(ID_LENGTH)` (nullable)
  - `salary_asked`: `String(80)` (nullable)
  - `referral_contact`: `String(160)` (nullable)
  - `next_action`: `String(240)` (nullable)
  - `next_action_at`: `UTCDateTime()` (nullable)
  - `follow_up_count`: `Integer` (NOT NULL)
  - `archived`: `Boolean` (NOT NULL)
  - `title`: `String(240)` (nullable)
  - `detection_confidence`: `Float()` (nullable)
  - `portal_confidence`: `Float()` (nullable)
  - `job_identity_confidence`: `Float()` (nullable)
  - `intent_confidence`: `Float()` (nullable)
  - `submission_confidence`: `Float()` (nullable)
  - `email_confirmation_status`: `String(24)` (NOT NULL)
  - `last_email_checked_at`: `UTCDateTime()` (nullable)
  - `latest_email_summary`: `String(300)` (nullable)
  - `latest_email_at`: `UTCDateTime()` (nullable)
  - `manual_status_override`: `Boolean` (NOT NULL)
  - `notes`: `Text()` (nullable)
  - `dedupe_fingerprint`: `String(128)` (nullable, indexed)
  - `interview_stage`: `String(64)` (nullable)
  - `outcome`: `String(40)` (nullable)
- **Indexes**: `Index('ix_ja_applications_user_status', 'user_id', 'status')`

### `ja_application_events` (`JaApplicationEventRow` — owner: `job_assistant`)
- **Source**: `server/app/modules/job_assistant/adapters/outbound/models.py`
- **Inherited Columns**: user_id (FK -> users.id, CASCADE), created_at, updated_at, id (PK, UUIDv7)
- **Columns**:
  - `application_id`: `String(ID_LENGTH)` (NOT NULL, FK -> ja_applications.id)
  - `kind`: `String(40)` (NOT NULL)
  - `payload`: `JsonType` (NOT NULL)
  - `actor`: `String(32)` (NOT NULL)
  - `confidence`: `Float()` (nullable)
  - `undo_of`: `String(ID_LENGTH)` (nullable, indexed)
- **Indexes**: `Index('ix_ja_application_events_app', 'application_id', 'created_at')`

### `ja_contacts` (`JaContactRow` — owner: `job_assistant`)
- **Source**: `server/app/modules/job_assistant/adapters/outbound/models.py`
- **Inherited Columns**: id (PK, UUIDv7), created_at, updated_at, deleted_at (soft delete), version, user_id (FK -> users.id, CASCADE)
- **Columns**:
  - `name`: `String(160)` (NOT NULL)
  - `role`: `String(120)` (nullable)
  - `company`: `String(160)` (nullable)
  - `email`: `String(320)` (nullable)
  - `linkedin_url`: `String(500)` (nullable)
  - `relationship`: `String(80)` (nullable)
  - `last_contacted_at`: `UTCDateTime()` (nullable)

### `ja_application_contacts` (`JaApplicationContactRow` — owner: `job_assistant`)
- **Source**: `server/app/modules/job_assistant/adapters/outbound/models.py`
- **Columns**:
  - `application_id`: `String(ID_LENGTH)` (PK, NOT NULL, FK -> ja_applications.id)
  - `contact_id`: `String(ID_LENGTH)` (PK, NOT NULL, FK -> ja_contacts.id)

### `ja_interviews` (`JaInterviewRow` — owner: `job_assistant`)
- **Source**: `server/app/modules/job_assistant/adapters/outbound/models.py`
- **Inherited Columns**: id (PK, UUIDv7), created_at, updated_at, deleted_at (soft delete), version, user_id (FK -> users.id, CASCADE)
- **Columns**:
  - `application_id`: `String(ID_LENGTH)` (NOT NULL, FK -> ja_applications.id)
  - `round`: `Integer` (nullable)
  - `kind`: `String(32)` (nullable)
  - `scheduled_at`: `UTCDateTime()` (nullable)
  - `duration_minutes`: `Integer` (nullable)
  - `location`: `String(240)` (nullable)
  - `interviewers`: `JsonType` (NOT NULL)
  - `prep_notes`: `Text()` (nullable)
  - `outcome`: `String(80)` (nullable)
  - `feedback`: `Text()` (nullable)

### `ja_tasks_reminders` (`JaReminderRow` — owner: `job_assistant`)
- **Source**: `server/app/modules/job_assistant/adapters/outbound/models.py`
- **Inherited Columns**: id (PK, UUIDv7), created_at, updated_at, deleted_at (soft delete), version, user_id (FK -> users.id, CASCADE)
- **Columns**:
  - `application_id`: `String(ID_LENGTH)` (nullable, indexed)
  - `title`: `String(240)` (NOT NULL)
  - `due_at`: `UTCDateTime()` (nullable)
  - `kind`: `String(32)` (NOT NULL)
  - `done`: `Boolean` (NOT NULL)
  - `channel`: `String(16)` (NOT NULL)
- **Indexes**: `Index('ix_ja_tasks_reminders_due', 'user_id', 'due_at', 'done')`

### `ja_capture_candidates` (`JaCaptureCandidateRow` — owner: `job_assistant`)
- **Source**: `server/app/modules/job_assistant/adapters/outbound/models.py`
- **Inherited Columns**: id (PK, UUIDv7), created_at, updated_at, deleted_at (soft delete), version, user_id (FK -> users.id, CASCADE)
- **Columns**:
  - `source`: `String(40)` (NOT NULL)
  - `source_ref`: `String(240)` (nullable)
  - `review_state`: `String(16)` (NOT NULL)
  - `proposed`: `JsonType` (NOT NULL)
  - `confidence`: `Float()` (nullable)
  - `application_id`: `String(ID_LENGTH)` (nullable)

### `ja_application_form_snapshots` (`JaFormSnapshotRow` — owner: `job_assistant`)
- **Source**: `server/app/modules/job_assistant/adapters/outbound/models.py`
- **Inherited Columns**: id (PK, UUIDv7), created_at, updated_at, deleted_at (soft delete), version, user_id (FK -> users.id, CASCADE)
- **Columns**:
  - `application_id`: `String(ID_LENGTH)` (nullable, indexed)
  - `ats_type`: `String(40)` (nullable)
  - `url`: `String(1000)` (nullable)
  - `fields`: `JsonType` (NOT NULL)
  - `new_questions`: `JsonType` (NOT NULL)
  - `duration_seconds`: `Integer` (nullable)

### `ja_documents` (`JaDocumentRow` — owner: `job_assistant`)
- **Source**: `server/app/modules/job_assistant/adapters/outbound/models.py`
- **Inherited Columns**: id (PK, UUIDv7), created_at, updated_at, deleted_at (soft delete), version, user_id (FK -> users.id, CASCADE)
- **Columns**:
  - `kind`: `String(32)` (NOT NULL)
  - `title`: `String(240)` (NOT NULL)
  - `body`: `Text()` (NOT NULL)
  - `job_id`: `String(ID_LENGTH)` (nullable)
  - `application_id`: `String(ID_LENGTH)` (nullable)
  - `version`: `Integer` (NOT NULL)
  - `meta`: `'metadata'` (NOT NULL)

### `ja_stats_daily` (`JaStatsDailyRow` — owner: `job_assistant`)
- **Source**: `server/app/modules/job_assistant/adapters/outbound/models.py`
- **Inherited Columns**: user_id (FK -> users.id, CASCADE), created_at, updated_at, id (PK, UUIDv7)
- **Columns**:
  - `day`: `String(10)` (NOT NULL)
  - `metrics`: `JsonType` (NOT NULL)
- **Unique Constraints**: `UniqueConstraint('user_id', 'day', name='uq_ja_stats_daily_user_day')`

### `ja_detection_settings` (`JaDetectionSettingsRow` — owner: `job_assistant`)
- **Source**: `server/app/modules/job_assistant/adapters/outbound/models.py`
- **Inherited Columns**: user_id (FK -> users.id, CASCADE), created_at, updated_at, id (PK, UUIDv7)
- **Columns**:
  - `config`: `JsonType` (NOT NULL)
- **Unique Constraints**: `UniqueConstraint('user_id', name='uq_ja_detection_settings_user')`

### `ja_browser_events` (`JaBrowserEventRow` — owner: `job_assistant`)
- **Source**: `server/app/modules/job_assistant/adapters/outbound/models.py`
- **Inherited Columns**: user_id (FK -> users.id, CASCADE), created_at, updated_at, id (PK, UUIDv7)
- **Columns**:
  - `idempotency_key`: `String(160)` (NOT NULL)
  - `session_id`: `String(80)` (NOT NULL)
  - `event_type`: `String(40)` (NOT NULL)
  - `state`: `String(32)` (NOT NULL)
  - `classification`: `String(32)` (NOT NULL)
  - `url`: `String(1000)` (nullable)
  - `application_id`: `String(ID_LENGTH)` (nullable, indexed)
  - `candidate_id`: `String(ID_LENGTH)` (nullable, indexed)
  - `confidence_overall`: `Float()` (nullable)
  - `submission_confidence`: `Float()` (nullable)
  - `payload`: `JsonType` (NOT NULL)
- **Unique Constraints**: `UniqueConstraint('user_id', 'idempotency_key', name='uq_ja_browser_events_idem')`
- **Indexes**: `Index('ix_ja_browser_events_session', 'user_id', 'session_id', 'created_at')`

