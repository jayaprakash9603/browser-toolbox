"""Staged-capture progress (pure). Stage events move this record and never an application's status.

Rules:
- The highest stage index only increases. A late or out-of-order event cannot move it back.
- The last sequence number only increases. A stored event with an older `seq` does not regress it.
- Status changes stay with the gate in intelligence.py; this module never sees a status.
"""

from __future__ import annotations

from dataclasses import dataclass

# New event types for staged capture. Existing types keep their current meaning.
STAGE_EVENT_TYPES = frozenset(
    {"STAGE_STARTED", "STAGE_COMPLETED", "FIELD_INVENTORY", "DOM_SNAPSHOT"}
)
MAX_STAGE_INDEX = 99


@dataclass(frozen=True, slots=True)
class StageProgress:
    highest_stage: int = 0
    last_seq: int = -1


def clamp_stage(raw: object) -> int:
    if isinstance(raw, bool) or not isinstance(raw, int | str):
        return 0
    try:
        value = int(raw)
    except ValueError:
        return 0
    return max(0, min(MAX_STAGE_INDEX, value))


def advance(current: StageProgress, stage_index: object, seq: object) -> StageProgress:
    """Returns the new progress after one stage event. Never moves either field backwards."""
    stage = clamp_stage(stage_index)
    highest = max(current.highest_stage, stage)
    last = current.last_seq
    if isinstance(seq, int) and not isinstance(seq, bool) and seq > last:
        last = seq
    return StageProgress(highest_stage=highest, last_seq=last)
