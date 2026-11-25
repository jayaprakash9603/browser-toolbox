# Backend configuration

## Boot configuration

Loaded once at startup by `app.core.config.load_settings`, later sources winning:

1. Defaults in the settings models (`app/core/config/settings.py`, each module's `settings_model`).
2. `server/config/settings.yaml`.
3. `server/config/settings.<env>.yaml`, where `<env>` is `BT_ENV`: `development` (default), `test`,
   `staging` or `production`. YAML layers are deep-merged.
4. `server/.env`, **development only**, and only its `BT__…` keys. Other keys in that file (such as
   `BT_MYSQL_PASSWORD` for Docker Compose) are not application settings.
5. The process environment: `BT__SECTION__KEY`, nested with double underscores, e.g.
   `BT__HTTP__PORT=9000` or `BT__MODULES__EXAMPLE__ENABLED=true`. Lists and objects are JSON:
   `BT__HTTP__CORS_ORIGINS='["chrome-extension://abc"]'`.

Unknown sections and keys are errors, so typos fail fast. `BT_CONFIG_DIR` points at another
configuration directory (the Docker image uses `/srv/config`).

| Key | Default | Notes |
| --- | --- | --- |
| `app.public_url` | `http://localhost:8000` | Used in links the server generates |
| `http.host` / `http.port` | `127.0.0.1` / `8000` | The production overlay binds `0.0.0.0` |
| `http.cors_origins` | `[]` | Exact extension origins; never `*` |
| `http.docs_enabled` | `true` (off in production) | Serves `/api/v1/docs` and `/api/v1/openapi.json` |
| `modules.<id>.enabled` | `false` | Every non-core module is dormant until enabled |
| `modules.<id>.*` | per module | Validated by the module's own settings model |

## Secrets

Secrets are typed `SecretStr` and must come from the environment or a secret manager. If any
`SecretStr` setting has a value in a YAML file, startup stops with the offending keys. Never commit
`server/.env`; `server/.env.example` contains placeholders only.

## Runtime settings (live, reversible)

Beyond boot-time `modules.<id>.enabled`, administrators can patch typed module settings at
runtime. Overrides live in `runtime_config_overrides`; every successful PATCH bumps
`config_version` and publishes `capabilities.changed` on the events stream.

- Descriptors come from each module's Pydantic settings model. Secret fields are omitted from
  the admin API.
- Fields with `json_schema_extra={"reload":"restart_required"}` need a process restart; the admin
  console shows that before apply.
- Use `GET /api/v1/admin/runtime-config/schema` and `GET /api/v1/admin/runtime-config/effective`
  to browse values, `PATCH /api/v1/admin/runtime-config` with optional `If-Match` against the
  revision etag, and `POST /api/v1/admin/runtime-config/rollback` to restore a prior revision.

The capabilities manifest (`GET /api/v1/meta/capabilities`) carries `config_version`,
`issued_at`, `expires_at` and an `ETag`. Clients should send `If-None-Match` and treat `304` as a
valid refresh.

## Checking a configuration

```bash
cd server
uv run python -m app.cli modules   # validates settings and the module graph, lists enabled/dormant
make check                         # ruff, mypy and pytest from server/Makefile
```
