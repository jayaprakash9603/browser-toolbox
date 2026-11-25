"""Structured JSON logs with request correlation and redaction.

Logs record events, ids, counts and timings. They never record selected text, prompts, emails,
resumes or tokens; the redaction processor is a safety net, not permission to log content."""

from __future__ import annotations

import logging
import sys
from collections.abc import MutableMapping
from typing import Any

import structlog

from app.core.config import Settings
from app.core.security.redaction import REDACTED, SecretScanner


def _redactor(scanner: SecretScanner, deny: frozenset[str]) -> Any:
    def processor(_: Any, __: str, event: MutableMapping[str, Any]) -> MutableMapping[str, Any]:
        for key in list(event.keys()):
            if key.lower() in deny:
                event[key] = REDACTED
            elif key not in ("event", "timestamp", "level", "logger"):
                event[key] = scanner.redact_value(event[key], deny)
        return event

    return processor


def configure_logging(settings: Settings, scanner: SecretScanner) -> None:
    section = settings.observability
    level = getattr(logging, section.log_level)
    deny = frozenset(field.lower() for field in settings.redaction.deny_fields)
    renderer: Any = (
        structlog.dev.ConsoleRenderer(colors=False)
        if section.log_format == "console"
        else structlog.processors.JSONRenderer()
    )
    processors: list[Any] = [
        structlog.contextvars.merge_contextvars,
        structlog.processors.add_log_level,
        structlog.processors.TimeStamper(fmt="iso", utc=True),
        structlog.processors.format_exc_info,
    ]
    if settings.redaction.enabled:
        processors.append(_redactor(scanner, deny))
    processors.append(renderer)
    structlog.configure(
        processors=processors,
        wrapper_class=structlog.make_filtering_bound_logger(level),
        logger_factory=structlog.PrintLoggerFactory(file=sys.stdout),
        cache_logger_on_first_use=False,
    )
    logging.basicConfig(level=level, stream=sys.stdout, format="%(message)s", force=True)
    for noisy in ("uvicorn.access", "apscheduler.executors.default", "apscheduler.scheduler"):
        logging.getLogger(noisy).setLevel(logging.WARNING)
