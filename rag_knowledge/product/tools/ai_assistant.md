---
document_id: tool_ai_assistant
document_type: tool_documentation
module: chat
tool: ai.assistant
tool_name: AI Assistant
category: ai
subcategory: ai
route: /career/job-assistant?tab=assistant
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/tools/ai/assistant/contribution.ts
  - ./Tool
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# AI Assistant (`ai.assistant`)

## Tool Identity
- **Tool ID**: `ai.assistant`
- **Tool Name**: AI Assistant
- **Category**: AI (`ai`)
- **Home Workbench (UI label on `#/`)**: **Productivity** (`productivity`)
- **Route**: `#/career/job-assistant?tab=assistant`
- **Availability**: Requires connected local/self-hosted FastAPI backend (auth: `authenticated`), feature flag `chat.conversations`.
- **Implementation Status**: `implemented`
- **Frontend Entry File**: `./Tool`
- **Backend Module**: `chat` (`/api/v1/chat`)
- **Search Keywords & Aliases**: ai, assistant, chat, llm, backend, job assistant

## What It Does & Functionality
Local-first AI copilot for Browser Tool Box and Job Assistant, providing streaming answers backed by Ollama, hybrid product-knowledge RAG (tool navigation, user guides, workflows, APIs, troubleshooting), and live personal Job Assistant database queries.

**Problem Solved**: Lets users ask natural-language questions to find any of the 99 Browser Tool Box tools, get step-by-step usage guides, troubleshoot issues, or query their real-time job application pipeline without sending data to external cloud LLMs.

- **Extension Capabilities**: `SIDE_PANEL`

## Where to Find & How to Use (Step-by-Step User Guide)
1. Open **AI Assistant** from the Command Palette (`Ctrl+K` / `Cmd+K` -> type `AI Assistant` or `chat`), from the **Productivity & Browser** category list, or by opening **Job Assistant** and selecting the **Assistant** tab (`#/career/job-assistant?tab=assistant`).
2. Ensure you are signed in to your local backend (`AuthGate`) with `modules.chat.enabled: true`, `modules.ai.enabled: true`, and `modules.rag.enabled: true`.
3. Click **New chat** in the left conversation history rail (`ChatHistoryRail`) or select a previous conversation to resume it.
4. Pick a starter suggestion chip or type any question into the composer (`ChatComposer`) and press Enter to send.
5. Ask **product & navigation questions** such as: "How do I open and use the Color Picker?", "Which tool inspects cookies and localStorage?", or "How does Job Assistant Kanban undo work?" — answered from the ingested product RAG vector index.
6. Ask **personal Job Assistant questions** such as: "How many jobs have I applied for?", "Which companies scheduled interviews?", "What applications were rejected?", or "What skills appear most in my applied jobs?" — answered from live authenticated SQL queries.
7. Watch status indicators (`Searching Browser Tool Box knowledge…`, `Loading the local model…`, `Writing…`) while SSE tokens stream from `POST /api/v1/chat/conversations/{id}/messages`.

## Frontend Implementation
- **Files in Tool Directory (0, ~0 LOC)**: 

## Backend & Extension Messaging
- **Backend Endpoints (5 in OpenAPI for `chat`)**:
  - `GET /api/v1/chat/tools` (authenticated, op: `chatListTools`)
  - `POST /api/v1/chat/conversations` (authenticated, op: `chatCreateConversation`)
  - `POST /api/v1/chat/conversations/{conversation_id}/messages` (authenticated, op: `chatPostMessage`)
  - `GET /api/v1/chat/conversations` (authenticated, op: `chatListConversations`)
  - `GET /api/v1/chat/conversations/{conversation_id}/messages` (authenticated, op: `chatListMessages`)

## Data & Storage
- **Backend Database Tables (2)**: `chat_conversations`, `chat_messages`

## Permissions, Integrations & Limitations

### Known Limitations & Implementation Status
- Requires an authenticated session against a running FastAPI backend (`server/`) and a reachable local Ollama instance (unless configured with `provider: openai`).
- Product documentation answers depend on having ingested `rag_knowledge/` via `npm run rag:ingest` (or `python -m app.cli rag ingest`).
- Chat streaming timeout on the frontend is `180_000` ms (3 minutes) in `ChatWorkspace.tsx`.

## Troubleshooting
- **"The AI module is not enabled on this backend"**: Set `modules.ai.enabled: true` in `server/config/settings.development.yaml` (or `BT__MODULES__AI__ENABLED=true`) and restart the server.
- **"Cannot reach Ollama at http://127.0.0.1:11434"**: Start Ollama locally or with `docker compose --profile ai up -d` in `server/`.
- **"Ollama is running, but no chat model is ready yet"**: Pull the default models with `ollama pull llama3.2` and `ollama pull nomic-embed-text`.
- **Assistant gives generic answers about Browser Tool Box tools**: Run `npm run rag:sync` (or `python -m app.cli rag ingest --path ../rag_knowledge`) and verify chunks exist with `python -m app.cli rag status`.

## Related Tools & Documents
- **Related Knowledge Docs**: `product/tools/career_job_assistant.md`, `product/workflows/rag_and_ai_workflows.md`, `product/integrations/ollama_ai.md`, `product/api_reference/chat_api.md`, `product/api_reference/rag_api.md`
