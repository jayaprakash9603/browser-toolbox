from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime

TITLE_MAX = 200
BODY_MAX = 10_000


class NoteRejected(ValueError):
    """A note breaks a domain rule."""


@dataclass(frozen=True, slots=True)
class Note:
    id: str
    owner_id: str
    title: str
    body: str
    created_at: datetime


def new_note(note_id: str, owner_id: str, title: str, body: str, now: datetime) -> Note:
    clean_title = title.strip()
    if not clean_title:
        raise NoteRejected("title is required")
    if len(clean_title) > TITLE_MAX:
        raise NoteRejected(f"title must be at most {TITLE_MAX} characters")
    if len(body) > BODY_MAX:
        raise NoteRejected(f"body must be at most {BODY_MAX} characters")
    return Note(id=note_id, owner_id=owner_id, title=clean_title, body=body, created_at=now)
