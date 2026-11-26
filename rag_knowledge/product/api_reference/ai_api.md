---
document_id: api_ai
document_type: api_reference
module: ai
tool: backend
category: backend_api
subcategory: ai
route: /api/v1/ai
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - server/app/modules/ai/plugin.py
  - server/app/modules/ai/adapters/inbound/http.py
  - server/app/modules/ai/application/circuit.py
  - server/app/modules/ai/application/executor.py
  - server/app/modules/ai/application/ports.py
  - server/app/modules/ai/application/prompts.py
  - server/app/modules/ai/application/registry.py
  - server/app/modules/ai/application/router.py
  - server/app/modules/ai/application/schema.py
  - server/app/modules/ai/application/tasks.py
  - src/generated/backend/openapi.json
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Backend API Reference — AI platform (`ai`)

## Module Overview
- **Module ID**: `ai`
- **Description**: LLM routing, task execution, optional cache and local vector search.
- **API Prefix**: `/api/v1/ai`
- **Requires**: `audit`
- **Optional Dependencies**: `users`
- **Capabilities**: `ai.execute`, `ai.health`
- **Feature Flags**: `tasks` (Structured AI task API); `cache` (Optional ai_cache persistence); `vector` (Local vector index API)
- **Database Tables**: `ai_runs`, `ai_cache`

## HTTP Endpoints (3)
- **`GET /api/v1/ai/health`**
  - Operation ID: `aiHealth` | Access: `public` | Response: `200 application/json` (`app__modules__ai__adapters__inbound__http__HealthOut`)
- **`GET /api/v1/ai/tasks`**
  - Operation ID: `aiListTasks` | Access: `authenticated` | Response: `200 application/json` (`TaskOut`)
- **`POST /api/v1/ai/run`**
  - Operation ID: `aiRunTask` | Access: `authenticated` | Response: `200 application/json` (`RunOut`)
  - Request Body: `RunIn` (fields: `task`, `input`, `consent`)
