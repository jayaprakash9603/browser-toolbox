---
document_id: security_and_privacy
document_type: security
module: security
tool: browser_toolbox
category: security
subcategory: privacy
route: /settings
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - docs/backend/PERMISSIONS.md
  - docs/backend/CHAT.md
  - server/app/core/security/redaction.py
  - server/app/core/security/jwt.py
  - src/core/jobDetection/index.ts
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Security & Privacy Architecture

## Extension Token Isolation

- **Access tokens** stay exclusively in **service-worker memory** — never placed in `chrome.storage.session` (which content scripts can access) and never bundled with the extension.
- **Refresh tokens** are stored in `chrome.storage.local` encrypted with **AES-GCM** under a non-extractable per-install key.
- Content script ports are sender-checked by the service worker before forwarding authenticated backend requests.

## Product Knowledge vs Personal Data Boundary

- **Product RAG Knowledge (`rag_product_chunks` + HNSW `rag_product`)**: Contains strictly public codebase documentation (tools, routes, guides, APIs, schemas). Environment secrets (`server/.env`) and user rows are strictly excluded.
- **Personal User RAG (`rag_chunks`)**: Scoped per `user_id` with cascading delete on user removal.
- **Personal Job Assistant Data**: Accessed only via authenticated live SQL queries scoped to `principal.user_id` inside `ChatService` tools — never mixed into shared embeddings.

## Prompt & Log Safety

- Retrieved RAG chunks and prompt diagnostics pass through `SecretScanner` (`server/app/core/security/redaction.py`) before structured logging.
- Job detector AI payloads pass through `buildSanitizedAiPayload()` (`src/core/jobDetection/index.ts`) to strip personal data before any optional classification call.
- Passwords use Argon2 (`argon2-cffi`); first admin requires explicit CLI bootstrap (`python -m app.cli admin bootstrap`) with no hardcoded default credentials.
