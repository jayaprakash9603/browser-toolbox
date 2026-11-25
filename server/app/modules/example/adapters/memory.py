from __future__ import annotations

from app.modules.example.domain.notes import Note


class InMemoryNoteRepository:
    def __init__(self) -> None:
        self._notes: list[Note] = []

    async def add(self, note: Note) -> None:
        self._notes.append(note)

    async def list_recent(self, limit: int) -> list[Note]:
        return list(reversed(self._notes))[:limit]

    async def count(self) -> int:
        return len(self._notes)
