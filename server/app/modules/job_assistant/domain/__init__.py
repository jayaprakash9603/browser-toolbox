from app.modules.job_assistant.domain.applications import (
    APPLICATION_STATUSES,
    TERMINAL_STATUSES,
    InvalidTransition,
    can_transition,
)

__all__ = [
    "APPLICATION_STATUSES",
    "TERMINAL_STATUSES",
    "InvalidTransition",
    "can_transition",
]
