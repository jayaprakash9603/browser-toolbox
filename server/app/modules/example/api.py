"""Public surface for other modules. Everything else in this package is private."""

from __future__ import annotations

from app.core.container import ServiceKey
from app.modules.example.application.use_cases import NoteService

EXAMPLE_NOTES = ServiceKey[NoteService]("example.notes")

__all__ = ["EXAMPLE_NOTES", "NoteService"]
