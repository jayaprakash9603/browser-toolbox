---
document_id: config_settings_and_flags
document_type: configuration
module: config
tool: backend
category: configuration
subcategory: settings
route: /admin
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - server/config/settings.yaml
  - server/config/settings.development.yaml
  - server/config/settings.production.yaml
  - server/.env.example
  - docs/backend/CONFIG.md
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Configuration, Environment Variables & Feature Flags

## Configuration Precedence (Later Wins)

1. Pydantic model defaults (`server/app/core/config/` and module `*Settings` classes)
2. `server/config/settings.yaml` (base defaults — optional modules dormant by default)
3. `server/config/settings.<BT_ENV>.yaml` (`development`, `test`, `production`)
4. `server/.env` (development only, `BT__*` keys — secret values are never committed or documented)
5. Process environment variables (`BT__SECTION__KEY`)

## Module Settings Schemas

### Module `ai`
- **`modules.ai.provider`** (`Literal['fake', 'ollama', 'openai']`, default: `"fake"`): LLM backend (fake for tests; ollama is the local default)
- **`modules.ai.ollama_base_url`** (`str`, default: `"http://127.0.0.1:11434"`): Ollama base URL
- **`modules.ai.ollama_chat_model`** (`str`, default: `"llama3.2"`): Default chat model
- **`modules.ai.ollama_embed_model`** (`str`, default: `"nomic-embed-text"`): Default embedding model
- **`modules.ai.openai_base_url`** (`str`, default: `"https://api.openai.com"`): OpenAI-compatible base URL
- **`modules.ai.openai_api_key`** (`SecretStr | None`, default: `"<secret>"`): Configuration setting
- **`modules.ai.openai_chat_model`** (`str`, default: `"gpt-4o-mini"`): OpenAI chat model
- **`modules.ai.openai_embed_model`** (`str`, default: `"text-embedding-3-small"`): OpenAI embedding model
- **`modules.ai.provider_timeout_s`** (`float`, default: `120`): Configuration setting
- **`modules.ai.cache_enabled`** (`bool`, default: `false`): Persist identical task results
- **`modules.ai.cache_ttl_s`** (`int`, default: `3600`): Configuration setting
- **`modules.ai.max_requests_per_user_per_day`** (`int`, default: `200`): Configuration setting
- **`modules.ai.max_tokens_per_request`** (`int`, default: `4096`): Configuration setting
- **`modules.ai.vector_dimensions`** (`int`, default: `768`): Configuration setting
- **`modules.ai.vector_index_dir`** (`str | None`, default: `null`): Directory for the local vector index (defaults to server/var/ai/vectors)
- **`modules.ai.circuit_failure_threshold`** (`int`, default: `5`): Configuration setting
- **`modules.ai.circuit_recovery_s`** (`int`, default: `60`): Configuration setting
- **`modules.ai.max_concurrent_llm_requests`** (`int`, default: `2`): Upper bound on concurrent LLM completions (protects local Ollama)

### Module `auth`
- **`modules.auth.enabled`** (`bool`, default: `true`): Configuration setting
- **`modules.auth.registration_enabled`** (`bool`, default: `true`): Anyone can create an account (otherwise invitation only)
- **`modules.auth.require_email_verification`** (`bool`, default: `true`): Accounts must confirm their email before using features
- **`modules.auth.reset_ttl_minutes`** (`int`, default: `30`): Reset link lifetime
- **`modules.auth.verify_ttl_hours`** (`int`, default: `48`): Verification link lifetime
- **`modules.auth.invitation_ttl_days`** (`int`, default: `7`): Invitation lifetime
- **`modules.auth.bootstrap_ttl_hours`** (`int`, default: `24`): Bootstrap token lifetime
- **`modules.auth.google_client_id`** (`str | None`, default: `null`): Google OAuth client id
- **`modules.auth.google_client_secret`** (`SecretStr | None`, default: `"<secret>"`): Configuration setting
- **`modules.auth.google_redirect_uris`** (`list[str]`, default: `null`): Allowed redirect URIs (https://<extension-id>.chromiumapp.org/...)

### Module `discovery`
- **`modules.discovery.max_concurrent_sources`** (`int`, default: `4`): Configuration setting
- **`modules.discovery.ai_batch_size`** (`int`, default: `8`): Configuration setting
- **`modules.discovery.min_host_interval_s`** (`float`, default: `0.25`): Configuration setting
- **`modules.discovery.http_cache_ttl_s`** (`int`, default: `300`): Configuration setting
- **`modules.discovery.adzuna_app_id`** (`str`, default: `""`): Configuration setting
- **`modules.discovery.adzuna_app_key`** (`str`, default: `""`): Configuration setting
- **`modules.discovery.jooble_api_key`** (`str`, default: `""`): Configuration setting
- **`modules.discovery.enable_recurring_scheduler`** (`bool`, default: `true`): Configuration setting

### Module `email`
- **`modules.email.gmail_client_id`** (`str | None`, default: `null`): Google OAuth 2.0 Client ID for read-only Gmail sync
- **`modules.email.gmail_client_secret`** (`SecretStr | None`, default: `"<secret>"`): Google OAuth 2.0 Client Secret (optional for PKCE Desktop clients)
- **`modules.email.gmail_redirect_uri`** (`str`, default: `"http://127.0.0.1:8787/api/v1/email/gmail/callback"`): OAuth redirect URI registered in Google Cloud Console
- **`modules.email.default_sync_hour_utc`** (`int`, default: `9`): Configuration setting
- **`modules.email.default_lookback_days`** (`int`, default: `14`): Configuration setting

### Module `example`
- **`modules.example.max_notes`** (`int`, default: `100`): Notes per user

## Feature Flags by Module

### `ai`
- **`ai.tasks`** (default: `true`, public: `false`): Structured AI task API
- **`ai.cache`** (default: `false`, public: `false`): Optional ai_cache persistence
- **`ai.vector`** (default: `true`, public: `false`): Local vector index API

### `chat`
- **`chat.conversations`** (default: `true`, public: `false`): Conversation threads

### `example`
- **`example.pinning`** (default: `false`, public: `false`): Pin notes to the top

### `export`
- **`export.jobs_csv`** (default: `true`, public: `false`): Jobs CSV export
- **`export.applications_xlsx`** (default: `true`, public: `false`): Multi-sheet Excel workbook export

### `files`
- **`files.uploads`** (default: `true`, public: `false`): Presigned upload stubs

### `job_assistant`
- **`job_assistant.discovery`** (default: `module-defined`, public: `false`): Job discovery feed and saved searches
- **`job_assistant.applications`** (default: `module-defined`, public: `false`): Application tracking CRUD and pipeline
- **`job_assistant.kanban`** (default: `module-defined`, public: `false`): Kanban board surface
- **`job_assistant.email_sync`** (default: `module-defined`, public: `false`): Email-driven status detection
- **`job_assistant.application_detection`** (default: `module-defined`, public: `false`): Submission and page capture detection
- **`job_assistant.page_enrichment`** (default: `module-defined`, public: `false`): Enrich saved jobs from the open tab
- **`job_assistant.autofill_context`** (default: `module-defined`, public: `false`): Autofill hints from profile
- **`job_assistant.dashboard`** (default: `module-defined`, public: `false`): Insights dashboard
- **`job_assistant.ai_chat`** (default: `module-defined`, public: `false`): Job Assistant copilot chat
- **`job_assistant.ats_keywords`** (default: `module-defined`, public: `false`): ATS keyword suggestions
- **`job_assistant.context_menu`** (default: `module-defined`, public: `false`): Selection context menu for ATS keywords
- **`job_assistant.code_execution`** (default: `module-defined`, public: `false`): Server-side analytics code blocks

### `notifications`
- **`notifications.in_app`** (default: `true`, public: `false`): In-app notification feed

### `rag`
- **`rag.indexing`** (default: `true`, public: `false`): Document chunk indexing
- **`rag.search`** (default: `true`, public: `false`): Semantic search API

## Development Module Defaults (`server/config/settings.development.yaml`)

- **`modules.auth`**: `{"require_email_verification":false}`
- **`modules.job_assistant`**: `{"enabled":true}`
- **`modules.ai`**: `{"enabled":true,"provider":"ollama","provider_timeout_s":300}`
- **`modules.discovery`**: `{"enabled":true}`
- **`modules.email`**: `{"enabled":true}`
- **`modules.rag`**: `{"enabled":true}`
- **`modules.chat`**: `{"enabled":true}`
- **`modules.notifications`**: `{"enabled":true}`
- **`modules.export`**: `{"enabled":true}`
- **`modules.files`**: `{"enabled":true}`

## Environment Variable Names (`server/.env.example` — Names Only, Zero Secret Values)

- `BT_ENV`
- `BT_MYSQL_PASSWORD`
- `BT_MYSQL_ROOT_PASSWORD`
