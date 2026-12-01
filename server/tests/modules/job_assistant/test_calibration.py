"""Phase 4: calibration harness. A report is trusted only with enough data, and never overclaims."""

from __future__ import annotations

import random
from pathlib import Path

import pytest
from scripts.calibrate_bands import main

from app.modules.job_assistant.domain.calibration import LabelledScore, calibrate


def _synthetic(seed: int, positives: int, negatives: int) -> list[LabelledScore]:
    rng = random.Random(seed)  # noqa: S311 - test data, not security
    rows = [LabelledScore(score=rng.randint(75, 95), label=1) for _ in range(positives)]
    rows += [LabelledScore(score=rng.randint(20, 65), label=0) for _ in range(negatives)]
    return rows


def test_small_sample_is_reported_as_not_calibrated() -> None:
    report = calibrate(_synthetic(1, positives=30, negatives=20))
    assert report.calibrated is False
    assert any("needs at least 1000" in note for note in report.notes)


def test_large_separable_sample_is_calibrated_and_the_threshold_clears_the_negatives() -> None:
    report = calibrate(_synthetic(2, positives=800, negatives=400))
    assert report.calibrated is True
    assert report.chosen_prompt_min is not None
    # Every synthetic negative is 65 or below, so the chosen cut point sits just above them.
    assert 60 <= report.chosen_prompt_min <= 70
    assert report.at_chosen["fpr"] <= 0.01
    assert report.fpr_interval_95 is not None


def test_no_threshold_within_budget_is_flagged() -> None:
    rows = [LabelledScore(score=80, label=0)] * 400 + [LabelledScore(score=80, label=1)] * 10
    report = calibrate(rows, fpr_budget=0.01)
    assert report.calibrated is False
    assert report.chosen_prompt_min is None


def test_reliability_table_and_ece_are_reported() -> None:
    report = calibrate(_synthetic(3, positives=200, negatives=100))
    assert report.reliability
    assert 0.0 <= report.expected_calibration_error <= 1.0


def test_cli_reads_a_csv_and_prints_json(tmp_path: Path) -> None:
    csv_path = tmp_path / "labels.csv"
    csv_path.write_text("score,label\n82,1\n40,0\n", encoding="utf-8")
    assert main([str(csv_path)]) == 0


def test_cli_rejects_a_bad_score(tmp_path: Path) -> None:
    csv_path = tmp_path / "bad.csv"
    csv_path.write_text("score,label\n150,1\n", encoding="utf-8")
    with pytest.raises(SystemExit, match="score must be 0 to 100"):
        main([str(csv_path)])
