# Twelve-Factor mapping

How the backend in `server/` meets each factor, and where that is enforced.

| Factor | How | Enforced by |
| --- | --- | --- |
| I. Codebase | One repository. The extension and `server/` ship from the same commit; modules carry their own versions. | CI runs both on every push |
| II. Dependencies | Declared in `server/pyproject.toml`, locked in `server/uv.lock`, installed with `uv sync --frozen`. Python 3.12 is pinned in `.python-version`. Nothing assumes system packages. | `uv sync --frozen` in CI and the Dockerfile |
| III. Config | Non-secret defaults in `config/settings.yaml` + `settings.<env>.yaml`; everything can be overridden by `BT__SECTION__KEY` variables; `BT_ENV` picks the overlay. Secrets only come from the environment or a secret manager: a `SecretStr` value found in YAML stops startup. `server/.env` is read in development only and only its `BT__` keys. | `load_settings`, `reject_secrets_in_files`, `tests/core/test_config.py` |
| IV. Backing services | MySQL, Ollama, Redis, the vector index, mail and object storage are attached resources chosen by URL/config, behind ports. Swapping one is a configuration change. | Module adapters behind `application/ports.py` |
| V. Build, release, run | Build: Docker image from `server/Dockerfile` (CI builds it). Release: image + environment. Run: `python -m app.cli serve`. Database migrations are a separate release step. | `server-image` CI job |
| VI. Processes | API processes are stateless; state lives in MySQL, the vector store and object storage. In-memory state is limited to caches that can be rebuilt. | Code review; the example module's in-memory store is a dev adapter only |
| VII. Port binding | Uvicorn binds `BT__HTTP__HOST:BT__HTTP__PORT` (127.0.0.1:8000 locally, 0.0.0.0 in the image). | `app/cli.py` |
| VIII. Concurrency | API and worker processes scale independently (APScheduler locally, arq + Redis when scaled out). | Compose `queue` profile |
| IX. Disposability | Fast start, graceful stop: modules start in dependency order and stop in reverse through the FastAPI lifespan. Jobs are idempotent and retried. | `tests/core/test_plugin_loader.py` |
| X. Dev/prod parity | The same MySQL 8.4 and Ollama run locally through Compose. Unit tests use SQLite and fakes for speed; MySQL integration tests run wherever Docker is available, including CI. | `compose.yaml`, test markers |
| XI. Logs | Structured events to stdout; no prompts, selected text or raw page/email content by default. | Logging configuration |
| XII. Admin processes | One-off commands run against the same release: `python -m app.cli modules`, `admin bootstrap`, `db upgrade`, reindexing. | `app/cli.py` |

## Local-first defaults

- Every Compose service binds to `127.0.0.1` and none has a default password; MySQL refuses to start until `BT_MYSQL_PASSWORD` and `BT_MYSQL_ROOT_PASSWORD` are set in `server/.env`.
- Ollama is the only AI provider configured by default. Cloud providers are never constructed or called unless explicitly configured.
- CORS allows only the exact extension origins listed in `http.cors_origins`; `*` is never used.
