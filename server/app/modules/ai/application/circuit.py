from __future__ import annotations

from dataclasses import dataclass
from time import monotonic


@dataclass
class CircuitBreaker:
    failure_threshold: int
    recovery_s: float
    failures: int = 0
    opened_at: float | None = None

    def record_success(self) -> None:
        self.failures = 0
        self.opened_at = None

    def record_failure(self) -> None:
        self.failures += 1
        if self.failures >= self.failure_threshold:
            self.opened_at = monotonic()

    def allow(self) -> bool:
        if self.opened_at is None:
            return True
        if monotonic() - self.opened_at >= self.recovery_s:
            self.opened_at = None
            self.failures = self.failure_threshold - 1
            return True
        return False

    @property
    def is_open(self) -> bool:
        if self.opened_at is None:
            return False
        return monotonic() - self.opened_at < self.recovery_s
