---
document_id: product_architecture
document_type: architecture
module: platform
tool: browser_toolbox
category: platform
subcategory: architecture
route: /
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - docs/backend/ARCHITECTURE.md
  - src/chrome/background/index.ts
  - src/core/messaging/types.ts
  - server/app/main.py
  - server/app/core/plugins/module.py
  - server/app/modules/rag/plugin.py
  - server/app/modules/chat/plugin.py
  - server/app/modules/ai/plugin.py
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Browser Tool Box — System Architecture

## High-Level Stack

- **Frontend / Extension**: React 19, TypeScript, Vite + CRXJS MV3, Tailwind CSS v4, Radix UI primitives, TanStack Query, CodeMirror 6, Excalidraw, Recharts, `@dnd-kit`, `i18next`.
- **Extension Runtime**: Manifest V3 service worker (Chromium) / non-persistent background script (Firefox) with **52 registered subsystems** and **251 typed `ExtensionMessage` types**.
- **Backend API (`server/`)**: Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2 Async, Alembic multi-branch migrations, APScheduler (local) / optional ARQ+Redis (cloud), Structlog, Prometheus metrics.
- **AI & RAG Layer**: Local-first Ollama (`llama3.2` chat + `nomic-embed-text` embeddings, with OpenAI optional adapter), `LocalHnswVectorStore` (`server/var/ai/vectors`, NumPy + optional `hnswlib`), and `rank-bm25` hybrid lexical+vector retrieval.

## End-to-End Architecture Diagram

```mermaid
flowchart LR
  subgraph Extension [Browser Extension - MV3]
    Panel["Side Panel / Sidebar / Tab UI (React 19, 99 tools)"]
    Content["Content Scripts & In-Page Overlays"]
    SW["Background Service Worker (Message Router + Token Store)"]
    Panel -->|"ExtensionMessage / Port"| SW
    Content -->|"Sender-Checked Port"| SW
  end

  subgraph Backend [FastAPI Modular Backend]
    API["FastAPI HTTP + SSE (/api/v1/*)"]
    Core["Core: config, plugins, db, security, events"]
    Mods["18 Pluggable Modules (auth, users, admin, ai, rag, chat, job_assistant, discovery, email, ...)"]
    API --> Core
    API --> Mods
  end

  subgraph Data [Local-First Persistence & AI]
    DB[("SQLite (dev) / MySQL (prod) - 41+ tables")]
    Vec[("LocalHnswVectorStore (server/var/ai/vectors)")]
    Ollama["Ollama Local LLM + Embeddings (127.0.0.1:11434)"]
  end

  SW -->|"HTTPS + Bearer JWT"| API
  Mods --> DB
  Mods --> Vec
  Mods --> Ollama
```

## Modular Backend Plugin System

Every backend module under `server/app/modules/<id>/` implements `Module` (`server/app/core/plugins/module.py`) with hexagonal boundaries enforced by `server/tests/architecture/test_boundaries.py`:

- **Layer rules**: `domain/` is framework-free; `application/` never imports frameworks or own adapters; cross-module imports may ONLY reference `app.modules.<peer>.api` for declared `requires` or `optional` dependencies.
- **Extension points**: `AI_TASKS` (`register_ai_tasks`), `RAG_SOURCES` (`register_rag_sources`), and `CHAT_TOOLS` (`register_chat_tools`).
- **Discovered Backend Modules (18)**:
  - **`admin`** (Admin console): Users, modules, runtime configuration, feature flags, audit and health. | prefix: `/api/v1/admin` | tables: 0 | requires: `[users, auth, audit, flags]` | optional: `[]`
  - **`ai`** (AI platform): LLM routing, task execution, optional cache and local vector search. | prefix: `/api/v1/ai` | tables: 2 | requires: `[audit]` | optional: `[users]`
  - **`audit`** (Audit log): Append-only record of sign-ins, admin actions and configuration changes. | prefix: `none` | tables: 1 | requires: `[]` | optional: `[]`
  - **`auth`** (Accounts): Sign-in, sessions, password reset, email verification and Google sign-in. | prefix: `/api/v1/auth` | tables: 4 | requires: `[users, audit]` | optional: `[]`
  - **`chat`** (Chat): Conversations, streamed replies, product RAG and contributed tools. | prefix: `/api/v1/chat` | tables: 2 | requires: `[users, auth]` | optional: `[rag, ai]`
  - **`discovery`** (Job discovery): AI-powered multi-source job discovery, async batch orchestration, live application sync, and saved searches. | prefix: `/api/v1/discovery` | tables: 11 | requires: `[users, auth, audit]` | optional: `[job_assistant, ai, rag, notifications]`
  - **`email`** (Email sync): Encrypted mailbox credentials, Gmail OAuth + History API sync, and AI job-application email intelligence. | prefix: `/api/v1/email` | tables: 4 | requires: `[users, auth, audit]` | optional: `[job_assistant, ai, rag, notifications]`
  - **`events`** (Live updates): Server-sent events: capability changes, job progress and notifications. | prefix: `/api/v1/events` | tables: 0 | requires: `[]` | optional: `[]`
  - **`example`** (Example notes): Reference module that shows the layering. Disabled unless configured. | prefix: `/api/v1/example` | tables: 0 | requires: `[]` | optional: `[]`
  - **`example_classifier`** (Example classifier): Demonstrates registering an AI task. Disabled unless configured. | prefix: `none` | tables: 0 | requires: `[]` | optional: `[ai]`
  - **`export`** (Export): CSV and multi-sheet OpenPyXL Excel exports for job applications. | prefix: `/api/v1/export` | tables: 0 | requires: `[users, auth]` | optional: `[job_assistant, email]`
  - **`files`** (Files): Upload metadata and presigned URL stubs. | prefix: `/api/v1/files` | tables: 1 | requires: `[users, auth]` | optional: `[]`
  - **`flags`** (Feature flags): Global and per-user feature overrides on top of deployment defaults. | prefix: `none` | tables: 1 | requires: `[]` | optional: `[]`
  - **`job_assistant`** (Job Assistant): Jobs, applications, intelligent detection, scraping, AI analysis and reminders. | prefix: `/api/v1/ja` | tables: 24 | requires: `[users, auth, audit]` | optional: `[ai, rag, notifications, chat]`
  - **`meta`** (Platform metadata): Health and capability discovery for clients. | prefix: `/api/v1/meta` | tables: 0 | requires: `[]` | optional: `[]`
  - **`notifications`** (Notifications): In-app notifications and delivery preference stubs. | prefix: `/api/v1/notifications` | tables: 1 | requires: `[users, auth]` | optional: `[]`
  - **`rag`** (RAG): Chunk indexing, contributed sources, product knowledge base and hybrid search. | prefix: `/api/v1/rag` | tables: 2 | requires: `[users, auth]` | optional: `[ai]`
  - **`users`** (Users): Accounts, roles and per-user settings. | prefix: `/api/v1/users` | tables: 3 | requires: `[]` | optional: `[]`

## Dual-Layer Knowledge Architecture (Product RAG vs Live Personal Data)

1. **Static Product Knowledge (`rag_product_chunks` + HNSW namespace `rag_product`)**: Stores chunked Markdown documentation from `rag_knowledge/` (all 99 tools, navigation, workflows, APIs, DB schemas, troubleshooting). Shared across all authenticated users; contains zero personal user records or secrets.
2. **User-Owned Unstructured RAG (`rag_chunks`)**: Strictly isolated per `user_id` (foreign key to `users.id`, `ON DELETE CASCADE`) for user-indexed notes or personal documents.
3. **Live Personal Job Assistant Queries (`CHAT_TOOLS` contributed by `job_assistant`)**: Frequently changing personal application statuses, counts, interviews, rejections, skills, and reminders are NEVER served from stale embeddings — `ChatService` executes read-only live SQL queries scoped to `principal.user_id`.
