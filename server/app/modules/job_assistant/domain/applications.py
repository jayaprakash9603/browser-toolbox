from __future__ import annotations

APPLICATION_STATUSES = (
    "saved",
    "applied",
    "confirmed",
    "screening",
    "assessment",
    "interview_scheduled",
    "interviewing",
    "offer",
    "accepted",
    "rejected",
    "withdrawn",
    "ghosted",
)

KANBAN_9_STATUSES = (
    "saved",
    "applied",
    "confirmed",
    "assessment",
    "interview_scheduled",
    "interviewing",
    "offer",
    "rejected",
    "withdrawn",
)

TERMINAL_STATUSES = frozenset({"accepted", "rejected", "withdrawn", "ghosted"})

STATUS_RANK: dict[str, int] = {
    "saved": 0,
    "applied": 1,
    "confirmed": 2,
    "screening": 2,
    "assessment": 3,
    "interview_scheduled": 4,
    "interviewing": 5,
    "offer": 6,
    "accepted": 7,
    "rejected": 8,
    "withdrawn": 8,
    "ghosted": 8,
}

_ALL_EXCEPT_SELF = {
    status: frozenset(s for s in APPLICATION_STATUSES if s != status)
    for status in APPLICATION_STATUSES
}

_ALLOWED: dict[str, frozenset[str]] = {
    "saved": _ALL_EXCEPT_SELF["saved"],
    "applied": _ALL_EXCEPT_SELF["applied"],
    "confirmed": _ALL_EXCEPT_SELF["confirmed"],
    "screening": _ALL_EXCEPT_SELF["screening"],
    "assessment": _ALL_EXCEPT_SELF["assessment"],
    "interview_scheduled": _ALL_EXCEPT_SELF["interview_scheduled"],
    "interviewing": _ALL_EXCEPT_SELF["interviewing"],
    "offer": _ALL_EXCEPT_SELF["offer"],
    "accepted": frozenset({"withdrawn", "offer", "interviewing", "saved"}),
    "rejected": frozenset({"saved", "applied", "confirmed", "interview_scheduled", "interviewing"}),
    "withdrawn": frozenset({"saved", "applied"}),
    "ghosted": frozenset({"saved", "applied", "confirmed", "interview_scheduled", "rejected"}),
}


class InvalidTransition(ValueError):
    def __init__(self, current: str, target: str) -> None:
        super().__init__(f"cannot move from {current!r} to {target!r}")
        self.current = current
        self.target = target


def can_transition(current: str, target: str) -> bool:
    if current == target:
        return True
    if current not in APPLICATION_STATUSES or target not in APPLICATION_STATUSES:
        return False
    return target in _ALLOWED.get(current, frozenset())


def decide_automated_status_update(
    current: str,
    proposed: str,
    *,
    manual_status_override: bool,
) -> str:
    """Returns 'apply', 'skip', or 'conflict' when email/browser automation proposes a status."""
    if proposed not in APPLICATION_STATUSES or current == proposed:
        return "skip"
    if manual_status_override:
        return "conflict"
    # Never regress from offer/interview back to 'confirmed' or 'applied' via automated sync
    current_rank = STATUS_RANK.get(current, 0)
    proposed_rank = STATUS_RANK.get(proposed, 0)
    if current in TERMINAL_STATUSES and proposed not in TERMINAL_STATUSES:
        return "conflict"
    if proposed_rank < current_rank and proposed not in TERMINAL_STATUSES:
        return "skip"
    return "apply" if can_transition(current, proposed) else "conflict"
