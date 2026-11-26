---
document_id: troubleshooting_common_issues
document_type: troubleshooting
module: platform
tool: browser_toolbox
category: platform
subcategory: troubleshooting
route: /settings
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - server/app/modules/chat/application/service.py
  - server/app/cli.py
  - src/features/backend/BackendContext.tsx
  - docs/backend/RUNBOOK.md
  - docs/backend/CHAT.md
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Troubleshooting Guide — Common Issues & Recovery

## 1. Backend Connection & Auth Issues

- **Symptom**: Job Assistant, AI Assistant, or Admin Console are hidden, or Settings shows disconnected.
  - **Cause**: Local FastAPI server is not running, URL is wrong, or required modules are disabled in YAML.
  - **Fix**: Start the server (`npm run backend:dev` or `cd server && make serve`), verify health at `http://127.0.0.1:8000/api/v1/meta/health`, run `uv run --directory server python -m app.cli doctor`, and confirm `modules.job_assistant`, `modules.ai`, `modules.rag`, and `modules.chat` are enabled in `server/config/settings.development.yaml`.
- **Symptom**: 401 Unauthorized after backend restart or fresh DB.
  - **Fix**: Sign out and sign back in via `#/auth/login` so the service worker stores a fresh encrypted refresh token.

## 2. Ollama & AI Assistant Errors

- **Symptom**: `Cannot reach Ollama at http://127.0.0.1:11434`.
  - **Fix**: Start Ollama locally or run `docker compose --profile ai up -d` inside `server/`.
- **Symptom**: `Ollama is running, but no chat model is ready yet`.
  - **Fix**: Pull the default models: `ollama pull llama3.2` (chat) and `ollama pull nomic-embed-text` (embeddings).
- **Symptom**: `The AI module is not enabled on this backend`.
  - **Fix**: Enable `modules.ai.enabled: true` and `modules.ai.provider: ollama`, then restart the API.

## 3. RAG Knowledge Not Returning Product Navigation / Tool Guides

- **Symptom**: AI Assistant gives generic responses or does not know about a recently added tool.
  - **Fix**: Regenerate and ingest the vector database:
    ```bash
    npm run rag:sync
    uv run --directory server python -m app.cli rag status
    uv run --directory server python -m app.cli rag search "color picker"
    ```

## 4. Page-Aware Tool Cannot Read Active Tab

- **Symptom**: Data Scraper, Element Inspector, Font Inspector, Storage Inspector, or HTTP Interceptor reports no access.
  - **Cause**: Browser restricts extensions on `chrome://`, `edge://`, `about:`, and Chrome Web Store URLs, or optional host access has not been granted yet.
  - **Fix**: Switch to a standard `http://` or `https://` tab, click **Grant site access** in `SiteAccessBar`, and reload the page if needed.

## 5. Known Stubs & Unimplemented Integrations (Not Bugs)

- Gmail OAuth (`/api/v1/email/gmail/auth-url`), live IMAP transport (`ImapStubProvider` is currently bound), Excel export (`/api/v1/export/applications.xlsx`), live discovery scrapers, and full reminder/auto-ghost mutators are currently stubbed or not yet wired end-to-end. Use **Quick Add**, **Pipeline**, **List**, in-page detection (`/api/v1/ja/application-events`), and **Job Scrape/Analyze** (`/api/v1/ja/scrape`, `/api/v1/ja/analyze`) in Job Assistant.
