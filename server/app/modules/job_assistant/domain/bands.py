"""Shared capture bands, mirrored from src/core/jobDetection/rules/bands.json.

The extension reads the JSON file; this module carries the same values so the backend
has no runtime dependency on the frontend tree. `tests/modules/job_assistant/test_bands_parity.py`
fails if the two copies drift apart.

Bands (integer 0 to 100):
  below silent_min       LOCAL     nothing sent
  silent_min..prompt_min-1 SILENT  no popup, nothing sent by default
  prompt_min..prompt_max PROMPT    identity prompt; capture starts only after the candidate accepts
  eligible_min and above ELIGIBLE  eligible for capture, subject to the backend gate
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

CaptureBand = Literal["LOCAL", "SILENT", "PROMPT", "ELIGIBLE"]


@dataclass(frozen=True, slots=True)
class CaptureBands:
    version: str
    silent_min: int
    prompt_min: int
    prompt_max: int
    eligible_min: int


DEFAULT_BANDS = CaptureBands(
    version="2026.12.1",
    silent_min=60,
    prompt_min=70,
    prompt_max=80,
    eligible_min=81,
)


def capture_band(score: float, bands: CaptureBands = DEFAULT_BANDS) -> CaptureBand:
    """Maps a 0 to 100 score to its band. Non-finite input is LOCAL, never a capture."""
    if score != score or score in (float("inf"), float("-inf")):  # NaN or infinity
        return "LOCAL"
    value = round(score)
    if value >= bands.eligible_min:
        return "ELIGIBLE"
    if value >= bands.prompt_min:
        return "PROMPT"
    if value >= bands.silent_min:
        return "SILENT"
    return "LOCAL"
