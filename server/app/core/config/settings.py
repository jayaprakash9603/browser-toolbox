from __future__ import annotations

import os
from collections.abc import Mapping
from contextvars import ContextVar
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Literal, get_args

from pydantic import BaseModel, ConfigDict, Field, SecretStr
from pydantic_settings import BaseSettings, PydanticBaseSettingsSource, SettingsConfigDict

from app.core.config.sources import (
    ConfigFileError,
    DotEnvLayer,
    LayeredYamlSource,
    load_yaml_layers,
)

Environment = Literal["development", "test", "staging", "production"]
ENVIRONMENTS: tuple[str, ...] = get_args(Environment)

SERVER_ROOT = Path(__file__).resolve().parents[3]
DEFAULT_CONFIG_DIR = SERVER_ROOT / "config"


@dataclass(frozen=True, slots=True)
class _FileLayers:
    yaml: tuple[Path, ...] = ()
    dotenv: Path | None = None


_NO_FILES = _FileLayers()
_layers: ContextVar[_FileLayers | None] = ContextVar("bt_config_layers", default=None)


class AppSection(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = "browser-toolbox-server"
    env: Environment = "development"
    public_url: str = "http://localhost:8000"


class HttpSection(BaseModel):
    model_config = ConfigDict(extra="forbid")

    host: str = "127.0.0.1"
    port: int = Field(default=8000, ge=1, le=65535)
    # Exact origins only, e.g. chrome-extension://<id>. Never "*".
    cors_origins: list[str] = Field(default_factory=list)
    docs_enabled: bool = True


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
    modules: dict[str, ModuleSection] = Field(default_factory=dict)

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


def config_files(env: str, config_dir: Path) -> tuple[Path, ...]:
    return (config_dir / "settings.yaml", config_dir / f"settings.{env}.yaml")


def _secret_paths(model: type[BaseModel], prefix: str = "") -> list[str]:
    paths: list[str] = []
    for name, field in model.model_fields.items():
        annotation = field.annotation
        path = f"{prefix}{name}"
        if annotation is SecretStr or SecretStr in get_args(annotation):
            paths.append(path)
        elif isinstance(annotation, type) and issubclass(annotation, BaseModel):
            paths.extend(_secret_paths(annotation, f"{path}."))
    return paths


def _lookup(data: Mapping[str, Any], dotted: str) -> Any:
    current: Any = data
    for part in dotted.split("."):
        if not isinstance(current, Mapping) or part not in current:
            return None
        current = current[part]
    return current


def reject_secrets_in_files(model: type[BaseModel], files: tuple[Path, ...]) -> None:
    """Secrets come from the environment or a secret manager, never from committed YAML."""
    data = load_yaml_layers(files)
    leaked = [path for path in _secret_paths(model) if _lookup(data, path) not in (None, "")]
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

    env_file = (dotenv or SERVER_ROOT / ".env") if selected == "development" else None
    token = _layers.set(_FileLayers(yaml=files, dotenv=env_file))
    try:
        settings = Settings()
    finally:
        _layers.reset(token)
    return settings.model_copy(update={"app": settings.app.model_copy(update={"env": selected})})
