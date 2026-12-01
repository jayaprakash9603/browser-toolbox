"""Phase 8 — application confirmation verification rules (Module 10.1–10.3, 11).

Pure functions. A scheduler (the existing worker) calls these to decide when to
check the inbox, which time window to search, and whether a matched email may
change an application's status. No I/O happens here.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta

# First check 2–5 minutes after the browser detected the submission. 3 minutes is the chosen default.
FIRST_CHECK_DELAY = timedelta(minutes=3)
# Retries after the first check, with growing gaps. The last retry is at about 2h40m after submission.
RETRY_DELAYS: tuple[timedelta, ...] = (timedelta(minutes=10), timedelta(minutes=30), timedelta(hours=2))
MAX_ATTEMPTS = 1 + len(RETRY_DELAYS)

# Search window around the browser submission time. Emails can arrive late, so the window is wide after the submit.
WINDOW_BEFORE = timedelta(hours=1)
WINDOW_AFTER = timedelta(days=14)


@dataclass(frozen=True, slots=True)
class VerificationSchedule:
    attempt: int  # 1-based number of the attempt that will run next
    run_at: datetime | None  # None when every attempt has been used


def next_verification(submitted_at: datetime, completed_attempts: int) -> VerificationSchedule:
    """Returns when the next check should run, given how many checks have already run."""
    if completed_attempts < 0:
        raise ValueError("completed_attempts must be >= 0")
    if completed_attempts >= MAX_ATTEMPTS:
        return VerificationSchedule(attempt=MAX_ATTEMPTS, run_at=None)
    run_at = submitted_at + FIRST_CHECK_DELAY
    for gap in RETRY_DELAYS[:completed_attempts]:
        run_at = run_at + gap
    return VerificationSchedule(attempt=completed_attempts + 1, run_at=run_at)


def search_window(submitted_at: datetime) -> tuple[datetime, datetime]:
    """Time range searched for confirmation emails. Only sender and subject keywords are used for the query."""
    return submitted_at - WINDOW_BEFORE, submitted_at + WINDOW_AFTER
