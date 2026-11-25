# Backend HTTP API

- **Base URL:** `{public_url}/api/v1` (default `http://localhost:8000/api/v1`).
- **OpenAPI:** `/api/v1/openapi.json` and `/api/v1/docs` when `http.docs_enabled` is true.
- **Errors:** RFC 7807 `application/problem+json` with `code`, `detail`, `request_id` and optional
  `errors[]` for validation.
- **Auth:** `Authorization: Bearer <access_token>` unless the operation is public (see
  `tests/core/test_public_routes.py`).
- **Step-up:** sensitive admin routes require `X-Step-Up: <token>` from `POST /api/v1/auth/step-up`.
- **Idempotency:** `Idempotency-Key` on supported `POST` routes (registration, etc.).
- **Collections:** list endpoints use `filter`, `sort`, `limit`, `cursor`, `q` and `fields` per
  the query framework; responses use `{ "data": [...], "page": { ... } }`.
- **Realtime:** `GET /api/v1/events/stream` (SSE) with `Last-Event-ID` resume and 15s heartbeats.

Generate a typed client from the running server:

```bash
cd server && make serve   # in another terminal
cd .. && npm run api:gen
```