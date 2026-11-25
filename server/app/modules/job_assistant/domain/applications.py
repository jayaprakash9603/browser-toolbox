from __future__ import annotations

APPLICATION_STATUSES = (
    "saved",
    "applied",
    "screening",
    "assessment",
    "interviewing",
    "offer",
    "accepted",
    "rejected",
    "withdrawn",
    "ghosted",
)

TERMINAL_STATUSES = frozenset({"accepted", "rejected", "withdrawn", "ghosted"})

_ALLOWED: dict[str, frozenset[str]] = {
    "saved": frozenset({"applied", "withdrawn"}),
    "applied": frozenset(
        {"screening", "assessment", "interviewing", "rejected", "withdrawn", "ghosted"}
    ),
    "screening": frozenset(
        {"assessment", "interviewing", "rejected", "withdrawn", "ghosted", "applied"}
    ),
    "assessment": frozenset(
        {"interviewing", "rejected", "withdrawn", "ghosted", "screening", "applied"}
    ),
    "interviewing": frozenset({"offer", "rejected", "withdrawn", "ghosted", "assessment"}),
    "offer": frozenset({"accepted", "rejected", "withdrawn", "interviewing"}),
    "accepted": frozenset({"withdrawn"}),
    "rejected": frozenset({"saved", "applied"}),
    "withdrawn": frozenset({"saved"}),
    "ghosted": frozenset({"saved", "applied"}),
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
