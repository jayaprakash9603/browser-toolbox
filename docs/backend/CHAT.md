# Chat and RAG

## Modules

- **RAG** (`/api/v1/rag/*`) — contributed sources, chunk indexing and vector search. Local dev uses `FakeEmbedder` and in-process cosine search.
- **Chat** (`/api/v1/chat/*`) — conversations, SSE replies, and contributed tools via `register_chat_tools`.

Enable both in `settings.development.yaml` for local testing. The extension AI Assistant tool talks to chat; Job Assistant can register RAG sources in a later pass.

## Streaming

`POST /api/v1/chat/conversations/{id}/messages` returns `text/event-stream` with `status`, `token`, and `message_end` events. The extension parses these through the backend proxy (no remote code).

## Security

- All routes require a verified account unless noted in OpenAPI `x-bt-access`.
- Prompts and retrieved chunks pass through `SecretScanner` redaction before logging.
- Rich answer blocks and in-browser code execution follow [ARCHITECTURE.md](./ARCHITECTURE.md) §8b; Python runner stays server-side only in this MVP.