"""Server-side page identity re-scoring (pure).

A line-for-line port of `src/core/jobDetection/pageIdentity.ts`. Both sides read the same
golden fixture (`src/core/jobDetection/rules/page_identity_golden.json`), and a parity test fails
if the two ever disagree. The backend uses this to re-score a sanitized snapshot, so the
client's own band is a hint and never the write gate.

Input keys are the camelCase names the extension sends, so one fixture serves both sides.
"""

from __future__ import annotations

import re
from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Any, Literal

from app.modules.job_assistant.domain.bands import DEFAULT_BANDS

IdentityKind = Literal["JOB_DETAIL", "JOB_LIST", "CAREERS_LANDING", "NONE"]

LIST_MIN_JOB_LINKS = 3
LIST_MAX_COUNTED_LINKS = 50
STRONG_FAMILY_POINTS = 5
IDENTITY_DISPLAY_THRESHOLD = DEFAULT_BANDS.prompt_min
IDENTITY_INFO_THRESHOLD = DEFAULT_BANDS.silent_min

FAMILY_WEIGHTS = {"A": 10, "B": 10, "C": 20, "D": 30, "E": 10, "F": 5, "G": 5, "H": 20, "I": 5}
LANDING_WEIGHTS = {"A": 10, "B": 20, "E": 25, "I": 15, "J": 20}

CAREER_WORDS = re.compile(
    r"\b(careers?|jobs?|openings?|vacancies|hiring|open roles|search jobs|job search)\b",
    re.IGNORECASE,
)


@dataclass(frozen=True, slots=True)
class IdentityResult:
    kind: IdentityKind
    score: int
    families: dict[str, int] = field(default_factory=dict)
    strong_families: list[str] = field(default_factory=list)
    display_allowed: bool = False
    detail_gate: bool = False
    reasons: list[str] = field(default_factory=list)


def _clamp(value: float) -> int:
    return max(0, min(100, round(value)))


def _flag(data: Mapping[str, Any], key: str) -> bool:
    return bool(data.get(key))


def _count(data: Mapping[str, Any], key: str) -> int:
    value = data.get(key)
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return 0
    return max(0, int(value))


def identify_page(data: Mapping[str, Any]) -> IdentityResult:
    if _flag(data, "restricted"):
        return IdentityResult(kind="NONE", score=0, reasons=["restricted_page"])
    if _flag(data, "hasCaptcha"):
        return IdentityResult(kind="NONE", score=0, reasons=["captcha_page"])

    links = min(_count(data, "distinctJobLinks"), LIST_MAX_COUNTED_LINKS)
    reasons: list[str] = []
    headings = [str(h) for h in (data.get("headings") or [])]
    title = str(data.get("title") or "")
    has_career_heading = CAREER_WORDS.search(" ".join([title, *headings])) is not None
    career_host = _flag(data, "hostLooksCareers") or _flag(data, "knownCareerSite")
    careers_surface = career_host or _flag(data, "pathLooksCareers")
    single_posting = _count(data, "validJobPostingCount") == 1 and _flag(
        data, "jobPostingMatchesVisibleTitle"
    )
    ats = _flag(data, "atsHost") or _flag(data, "embeddedAtsFrame")
    path_careers = _flag(data, "pathLooksCareers")
    search = _flag(data, "searchFormWithJobAndLocation")
    result_count = _flag(data, "resultCountText")
    filters = _count(data, "filterControlCount")
    nav_links = _count(data, "careerNavLinkCount")

    schema_detail = (
        single_posting
        and links < LIST_MIN_JOB_LINKS
        and (_flag(data, "applyControl") or ats or path_careers)
        and (career_host or path_careers or ats)
    )

    landing = {
        "A": LANDING_WEIGHTS["A"] if path_careers else 0,
        "B": LANDING_WEIGHTS["B"] if careers_surface else 0,
        "E": LANDING_WEIGHTS["E"] if search else 0,
        "I": LANDING_WEIGHTS["I"] if has_career_heading else 0,
        "J": LANDING_WEIGHTS["J"] if nav_links >= 3 else 0,
    }
    landing_score = _clamp(sum(landing.values()))
    landing_strong = [k for k, v in landing.items() if v >= STRONG_FAMILY_POINTS]
    landing_content = landing["E"] > 0 or landing["J"] > 0
    landing_display = (
        landing["B"] > 0
        and landing_content
        and landing_score >= IDENTITY_INFO_THRESHOLD
        and len(landing_strong) >= 2
    )

    families = dict.fromkeys(FAMILY_WEIGHTS, 0)
    if path_careers:
        families["A"] = FAMILY_WEIGHTS["A"]
    if career_host:
        families["B"] = FAMILY_WEIGHTS["B"]
    if ats:
        families["C"] = FAMILY_WEIGHTS["C"]
    if links >= LIST_MIN_JOB_LINKS:
        families["D"] = FAMILY_WEIGHTS["D"]
    elif links == 2:
        families["D"] = FAMILY_WEIGHTS["D"] // 2
    if search:
        families["E"] = FAMILY_WEIGHTS["E"]
    list_evidence = families["D"] > 0 or search
    if list_evidence and result_count:
        families["F"] = FAMILY_WEIGHTS["F"]
    if list_evidence and filters >= 2:
        families["G"] = FAMILY_WEIGHTS["G"]
    if single_posting and links < LIST_MIN_JOB_LINKS:
        families["H"] = FAMILY_WEIGHTS["H"]
    if has_career_heading:
        families["I"] = FAMILY_WEIGHTS["I"]

    score = sum(families.values())
    if _count(data, "validJobPostingCount") > 0 and links >= LIST_MIN_JOB_LINKS:
        score -= 20
        reasons.append("jobposting_on_list_page")
    strong = [k for k, v in families.items() if v >= STRONG_FAMILY_POINTS]

    list_gate = links >= LIST_MIN_JOB_LINKS or (search and (result_count or filters >= 2))
    list_content = families["C"] >= STRONG_FAMILY_POINTS or families["D"] >= 15
    list_display = (
        list_gate
        and list_content
        and _clamp(score) >= IDENTITY_INFO_THRESHOLD
        and len(strong) >= 2
    )

    ats_detail = ats and links < LIST_MIN_JOB_LINKS and not list_gate and (
        _flag(data, "applyControl") or path_careers
    )
    detail_gate = schema_detail or ats_detail

    if (
        _flag(data, "proseHeavy")
        and families["D"] == 0
        and families["H"] == 0
        and families["E"] == 0
    ):
        score = min(score, 40)
        reasons.append("prose_page_capped")
    score = _clamp(score)

    if detail_gate:
        kind: IdentityKind = "JOB_DETAIL"
    elif list_gate:
        kind = "JOB_LIST"
    elif landing["B"] > 0 or landing["A"] > 0 or landing["E"] > 0:
        kind = "CAREERS_LANDING"
    else:
        kind = "NONE"

    if kind == "CAREERS_LANDING":
        return IdentityResult(
            kind=kind,
            score=landing_score,
            families=landing,
            strong_families=landing_strong,
            display_allowed=landing_display,
            detail_gate=False,
            reasons=reasons,
        )

    return IdentityResult(
        kind=kind,
        score=score,
        families=families,
        strong_families=strong,
        display_allowed=list_display if kind == "JOB_LIST" else False,
        detail_gate=detail_gate,
        reasons=reasons if kind != "NONE" else [*reasons, "no_recruitment_identity"],
    )
