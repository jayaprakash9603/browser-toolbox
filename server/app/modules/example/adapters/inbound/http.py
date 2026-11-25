from __future__ import annotations

from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Query, status
from pydantic import BaseModel, Field

from app.core.container import inject
from app.core.http.access import CurrentPrincipal
from app.core.http.problems import conflict, unprocessable
from app.modules.example.api import EXAMPLE_NOTES
from app.modules.example.application.use_cases import NoteLimitReached, NoteService
from app.modules.example.domain.notes import BODY_MAX, TITLE_MAX, Note, NoteRejected


class NoteIn(BaseModel):
    title: str = Field(min_length=1, max_length=TITLE_MAX)
    body: str = Field(default="", max_length=BODY_MAX)


class NoteOut(BaseModel):
    id: str
    title: str
    body: str
    created_at: datetime

    @classmethod
    def of(cls, note: Note) -> NoteOut:
        return cls(id=note.id, title=note.title, body=note.body, created_at=note.created_at)


Notes = Annotated[NoteService, Depends(inject(EXAMPLE_NOTES))]


def build_router() -> APIRouter:
    router = APIRouter(tags=["example"])

    @router.get("/notes", operation_id="exampleListNotes")
    async def list_notes(
        principal: CurrentPrincipal,
        service: Notes,
        limit: Annotated[int, Query(ge=1, le=100)] = 50,
    ) -> list[NoteOut]:
        return [NoteOut.of(note) for note in await service.recent(principal.user_id, limit)]

    @router.post("/notes", status_code=status.HTTP_201_CREATED, operation_id="exampleCreateNote")
    async def create_note(payload: NoteIn, principal: CurrentPrincipal, service: Notes) -> NoteOut:
        try:
            note = await service.create(principal.user_id, payload.title, payload.body)
        except NoteRejected as error:
            raise unprocessable("example.note_rejected", str(error)) from error
        except NoteLimitReached as error:
            raise conflict("example.note_limit", str(error)) from error
        return NoteOut.of(note)

    return router
