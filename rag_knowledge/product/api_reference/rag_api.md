---
document_id: api_rag
document_type: api_reference
module: rag
tool: backend
category: backend_api
subcategory: rag
route: /api/v1/rag
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - server/app/modules/rag/plugin.py
  - server/app/modules/rag/adapters/inbound/http.py
  - server/app/modules/rag/application/ingestion.py
  - server/app/modules/rag/application/ports.py
  - server/app/modules/rag/application/registry.py
  - server/app/modules/rag/application/service.py
  - server/app/modules/rag/application/sources.py
  - src/generated/backend/openapi.json
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Backend API Reference — RAG (`rag`)

## Module Overview
- **Module ID**: `rag`
- **Description**: Chunk indexing, contributed sources, product knowledge base and hybrid search.
- **API Prefix**: `/api/v1/rag`
- **Requires**: `users`, `auth`
- **Optional Dependencies**: `ai`
- **Capabilities**: `rag.index`, `rag.search`, `rag.status`
- **Feature Flags**: `indexing` (Document chunk indexing); `search` (Semantic search API)
- **Database Tables**: `rag_chunks`, `rag_product_chunks`

## HTTP Endpoints (5)
- **`GET /api/v1/rag/sources`**
  - Operation ID: `ragListSources` | Access: `authenticated` | Response: `200 application/json` (`SourceOut`)
- **`GET /api/v1/rag/status`**
  - Operation ID: `ragStatus` | Access: `authenticated` | Response: `200 application/json` (`StatusOut`)
- **`POST /api/v1/rag/index`**
  - Operation ID: `ragIndex` | Access: `authenticated` | Response: `200 application/json` (`IndexOut`)
  - Request Body: `IndexIn` (fields: `source_id`, `document_id`, `chunks`)
- **`POST /api/v1/rag/search`**
  - Operation ID: `ragSearch` | Access: `authenticated` | Response: `200 application/json` (`SearchOut`)
  - Request Body: `SearchIn` (fields: `query`, `limit`, `scope`, `document_type`, `tool`)
- **`GET /api/v1/rag/product/status`**
  - Operation ID: `ragProductStatus` | Access: `authenticated` | Response: `200 application/json` (`ProductStatusOut`)

## Scheduled Background Tasks
- **`rag.embed.pending`** (schedule: `on-demand`, status: `implemented`)
