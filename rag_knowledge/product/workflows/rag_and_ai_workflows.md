---
document_id: workflow_rag_and_ai
document_type: workflow
module: rag
tool: ai.assistant
category: ai
subcategory: workflows
route: /career/job-assistant?tab=assistant
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - scripts/rag/discover.mjs
  - scripts/rag/inspect_server.py
  - scripts/rag/generate-knowledge.mjs
  - server/app/modules/rag/application/ingestion.py
  - server/app/modules/rag/application/service.py
  - server/app/modules/rag/adapters/outbound/repository.py
  - server/app/modules/ai/adapters/outbound/local_hnsw.py
  - server/app/cli.py
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# RAG Knowledge Generation, Vector Ingestion & Retrieval Workflow

## Step 1: Generate `rag_knowledge/` from Source Code

Run from the repository root:

```bash
npm run rag:generate
```

This runs `scripts/rag/generate-knowledge.mjs`, which invokes `scripts/rag/discover.mjs` (TypeScript AST + OpenAPI) and `scripts/rag/inspect_server.py` (Python AST + SQLAlchemy models + YAML settings) to produce:
- `rag_knowledge/coverage_report.md`
- `rag_knowledge/manifest.json`
- `rag_knowledge/product/**/*.md` (overview, navigation, architecture, all 99 tools, workflows, integrations, API references, DB schemas, config, troubleshooting, security, glossary).

## Step 2: Ingest into the Vector Database (CLI Command)

Run from the repository root (or inside `server/`):

```bash
# Root convenience commands
npm run rag:ingest
npm run rag:sync     # Runs rag:generate followed by rag:ingest

# Direct Python CLI commands (from server/ or via uv run --directory server)
uv run --directory server python -m app.cli rag ingest --path ../rag_knowledge
uv run --directory server python -m app.cli rag ingest --path ../rag_knowledge --force
uv run --directory server python -m app.cli rag ingest --path ../rag_knowledge --require-real-embeddings
uv run --directory server python -m app.cli rag status
uv run --directory server python -m app.cli rag search "how do I use Job Assistant Kanban board"
```

## What Happens During Ingestion

1. `ingestion.py` walks all Markdown files under `rag_knowledge/`, parses YAML frontmatter, and splits content by Markdown headings (`#`, `##`, `###`) while keeping fenced code and Mermaid blocks intact (~1000-char chunks with ~150-char overlap).
2. Each chunk is prefixed with `[Tool / Document | Route | Section]` so navigation paths and user guides stay attached to retrieved snippets.
3. A SHA-256 `content_hash` skips unchanged documents on incremental runs (pass `--force` to re-embed all documents), and removed files have their stale chunks pruned automatically.
4. `AiBackedEmbedder` generates embeddings via Ollama (`nomic-embed-text`, 768 dimensions) when Ollama is reachable, or falls back cleanly when running offline/in tests (use `--require-real-embeddings` to fail fast if Ollama is unreachable).
5. Chunks and metadata persist in SQL table `rag_product_chunks`, and normalized vectors persist in `LocalHnswVectorStore` under `server/var/ai/vectors/rag_product.json` (plus `.hnsw` when `hnswlib` is installed).

## Step 3: Hybrid Search & Chat Grounding

1. Queries run **hybrid retrieval** combining `LocalHnswVectorStore` dense cosine similarity + `BM25Okapi` lexical scoring + exact tool name/ID/route/heading boosts.
2. `ChatService` combines retrieved product knowledge with live personal Job Assistant SQL tools (`ja.*`) and streams a grounded answer via `OllamaLLM`.
