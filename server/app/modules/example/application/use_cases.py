from __future__ import annotations

from collections.abc import Callable
from datetime import datetime

from app.modules.example.application.ports import NoteRepository
from app.modules.example.domain.notes import Note, new_note


class NoteLimitReached(RuntimeError):
    pass


class NoteService:
    def __init__(
        self,
        repository: NoteRepository,
        *,
        new_id: Callable[[], str],
        clock: Callable[[], datetime],
        max_notes: int,
    ) -> None:
        self._repository = repository
        self._new_id = new_id
        self._clock = clock
        self._max_notes = max_notes

    async def create(self, title: str, body: str) -> Note:
        if await self._repository.count() >= self._max_notes:
            raise NoteLimitReached(f"at most {self._max_notes} notes")
        note = new_note(self._new_id(), title, body, self._clock())
        await self._repository.add(note)
        return note

    async def recent(self, limit: int = 50) -> list[Note]:
        return await self._repository.list_recent(limit)
