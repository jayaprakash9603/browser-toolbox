---
document_id: api_chat
document_type: api_reference
module: chat
tool: ai.assistant
category: backend_api
subcategory: chat
route: /api/v1/chat
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - server/app/modules/chat/plugin.py
  - server/app/modules/chat/adapters/inbound/http.py
  - server/app/modules/chat/application/ports.py
  - server/app/modules/chat/application/registry.py
  - server/app/modules/chat/application/retrieval.py
  - server/app/modules/chat/application/service.py
  - server/app/modules/chat/application/tools.py
  - src/generated/backend/openapi.json
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Backend API Reference — Chat (`chat`)

## Module Overview
- **Module ID**: `chat`
- **Description**: Conversations, streamed replies, product RAG and contributed tools.
- **API Prefix**: `/api/v1/chat`
- **Requires**: `users`, `auth`
- **Optional Dependencies**: `rag`, `ai`
- **Capabilities**: `chat.conversations`, `chat.messages`
- **Feature Flags**: `conversations` (Conversation threads)
- **Database Tables**: `chat_conversations`, `chat_messages`

## HTTP Endpoints (5)
- **`GET /api/v1/chat/tools`**
  - Operation ID: `chatListTools` | Access: `authenticated` | Response: `200 application/json` (`ToolOut`)
- **`POST /api/v1/chat/conversations`**
  - Operation ID: `chatCreateConversation` | Access: `authenticated` | Response: `201 application/json` (`ConversationOut`)
  - Request Body: `ConversationIn` (fields: `title`)
- **`POST /api/v1/chat/conversations/{conversation_id}/messages`**
  - Operation ID: `chatPostMessage` | Access: `authenticated` | Response: `200 application/json`
  - Request Body: `MessageIn` (fields: `content`)
- **`GET /api/v1/chat/conversations`**
  - Operation ID: `chatListConversations` | Access: `authenticated` | Response: `200 application/json`
- **`GET /api/v1/chat/conversations/{conversation_id}/messages`**
  - Operation ID: `chatListMessages` | Access: `authenticated` | Response: `200 application/json`
