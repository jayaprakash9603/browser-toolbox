from __future__ import annotations

import json
import re
from collections.abc import Mapping
from typing import Any


def extract_json(text: str) -> Any:
    stripped = text.strip()
    if stripped.startswith(("{", "[")):
        return json.loads(stripped)
    fenced = re.search(r"```(?:json)?\s*(\{[\s\S]*?\}|\[[\s\S]*?\])\s*```", stripped)
    if fenced:
        return json.loads(fenced.group(1))
    raise ValueError("response is not JSON")


def _matches_type(value: Any, spec: Mapping[str, Any]) -> bool:
    expected = spec.get("type")
    if expected == "string":
        return isinstance(value, str)
    if expected == "integer":
        return isinstance(value, int) and not isinstance(value, bool)
    if expected == "number":
        return isinstance(value, int | float) and not isinstance(value, bool)
    if expected == "boolean":
        return isinstance(value, bool)
    if expected == "array":
        return isinstance(value, list)
    if expected == "object":
        return isinstance(value, dict)
    return True


def validate_against_schema(data: Any, schema: Mapping[str, Any] | None) -> bool:
    if schema is None:
        return isinstance(data, dict)
    expected = schema.get("type", "object")
    if expected == "object":
        if not isinstance(data, dict):
            return False
        required = schema.get("required", [])
        if not all(key in data for key in required):
            return False
        properties = schema.get("properties", {})
        return all(
            _matches_type(data[key], spec)
            for key, spec in properties.items()
            if key in data and isinstance(spec, Mapping)
        )
    return _matches_type(data, schema)


REPAIR_TEMPLATE = """The previous answer was invalid JSON for the required schema.
Return corrected JSON only. Schema:
{schema}

Previous output:
{previous}
"""


def build_repair_prompt(previous: str, schema: Mapping[str, Any] | None) -> str:
    schema_text = json.dumps(schema or {"type": "object"}, indent=2)
    return REPAIR_TEMPLATE.format(schema=schema_text, previous=previous.strip())
