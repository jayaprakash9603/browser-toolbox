from __future__ import annotations

from collections import defaultdict

from app.modules.example.domain.notes import Note


class InMemoryNoteRepository:
    def __init__(self) -> None:
        self._notes: defaultdict[str, list[Note]] = defaultdict(list)

    async def add(self, note: Note) -> None:
        self._notes[note.owner_id].append(note)

    async def list_recent(self, owner_id: str, limit: int) -> list[Note]:
        return list(reversed(self._notes.get(owner_id, [])))[:limit]

    async def count(self, owner_id: str) -> int:
        return len(self._notes.get(owner_id, []))
