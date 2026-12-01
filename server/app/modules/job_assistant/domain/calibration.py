"""Calibration of the capture cut points (pure).

Given labelled rows (score 0 to 100, label 1 for a real job page and 0 otherwise), this module
reports precision, recall, false-positive rate per threshold, a reliability table, expected
calibration error, and a bootstrap interval for the false-positive rate at the chosen threshold.

The prompt threshold is the lowest score whose false-positive rate is within the budget.
The result is marked `calibrated` only when the sample meets the minimum sizes. Otherwise the
numbers are reported with `calibrated: false`, and the shipped cut points stay as they are.
"""

from __future__ import annotations

import random
from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Any

MIN_TOTAL = 1000
MIN_NEGATIVES = 300
DEFAULT_FPR_BUDGET = 0.01
RELIABILITY_BINS = 10
BOOTSTRAP_RESAMPLES = 400


@dataclass(frozen=True, slots=True)
class LabelledScore:
    score: int
    label: int


@dataclass(slots=True)
class ThresholdRow:
    threshold: int
    tp: int
    fp: int
    tn: int
    fn: int

    @property
    def precision(self) -> float:
        return self.tp / (self.tp + self.fp) if self.tp + self.fp else 0.0

    @property
    def recall(self) -> float:
        return self.tp / (self.tp + self.fn) if self.tp + self.fn else 0.0

    @property
    def fpr(self) -> float:
        return self.fp / (self.fp + self.tn) if self.fp + self.tn else 0.0


@dataclass(slots=True)
class CalibrationReport:
    calibrated: bool
    total: int
    positives: int
    negatives: int
    fpr_budget: float
    chosen_prompt_min: int | None
    at_chosen: dict[str, float] = field(default_factory=dict)
    fpr_interval_95: tuple[float, float] | None = None
    reliability: list[dict[str, float]] = field(default_factory=list)
    expected_calibration_error: float = 0.0
    thresholds: list[ThresholdRow] = field(default_factory=list)
    notes: list[str] = field(default_factory=list)

    def to_json(self) -> dict[str, Any]:
        return {
            "calibrated": self.calibrated,
            "total": self.total,
            "positives": self.positives,
            "negatives": self.negatives,
            "fprBudget": self.fpr_budget,
            "chosenPromptMin": self.chosen_prompt_min,
            "atChosen": self.at_chosen,
            "fprInterval95": list(self.fpr_interval_95) if self.fpr_interval_95 else None,
            "reliability": self.reliability,
            "expectedCalibrationError": round(self.expected_calibration_error, 4),
            "notes": self.notes,
        }


def _counts(rows: Sequence[LabelledScore], threshold: int) -> ThresholdRow:
    tp = fp = tn = fn = 0
    for row in rows:
        predicted = row.score >= threshold
        if predicted and row.label == 1:
            tp += 1
        elif predicted:
            fp += 1
        elif row.label == 1:
            fn += 1
        else:
            tn += 1
    return ThresholdRow(threshold=threshold, tp=tp, fp=fp, tn=tn, fn=fn)


def _reliability(rows: Sequence[LabelledScore]) -> tuple[list[dict[str, float]], float]:
    if not rows:
        return [], 0.0
    bins: list[list[LabelledScore]] = [[] for _ in range(RELIABILITY_BINS)]
    for row in rows:
        index = min(RELIABILITY_BINS - 1, max(0, row.score) // 10)
        bins[index].append(row)
    table: list[dict[str, float]] = []
    ece = 0.0
    total = len(rows)
    for index, members in enumerate(bins):
        if not members:
            continue
        confidence = sum(m.score for m in members) / len(members) / 100
        accuracy = sum(m.label for m in members) / len(members)
        ece += len(members) / total * abs(accuracy - confidence)
        table.append(
            {
                "binLow": index * 10,
                "count": float(len(members)),
                "meanScore": round(confidence * 100, 2),
                "positiveRate": round(accuracy, 4),
            }
        )
    return table, ece


def _bootstrap_fpr(rows: Sequence[LabelledScore], threshold: int, seed: int) -> tuple[float, float]:
    rng = random.Random(seed)  # noqa: S311 - bootstrap resampling, not security
    samples: list[float] = []
    n = len(rows)
    for _ in range(BOOTSTRAP_RESAMPLES):
        resample = [rows[rng.randrange(n)] for _ in range(n)]
        samples.append(_counts(resample, threshold).fpr)
    samples.sort()
    low = samples[int(0.025 * (len(samples) - 1))]
    high = samples[int(0.975 * (len(samples) - 1))]
    return round(low, 4), round(high, 4)


def calibrate(
    rows: Sequence[LabelledScore], *, fpr_budget: float = DEFAULT_FPR_BUDGET, seed: int = 1
) -> CalibrationReport:
    if not 0 < fpr_budget < 1:
        raise ValueError("fpr_budget must be between 0 and 1")
    total = len(rows)
    positives = sum(1 for r in rows if r.label == 1)
    negatives = total - positives
    thresholds = [_counts(rows, t) for t in range(101)] if rows else []

    notes: list[str] = []
    calibrated = total >= MIN_TOTAL and negatives >= MIN_NEGATIVES and positives > 0
    if total < MIN_TOTAL:
        notes.append(f"needs at least {MIN_TOTAL} labelled pages; have {total}")
    if negatives < MIN_NEGATIVES:
        notes.append(f"needs at least {MIN_NEGATIVES} hard negatives; have {negatives}")

    chosen: int | None = None
    for row in thresholds:
        if row.fpr <= fpr_budget and (row.tp + row.fp) > 0:
            chosen = row.threshold
            break
    if chosen is None:
        notes.append("no threshold meets the false-positive budget")

    reliability, ece = _reliability(rows)
    report = CalibrationReport(
        calibrated=calibrated and chosen is not None,
        total=total,
        positives=positives,
        negatives=negatives,
        fpr_budget=fpr_budget,
        chosen_prompt_min=chosen,
        reliability=reliability,
        expected_calibration_error=ece,
        thresholds=thresholds,
        notes=notes,
    )
    if chosen is not None:
        at = _counts(rows, chosen)
        report.at_chosen = {
            "precision": round(at.precision, 4),
            "recall": round(at.recall, 4),
            "fpr": round(at.fpr, 4),
        }
        report.fpr_interval_95 = _bootstrap_fpr(rows, chosen, seed)
    if not report.calibrated:
        notes.append("numbers are for review only; keep the shipped cut points until calibrated")
    return report
