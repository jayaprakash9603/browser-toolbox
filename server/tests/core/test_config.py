from __future__ import annotations

from pathlib import Path

import pytest
from pydantic import BaseModel, SecretStr, ValidationError

from app.core.config import ENVIRONMENTS, ConfigFileError, load_settings
from app.core.config.settings import reject_secrets_in_files


def write(directory: Path, name: str, text: str) -> Path:
    path = directory / name
    path.write_text(text, encoding="utf-8")
    return path


def test_layers_merge_deeply_and_env_overlay_wins(tmp_path: Path) -> None:
    write(
        tmp_path,
        "settings.yaml",
        "http:\n  port: 9000\n  docs_enabled: true\n"
        "modules:\n  example:\n    enabled: false\n    max_notes: 5\n",
    )
    write(
        tmp_path,
        "settings.staging.yaml",
        "http:\n  docs_enabled: false\nmodules:\n  example:\n    enabled: true\n",
    )

    settings = load_settings(env="staging", config_dir=tmp_path)

    assert settings.app.env == "staging"
    assert settings.http.port == 9000
    assert settings.http.docs_enabled is False
    assert settings.modules["example"].enabled is True
    assert settings.modules["example"].model_extra == {"max_notes": 5}


def test_process_environment_beats_yaml(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    write(tmp_path, "settings.yaml", "http:\n  port: 9000\n")
    monkeypatch.setenv("BT__HTTP__PORT", "9100")
    monkeypatch.setenv("BT__MODULES__EXAMPLE__ENABLED", "true")

    settings = load_settings(env="test", config_dir=tmp_path)

    assert settings.http.port == 9100
    assert settings.module_section("example").enabled is True


def test_dotenv_is_only_read_in_development(tmp_path: Path) -> None:
    dotenv = write(
        tmp_path,
        ".env",
        "BT_ENV=development\nBT_MYSQL_PASSWORD=compose-only\nBT__HTTP__PORT=9200\n",
    )

    assert load_settings(env="development", config_dir=tmp_path, dotenv=dotenv).http.port == 9200
    assert load_settings(env="production", config_dir=tmp_path, dotenv=dotenv).http.port == 8000


def test_dotenv_typos_in_app_settings_are_rejected(tmp_path: Path) -> None:
    dotenv = write(tmp_path, ".env", "BT__HTPP__PORT=9200\n")

    with pytest.raises(ValidationError):
        load_settings(env="development", config_dir=tmp_path, dotenv=dotenv)


def test_unknown_sections_are_rejected(tmp_path: Path) -> None:
    write(tmp_path, "settings.yaml", "htpp:\n  port: 1\n")

    with pytest.raises(ValidationError):
        load_settings(env="test", config_dir=tmp_path)


def test_unknown_environment_is_rejected(tmp_path: Path) -> None:
    with pytest.raises(ConfigFileError, match="BT_ENV"):
        load_settings(env="prod", config_dir=tmp_path)


def test_broken_yaml_names_the_file(tmp_path: Path) -> None:
    write(tmp_path, "settings.yaml", "http: [unclosed\n")

    with pytest.raises(ConfigFileError, match=r"settings\.yaml"):
        load_settings(env="test", config_dir=tmp_path)


def test_secrets_cannot_come_from_yaml(tmp_path: Path) -> None:
    class Security(BaseModel):
        signing_key: SecretStr | None = None

    class WithSecrets(BaseModel):
        security: Security = Security()

    leaked = write(tmp_path, "settings.yaml", "security:\n  signing_key: hunter2\n")
    clean = write(tmp_path, "settings.test.yaml", "security:\n  signing_key: ''\n")

    with pytest.raises(ConfigFileError, match=r"security\.signing_key"):
        reject_secrets_in_files(WithSecrets, (leaked,))
    reject_secrets_in_files(WithSecrets, (clean,))


@pytest.mark.parametrize("env", ENVIRONMENTS)
def test_shipped_configuration_loads_and_keeps_modules_dormant(env: str, tmp_path: Path) -> None:
    settings = load_settings(env=env, dotenv=tmp_path / "absent.env")

    assert settings.app.env == env
    assert settings.module_section("example").enabled is False
    assert "*" not in settings.http.cors_origins
