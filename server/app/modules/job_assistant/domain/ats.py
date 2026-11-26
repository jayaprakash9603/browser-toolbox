"""Pure documented estimated ATS compatibility analyzer (zero framework deps)."""

from __future__ import annotations

import re
from typing import Any

from app.modules.job_assistant.domain.resume_schema import (
    dedupe_skills,
    extract_skills_from_text,
    normalize_skill_name,
)

ATS_CONFIG_VERSION = "ats-v1"
ATS_DISCLAIMER = (
    "Estimated ATS compatibility based on observable keyword coverage, qualification alignment, "
    "and document readability. This is not an official score from LinkedIn, Naukri, Workday, "
    "or any third-party recruitment platform."
)

ATS_WEIGHTS: dict[str, float] = {
    "required_keyword_coverage": 0.35,
    "resume_readability": 0.20,
    "job_match_score": 0.20,
    "preferred_keyword_coverage": 0.10,
    "experience_match": 0.10,
    "education_match": 0.05,
}


def _keyword_present(keyword: str, resume_lower: str, resume_skills_lower: set[str]) -> bool:
    norm = normalize_skill_name(keyword).lower()
    if norm in resume_skills_lower:
        return True
    return bool(re.search(rf"(?<![a-z0-9]){re.escape(norm)}(?![a-z0-9])", resume_lower))


def compute_estimated_ats(
    *,
    resume_profile: dict[str, Any],
    resume_raw_text: str,
    readability_report: dict[str, Any],
    job: dict[str, Any],
    match_result: dict[str, Any],
) -> dict[str, Any]:
    """Compute documented estimated ATS compatibility with transparent sub-metrics."""
    job_title = str(job.get("job_title") or job.get("title") or "").strip()
    job_desc = str(
        job.get("job_description")
        or job.get("description_clean")
        or job.get("description_raw")
        or ""
    ).strip()

    det_tech, _ = extract_skills_from_text(f"{job_title}\n{job_desc}")
    required_keywords = dedupe_skills(
        [str(s) for s in (job.get("required_skills") or [])]
        + [str(s) for s in (job.get("job_keywords") or [])]
        + det_tech,
        limit=30,
    )
    preferred_keywords = dedupe_skills(
        [
            str(s)
            for s in (job.get("preferred_skills") or [])
            if normalize_skill_name(str(s)).lower() not in {k.lower() for k in required_keywords}
        ],
        limit=20,
    )

    resume_lower = resume_raw_text.lower()
    resume_skills = dedupe_skills(
        [str(s) for s in (resume_profile.get("skills") or [])]
        + [str(s) for s in (resume_profile.get("technical_skills") or [])]
        + [str(s) for s in (resume_profile.get("extracted_keywords") or [])]
    )
    resume_skills_lower = {s.lower() for s in resume_skills}

    matched_req = [
        k for k in required_keywords if _keyword_present(k, resume_lower, resume_skills_lower)
    ]
    missing_req = [k for k in required_keywords if k not in matched_req]
    required_coverage = (
        round((len(matched_req) / len(required_keywords)) * 100)
        if required_keywords
        else int(match_result.get("job_match_score") or 50)
    )

    matched_pref = [
        k for k in preferred_keywords if _keyword_present(k, resume_lower, resume_skills_lower)
    ]
    preferred_coverage = (
        round((len(matched_pref) / len(preferred_keywords)) * 100) if preferred_keywords else None
    )

    dim_scores = dict(match_result.get("dimension_scores") or {})
    experience_match = dim_scores.get("experience")
    education_match = dim_scores.get("education")
    job_match_score = int(match_result.get("job_match_score") or 0)
    resume_readability = int(readability_report.get("readability_score") or 75)

    active_components: dict[str, tuple[float, int]] = {
        "required_keyword_coverage": (ATS_WEIGHTS["required_keyword_coverage"], required_coverage),
        "resume_readability": (ATS_WEIGHTS["resume_readability"], resume_readability),
        "job_match_score": (ATS_WEIGHTS["job_match_score"], job_match_score),
    }
    if preferred_coverage is not None:
        active_components["preferred_keyword_coverage"] = (
            ATS_WEIGHTS["preferred_keyword_coverage"],
            preferred_coverage,
        )
    if isinstance(experience_match, int):
        active_components["experience_match"] = (
            ATS_WEIGHTS["experience_match"],
            experience_match,
        )
    if isinstance(education_match, int):
        active_components["education_match"] = (
            ATS_WEIGHTS["education_match"],
            education_match,
        )

    total_w = sum(w for w, _ in active_components.values())
    estimated_ats = (
        round(sum((w / total_w) * val for w, val in active_components.values()))
        if total_w > 0
        else 50
    )
    estimated_ats = max(0, min(100, estimated_ats))

    formatting_risks = list(readability_report.get("formatting_risks") or [])
    section_completeness = dict(readability_report.get("section_completeness") or {})

    strengths: list[str] = []
    weaknesses: list[str] = []
    recommendations: list[str] = []

    if required_coverage >= 75:
        strengths.append(f"Strong required keyword coverage ({required_coverage}%).")
    elif required_keywords:
        weaknesses.append(
            f"Required keyword coverage is {required_coverage}% ({len(missing_req)} missing)."
        )
        recommendations.append(
            "Where genuinely applicable to your background, weave exact terms into "
            f"experience bullets: {', '.join(missing_req[:6])}."
        )

    if resume_readability >= 85:
        strengths.append(
            f"Clean, ATS-parseable resume layout ({resume_readability}/100 readability)."
        )
    else:
        weaknesses.append(f"Resume structure/readability scored {resume_readability}/100.")
        for risk in formatting_risks[:3]:
            recommendations.append(str(risk.get("message") or ""))

    if isinstance(experience_match, int) and experience_match >= 85:
        strengths.append("Experience level aligns cleanly with stated role requirements.")
    if isinstance(education_match, int) and education_match >= 90:
        strengths.append("Education qualification aligns with listed requirements.")

    if not recommendations:
        recommendations.append(
            "Keep standard section headings (Summary, Experience, Skills, Education) "
            "and plain single-column formatting."
        )

    return {
        "job_match_score": job_match_score,
        "required_keyword_coverage": required_coverage,
        "preferred_keyword_coverage": preferred_coverage if preferred_coverage is not None else 0,
        "experience_match": experience_match if isinstance(experience_match, int) else None,
        "education_match": education_match if isinstance(education_match, int) else None,
        "resume_readability": resume_readability,
        "estimated_ats_compatibility": estimated_ats,
        "missing_keywords": missing_req[:25],
        "matched_keywords": matched_req[:25],
        "formatting_risks": formatting_risks,
        "section_completeness": section_completeness,
        "strengths": strengths,
        "weaknesses": weaknesses,
        "recommendations": [r for r in recommendations if r],
        "formula_breakdown": {
            "version": ATS_CONFIG_VERSION,
            "disclaimer": ATS_DISCLAIMER,
            "weights_applied": {
                k: round(w / total_w, 4) for k, (w, _) in active_components.items()
            },
            "component_scores": {k: val for k, (_, val) in active_components.items()},
        },
        "config_version": ATS_CONFIG_VERSION,
        "disclaimer": ATS_DISCLAIMER,
        "is_estimate": True,
    }
