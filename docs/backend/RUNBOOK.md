# Operations runbook

## Local stack

```bash
cd server
cp .env.example .env    # set BT_MYSQL_PASSWORD and BT_MYSQL_ROOT_PASSWORD
docker compose --profile db up -d
uv run python -m app.cli migrate --target heads
uv run python -m app.cli serve
```

Optional profiles: `ai` (Ollama), `queue` + `worker` (Redis arq worker), `api` (containerised API).

## Production checklist

- `BT_ENV=production`, `database.url` pointing at managed MySQL 8.4 (`utf8mb4_0900_ai_ci`).
- All `SecretStr` settings from the environment; no secrets in YAML.
- `http.docs_enabled=false`, `app.public_url` https, exact CORS origins for the extension id.
- Redis for rate limits and `queue.backend=arq` with `run_in_api=false`; run `python -m app.worker`.
- `database.auto_schema=none`; run `migrate` as a release step before traffic.
- JSON logs (`observability.log_format=json`), scrape `/metrics`.

## Failure modes

| Symptom | Check |
| --- | --- |
| `503` on `/api/v1/meta/ready` | Database connectivity (`database.url`, pool size). |
| Auth works once then mass logout | Refresh-token reuse detection fired; investigate token theft or client bug. |
| SSE quiet | `events` module enabled; inspect `sse_clients` metric and outbox backlog. |
| Jobs not running | Local: APScheduler in API process. Cloud: worker container + Redis reachable. |