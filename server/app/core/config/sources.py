from __future__ import annotations

import json
from collections.abc import Iterable, Mapping
from pathlib import Path
from typing import Any

import yaml
from dotenv import dotenv_values
from pydantic.fields import FieldInfo
from pydantic_settings import BaseSettings, PydanticBaseSettingsSource


class ConfigFileError(ValueError):
    """A configuration file exists but cannot be used."""


def deep_merge(base: Mapping[str, Any], override: Mapping[str, Any]) -> dict[str, Any]:
    """Merges mappings recursively; lists and scalars in `override` replace those in `base`."""
    merged: dict[str, Any] = dict(base)
    for key, value in override.items():
        current = merged.get(key)
        if isinstance(current, Mapping) and isinstance(value, Mapping):
            merged[key] = deep_merge(current, value)
        else:
            merged[key] = value
    return merged


def load_yaml_layers(files: Iterable[Path]) -> dict[str, Any]:
    data: dict[str, Any] = {}
    for path in files:
        if not path.is_file():
            continue
        try:
            loaded = yaml.safe_load(path.read_text(encoding="utf-8"))
        except yaml.YAMLError as error:
            raise ConfigFileError(f"{path}: invalid YAML ({error})") from error
        if loaded is None:
            continue
        if not isinstance(loaded, Mapping):
            raise ConfigFileError(f"{path}: top level must be a mapping")
        data = deep_merge(data, loaded)
    return data


def _parse_value(value: str) -> Any:
    stripped = value.strip()
    if stripped[:1] in ("[", "{"):
        try:
            return json.loads(stripped)
        except json.JSONDecodeError:
            return value
    return value


def load_dotenv_layer(path: Path | None, prefix: str = "BT__") -> dict[str, Any]:
    """`BT__SECTION__KEY=value` lines from a development `.env`, as nested settings. Other keys
    (Docker Compose variables such as `BT_MYSQL_PASSWORD`) are not application settings."""
    data: dict[str, Any] = {}
    if path is None or not path.is_file():
        return data
    for key, value in dotenv_values(path).items():
        if value is None or not key.upper().startswith(prefix):
            continue
        parts = [part for part in key[len(prefix) :].lower().split("__") if part]
        if not parts:
            continue
        nested: Any = _parse_value(value)
        for part in reversed(parts):
            nested = {part: nested}
        data = deep_merge(data, nested)
    return data


class _MappingSource(PydanticBaseSettingsSource):
    def __init__(self, settings_cls: type[BaseSettings], data: dict[str, Any]) -> None:
        super().__init__(settings_cls)
        self._data = data

    def get_field_value(self, field: FieldInfo, field_name: str) -> tuple[Any, str, bool]:
        return self._data.get(field_name), field_name, False

    def __call__(self) -> dict[str, Any]:
        return dict(self._data)


class DotEnvLayer(_MappingSource):
    """Development-only `.env`, between YAML and the real process environment."""

    def __init__(self, settings_cls: type[BaseSettings], path: Path | None) -> None:
        super().__init__(settings_cls, load_dotenv_layer(path))


class LayeredYamlSource(_MappingSource):
    """`settings.yaml` then `settings.<env>.yaml`, deep-merged. Lowest precedence after defaults."""

    def __init__(self, settings_cls: type[BaseSettings], files: Iterable[Path]) -> None:
        super().__init__(settings_cls, load_yaml_layers(files))
