from __future__ import annotations

from typing import Protocol

from app.modules.example.domain.notes import Note


class NoteRepository(Protocol):
    """Every read and count is scoped to one owner; there is no unscoped query."""

    async def add(self, note: Note) -> None: ...

    async def list_recent(self, owner_id: str, limit: int) -> list[Note]: ...

    async def count(self, owner_id: str) -> int: ...
