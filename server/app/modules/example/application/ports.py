from __future__ import annotations

from typing import Protocol

from app.modules.example.domain.notes import Note


class NoteRepository(Protocol):
    async def add(self, note: Note) -> None: ...

    async def list_recent(self, limit: int) -> list[Note]: ...

    async def count(self) -> int: ...
