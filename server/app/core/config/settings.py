from __future__ import annotations

import os
from collections.abc import Mapping
from contextvars import ContextVar
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Literal, get_args

from pydantic import BaseModel, ConfigDict, Field, PrivateAttr, SecretStr
from pydantic_settings import BaseSettings, PydanticBaseSettingsSource, SettingsConfigDict

from app.core.config.sources import (
    ConfigFileError,
    DotEnvLayer,
    LayeredYamlSource,
    load_yaml_layers,
)

Environment = Literal["development", "test", "staging", "production"]
ENVIRONMENTS: tuple[str, ...] = get_args(Environment)
DEPLOYED: frozenset[str] = frozenset({"staging", "production"})

SERVER_ROOT = Path(__file__).resolve().parents[3]
DEFAULT_CONFIG_DIR = SERVER_ROOT / "config"
LOCAL_STATE_DIR = SERVER_ROOT / "var"


@dataclass(frozen=True, slots=True)
class _FileLayers:
    yaml: tuple[Path, ...] = ()
    dotenv: Path | None = None


_NO_FILES = _FileLayers()
_layers: ContextVar[_FileLayers | None] = ContextVar("bt_config_layers", default=None)


class _Section(BaseModel):
    model_config = ConfigDict(extra="forbid")


class AppSection(_Section):
    name: str = "browser-toolbox-server"
    env: Environment = "development"
    public_url: str = "http://localhost:8000"


class HttpSection(_Section):
    host: str = "127.0.0.1"
    port: int = Field(default=8000, ge=1, le=65535)
    # Exact origins only, e.g. chrome-extension://<id>. Never "*".
    cors_origins: list[str] = Field(default_factory=list)
    docs_enabled: bool = True
    # Proxies whose X-Forwarded-For is trusted for client addresses (rate limits, audit hashes).
    trusted_proxies: list[str] = Field(default_factory=list)


class DatabaseSection(_Section):
    # mysql+aiomysql://user:password@host:3306/browser_toolbox. Development falls back to a
    # SQLite file under server/var when unset; staging and production must set it.
    url: SecretStr | None = None
    pool_size: int = Field(default=10, ge=1, le=200)
    max_overflow: int = Field(default=10, ge=0, le=200)
    pool_recycle_s: int = Field(default=1800, ge=30)
    pool_timeout_s: float = Field(default=10, gt=0)
    echo: bool = False
    # How the schema comes up at startup: Alembic (development), metadata (tests) or never
    # (deployments run `python -m app.cli migrate` as a release step).
    auto_schema: Literal["none", "migrate", "create_all"] = "none"


class SecuritySection(_Section):
    jwt_secret: SecretStr | None = None
    cursor_secret: SecretStr | None = None
    token_pepper: SecretStr | None = None
    # Comma-separated `kid:base64url-key` entries (32-byte keys). The first one encrypts new data;
    # the rest stay readable so keys can rotate.
    encryption_keys: SecretStr | None = None
    jwt_issuer: str = "browser-toolbox"
    access_token_ttl_s: int = Field(default=900, ge=60, le=3600)
    refresh_token_ttl_days: int = Field(default=30, ge=1, le=180)
    session_refresh_ttl_h: int = Field(default=24, ge=1, le=720)
    step_up_ttl_s: int = Field(default=300, ge=30, le=1800)
    cursor_ttl_s: int = Field(default=3600, ge=60)
    max_body_bytes: int = Field(default=1_048_576, ge=1024)
    max_upload_bytes: int = Field(default=10_485_760, ge=1024)
    hsts: bool = False
    password_min_length: int = Field(default=10, ge=8, le=128)


class RedactionSection(_Section):
    enabled: bool = True
    on_detect: Literal["redact", "block"] = "redact"
    stream_lookback_chars: int = Field(default=128, ge=16, le=4096)
    deny_fields: list[str] = Field(
        default_factory=lambda: [
            "password",
            "new_password",
            "current_password",
            "token",
            "access_token",
            "refresh_token",
            "id_token",
            "authorization",
            "cookie",
            "secret",
            "api_key",
            "client_secret",
            "code_verifier",
        ]
    )


class RateLimitSection(_Section):
    backend: Literal["memory", "redis"] = "memory"
    redis_url: SecretStr | None = None
    login_per_ip: int = Field(default=30, ge=1)
    login_per_account: int = Field(default=8, ge=1)
    login_window_s: int = Field(default=900, ge=60)
    register_per_ip_per_hour: int = Field(default=10, ge=1)
    reset_per_ip_per_hour: int = Field(default=10, ge=1)
    reset_per_account_per_hour: int = Field(default=3, ge=1)
    verify_per_account_per_hour: int = Field(default=3, ge=1)
    # Redeeming reset/verification links, so tokens cannot be brute-forced from one address.
    token_checks_per_ip_per_hour: int = Field(default=30, ge=1)
    api_per_user_per_minute: int = Field(default=600, ge=10)


class MailSection(_Section):
    # console prints mail to the log (development); memory keeps it for tests.
    provider: Literal["console", "memory", "smtp", "postmark", "resend", "sendgrid"] = "console"
    from_address: str = "One Panel <no-reply@localhost>"
    reply_to: str | None = None
    smtp_host: str | None = None
    smtp_port: int = Field(default=587, ge=1, le=65535)
    smtp_username: str | None = None
    smtp_password: SecretStr | None = None
    smtp_starttls: bool = True
    api_key: SecretStr | None = None
    timeout_s: float = Field(default=10, gt=0, le=60)


class QueueSection(_Section):
    # inprocess runs scheduled and queued jobs on asyncio (local); arq needs Redis (cloud).
    backend: Literal["inprocess", "arq"] = "inprocess"
    redis_url: SecretStr | None = None
    # Local single-process mode: the API process also runs the scheduler and outbox dispatcher.
    run_in_api: bool = True
    outbox_poll_s: float = Field(default=2.0, gt=0, le=60)
    max_concurrency: int = Field(default=4, ge=1, le=64)


class RuntimeSection(_Section):
    # Lifetime of a capability manifest; the extension hides backend features after expiry.
    manifest_ttl_s: int = Field(default=300, ge=30, le=86_400)
    # How often each process re-reads runtime config written by another process.
    poll_interval_s: float = Field(default=5.0, ge=0.5, le=300)


class ObservabilitySection(_Section):
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"
    log_format: Literal["json", "console"] = "json"
    metrics_enabled: bool = True
    # When set, GET /metrics needs `Authorization: Bearer <token>`.
    metrics_token: SecretStr | None = None


class ModuleSection(BaseModel):
    """Raw per-module block; the module's own settings model validates everything else."""

    model_config = ConfigDict(extra="allow")

    enabled: bool = False


class Settings(BaseSettings):
    """Boot configuration. Precedence: defaults < settings.yaml < settings.<env>.yaml < .env
    (development only) < process environment (`BT__SECTION__KEY`)."""

    model_config = SettingsConfigDict(
        env_prefix="BT__",
        env_nested_delimiter="__",
        extra="forbid",
        case_sensitive=False,
    )

    app: AppSection = Field(default_factory=AppSection)
    http: HttpSection = Field(default_factory=HttpSection)
    database: DatabaseSection = Field(default_factory=DatabaseSection)
    security: SecuritySection = Field(default_factory=SecuritySection)
    redaction: RedactionSection = Field(default_factory=RedactionSection)
    rate_limit: RateLimitSection = Field(default_factory=RateLimitSection)
    mail: MailSection = Field(default_factory=MailSection)
    queue: QueueSection = Field(default_factory=QueueSection)
    runtime: RuntimeSection = Field(default_factory=RuntimeSection)
    observability: ObservabilitySection = Field(default_factory=ObservabilitySection)
    modules: dict[str, ModuleSection] = Field(default_factory=dict)

    _file_data: dict[str, Any] = PrivateAttr(default_factory=dict)

    @classmethod
    def settings_customise_sources(
        cls,
        settings_cls: type[BaseSettings],
        init_settings: PydanticBaseSettingsSource,
        env_settings: PydanticBaseSettingsSource,
        dotenv_settings: PydanticBaseSettingsSource,
        file_secret_settings: PydanticBaseSettingsSource,
    ) -> tuple[PydanticBaseSettingsSource, ...]:
        layers = _layers.get() or _NO_FILES
        return (
            init_settings,
            env_settings,
            DotEnvLayer(settings_cls, layers.dotenv),
            file_secret_settings,
            LayeredYamlSource(settings_cls, layers.yaml),
        )

    def module_section(self, module_id: str) -> ModuleSection:
        return self.modules.get(module_id) or ModuleSection()

    @property
    def file_data(self) -> Mapping[str, Any]:
        """Merged YAML layers, kept so module settings can reject secrets found in files."""
        return self._file_data

    @property
    def is_deployed(self) -> bool:
        return self.app.env in DEPLOYED


def config_files(env: str, config_dir: Path) -> tuple[Path, ...]:
    return (config_dir / "settings.yaml", config_dir / f"settings.{env}.yaml")


def secret_paths(model: type[BaseModel], prefix: str = "") -> list[str]:
    paths: list[str] = []
    for name, field in model.model_fields.items():
        annotation = field.annotation
        path = f"{prefix}{name}"
        if annotation is SecretStr or SecretStr in get_args(annotation):
            paths.append(path)
        elif isinstance(annotation, type) and issubclass(annotation, BaseModel):
            paths.extend(secret_paths(annotation, f"{path}."))
    return paths


def lookup(data: Mapping[str, Any], dotted: str) -> Any:
    current: Any = data
    for part in dotted.split("."):
        if not isinstance(current, Mapping) or part not in current:
            return None
        current = current[part]
    return current


def secrets_in(model: type[BaseModel], data: Mapping[str, Any], prefix: str = "") -> list[str]:
    return [
        f"{prefix}{path}"
        for path in secret_paths(model)
        if lookup(data, f"{prefix}{path}") not in (None, "")
    ]


def reject_secrets_in_files(model: type[BaseModel], files: tuple[Path, ...]) -> None:
    """Secrets come from the environment or a secret manager, never from committed YAML."""
    leaked = secrets_in(model, load_yaml_layers(files))
    if leaked:
        raise ConfigFileError(
            "secrets must be set through the environment, not YAML: " + ", ".join(sorted(leaked))
        )


def load_settings(
    *,
    env: str | None = None,
    config_dir: Path | None = None,
    dotenv: Path | None = None,
) -> Settings:
    selected = env or os.environ.get("BT_ENV", "development")
    if selected not in ENVIRONMENTS:
        raise ConfigFileError(f"BT_ENV must be one of {', '.join(ENVIRONMENTS)} (got {selected!r})")
    directory = config_dir or Path(os.environ.get("BT_CONFIG_DIR", str(DEFAULT_CONFIG_DIR)))
    files = config_files(selected, directory)
    reject_secrets_in_files(Settings, files)

    init: dict[str, Any] = {}
    # BT_DATABASE_URL is the conventional name; BT__DATABASE__URL wins when both are set.
    alias = os.environ.get("BT_DATABASE_URL")
    if alias and not any(key.upper() == "BT__DATABASE__URL" for key in os.environ):
        init["database"] = {"url": alias}

    env_file = (dotenv or SERVER_ROOT / ".env") if selected == "development" else None
    token = _layers.set(_FileLayers(yaml=files, dotenv=env_file))
    try:
        settings = Settings(**init)
    finally:
        _layers.reset(token)
    settings = settings.model_copy(
        update={"app": settings.app.model_copy(update={"env": selected})}
    )
    settings._file_data = load_yaml_layers(files)
    return settings


def deployment_problems(settings: Settings) -> list[str]:
    """Configuration that is acceptable on a laptop but never in staging or production."""
    problems: list[str] = []
    if "*" in settings.http.cors_origins:
        problems.append("http.cors_origins must list exact origins, never '*'")
    if not settings.is_deployed:
        return problems
    security = settings.security
    required = {
        "database.url": settings.database.url,
        "security.jwt_secret": security.jwt_secret,
        "security.cursor_secret": security.cursor_secret,
        "security.token_pepper": security.token_pepper,
        "security.encryption_keys": security.encryption_keys,
    }
    problems.extend(
        f"{key} must be set (BT__{key.upper().replace('.', '__')})"
        for key, value in required.items()
        if value is None
    )
    if settings.database.auto_schema == "create_all":
        problems.append("database.auto_schema=create_all is for tests only")
    if settings.mail.provider in ("console", "memory"):
        problems.append("mail.provider must be a real provider outside development")
    if settings.queue.backend != "arq" or settings.queue.redis_url is None:
        problems.append("queue.backend must be arq with queue.redis_url outside development")
    if settings.queue.run_in_api:
        problems.append("queue.run_in_api must be false; run `python -m app.worker` separately")
    if settings.rate_limit.backend != "redis" or settings.rate_limit.redis_url is None:
        problems.append("rate_limit.backend must be redis with rate_limit.redis_url")
    if not settings.app.public_url.startswith("https://"):
        problems.append("app.public_url must be https outside development")
    return problems
