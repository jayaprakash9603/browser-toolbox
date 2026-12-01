"""Calibrate the capture cut points from a labelled CSV.

Usage (from the server folder):
    .venv\\Scripts\\python.exe scripts\\calibrate_bands.py labelled.csv --fpr-budget 0.01

The CSV needs a header with `score` (0 to 100 integer) and `label` (1 for a real job page,
0 otherwise). Output is JSON. The report says `calibrated: false` until the sample meets
the minimum sizes, and the shipped cut points must not change on an uncalibrated report.
"""

from __future__ import annotations

import argparse
import csv
import json
import sys
from pathlib import Path

from app.modules.job_assistant.domain.calibration import (
    DEFAULT_FPR_BUDGET,
    LabelledScore,
    calibrate,
)


def read_rows(path: Path) -> list[LabelledScore]:
    rows: list[LabelledScore] = []
    with path.open(newline="", encoding="utf-8") as handle:
        reader = csv.DictReader(handle)
        if reader.fieldnames is None or not {"score", "label"} <= set(reader.fieldnames):
            raise SystemExit("CSV must have 'score' and 'label' columns")
        for line_no, row in enumerate(reader, start=2):
            try:
                score = int(row["score"])
                label = int(row["label"])
            except (TypeError, ValueError) as exc:
                raise SystemExit(f"line {line_no}: score and label must be integers") from exc
            if not 0 <= score <= 100 or label not in (0, 1):
                raise SystemExit(f"line {line_no}: score must be 0 to 100 and label 0 or 1")
            rows.append(LabelledScore(score=score, label=label))
    return rows


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("csv_path", type=Path)
    parser.add_argument("--fpr-budget", type=float, default=DEFAULT_FPR_BUDGET)
    args = parser.parse_args(argv)
    report = calibrate(read_rows(args.csv_path), fpr_budget=args.fpr_budget)
    json.dump(report.to_json(), sys.stdout, indent=2)
    sys.stdout.write("\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
