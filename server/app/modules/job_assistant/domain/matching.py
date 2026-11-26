"""Pure deterministic hybrid job-to-resume matching domain logic (zero framework deps)."""

from __future__ import annotations

import hashlib
import json
import math
import re
from difflib import SequenceMatcher
from typing import Any

from app.modules.job_assistant.domain.resume_schema import (
    dedupe_skills,
    extract_skills_from_text,
    normalize_skill_name,
)

MATCH_CONFIG_VERSION = "match-v1"

DEFAULT_MATCH_WEIGHTS: dict[str, float] = {
    "required_skills": 0.30,
    "experience": 0.25,
    "responsibilities": 0.15,
    "job_title": 0.10,
    "preferred_skills": 0.10,
    "education": 0.05,
    "location_work_mode": 0.05,
}

_EXP_RANGE_RE = re.compile(
    r"\b(\d{1,2}(?:\.\d)?)\s*(?:-|\u2013|\u2014|to)\s*"
    r"(\d{1,2}(?:\.\d)?)\s*\+?\s*(?:years?|yrs?)\b",
    re.IGNORECASE,
)
_EXP_MIN_RE = re.compile(
    r"\b(?:at\s+least\s+|minimum\s+(?:of\s+)?)?(\d{1,2}(?:\.\d)?)\s*\+?\s*(?:years?|yrs?)\b",
    re.IGNORECASE,
)
_DEGREE_LEVELS: tuple[tuple[str, int, re.Pattern[str]], ...] = (
    ("phd", 4, re.compile(r"\b(?:ph\.?d\.?|doctorate|doctoral)\b", re.IGNORECASE)),
    (
        "masters",
        3,
        re.compile(r"\b(?:m\.?tech|m\.?s\.?|m\.?sc\.?|master(?:'s)?|mba|mca)\b", re.IGNORECASE),
    ),
    (
        "bachelors",
        2,
        re.compile(
            r"\b(?:b\.?tech|b\.?e\.?|b\.?s\.?|b\.?sc\.?|bachelor(?:'s)?|bca|undergraduate)\b",
            re.IGNORECASE,
        ),
    ),
    ("diploma", 1, re.compile(r"\b(?:diploma|associate(?:'s)?\s+degree)\b", re.IGNORECASE)),
)
_STOPWORDS = frozenset(
    {
        "a",
        "an",
        "and",
        "are",
        "as",
        "at",
        "be",
        "by",
        "for",
        "from",
        "has",
        "have",
        "in",
        "into",
        "is",
        "it",
        "of",
        "on",
        "or",
        "our",
        "that",
        "the",
        "their",
        "this",
        "to",
        "we",
        "will",
        "with",
        "you",
        "your",
        "work",
        "working",
        "team",
        "role",
        "experience",
        "years",
        "strong",
        "good",
        "ability",
        "using",
        "build",
        "building",
    }
)


def classify_match_band(score: int) -> str:
    if score >= 90:
        return "Excellent Match"
    if score >= 80:
        return "Strong Match"
    if score >= 70:
        return "Good Match"
    if score >= 60:
        return "Moderate Match"
    if score >= 40:
        return "Low Match"
    return "Poor Match"


def normalize_match_weights(raw: dict[str, Any] | None) -> dict[str, float]:
    weights = dict(DEFAULT_MATCH_WEIGHTS)
    if isinstance(raw, dict):
        for key in list(weights):
            val = raw.get(key)
            if isinstance(val, (int, float)) and float(val) >= 0:
                weights[key] = float(val)
    total = sum(weights.values())
    if total <= 0:
        return dict(DEFAULT_MATCH_WEIGHTS)
    return {k: round(v / total, 4) for k, v in weights.items()}


def compute_job_content_hash(job: dict[str, Any]) -> str:
    payload = {
        "title": str(job.get("job_title") or job.get("title") or "").strip().lower(),
        "company": str(job.get("company_name") or "").strip().lower(),
        "location": str(job.get("location") or "").strip().lower(),
        "work_mode": str(job.get("work_mode") or "").strip().lower(),
        "experience": str(job.get("experience_required") or "").strip().lower(),
        "description": str(
            job.get("job_description")
            or job.get("description_clean")
            or job.get("description_raw")
            or ""
        ).strip()[:12000],
        "required_skills": sorted(
            normalize_skill_name(str(s)).lower()
            for s in (job.get("required_skills") or [])
            if str(s).strip()
        ),
        "preferred_skills": sorted(
            normalize_skill_name(str(s)).lower()
            for s in (job.get("preferred_skills") or [])
            if str(s).strip()
        ),
    }
    raw = json.dumps(payload, sort_keys=True, ensure_ascii=False)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def parse_experience_range(text: str | None) -> tuple[float | None, float | None]:
    if not text:
        return None, None
    m = _EXP_RANGE_RE.search(text)
    if m:
        low, high = float(m.group(1)), float(m.group(2))
        if low > high:
            low, high = high, low
        return low, high
    m2 = _EXP_MIN_RE.search(text)
    if m2:
        low = float(m2.group(1))
        return low, None
    return None, None


def _highest_degree_level(text: str) -> tuple[str | None, int]:
    for label, rank, regex in _DEGREE_LEVELS:
        if regex.search(text):
            return label, rank
    return None, 0


def _tokenize(text: str) -> set[str]:
    return {
        tok
        for tok in re.findall(r"[a-z0-9+#.]{2,}", text.lower())
        if tok not in _STOPWORDS and not tok.isdigit()
    }


def _find_evidence_snippet(skill: str, raw_text: str, profile: dict[str, Any]) -> str | None:
    low = skill.lower()
    for line in raw_text.splitlines():
        s = line.strip()
        if s and low in s.lower():
            return s[:200]
    for item in profile.get("skills") or []:
        if normalize_skill_name(str(item)).lower() == low:
            return f"Listed in resume skills: {item}"
    return None


def _skill_match_status(
    skill: str,
    resume_skills_lower: set[str],
    resume_raw_lower: str,
) -> str:
    norm = normalize_skill_name(skill).lower()
    if norm in resume_skills_lower:
        return "matched"
    if re.search(rf"(?<![a-z0-9]){re.escape(norm)}(?![a-z0-9])", resume_raw_lower):
        return "matched"
    # Partial match on multi-word or closely related technical skill
    tokens = [t for t in re.findall(r"[a-z0-9+#]{2,}", norm) if t not in _STOPWORDS]
    if len(tokens) >= 2:
        hits = sum(1 for t in tokens if t in resume_raw_lower)
        if hits >= 1:
            return "partial"
    for r_skill in resume_skills_lower:
        if (
            len(norm) >= 4
            and len(r_skill) >= 4
            and SequenceMatcher(None, norm, r_skill).ratio() >= 0.84
        ):
            return "partial"
    return "missing"


def cosine_similarity(a: list[float], b: list[float]) -> float | None:
    if not a or not b or len(a) != len(b):
        return None
    dot = sum(x * y for x, y in zip(a, b, strict=False))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if na == 0 or nb == 0:
        return None
    return max(0.0, min(1.0, (dot / (na * nb) + 1.0) / 2.0 if dot < 0 else dot / (na * nb)))


def compute_hybrid_match(
    *,
    resume_profile: dict[str, Any],
    resume_raw_text: str,
    job: dict[str, Any],
    weights: dict[str, Any] | None = None,
    user_preferences: dict[str, Any] | None = None,
    semantic_similarity: float | None = None,
) -> dict[str, Any]:
    """Deterministic multi-dimensional job-resume matching with unknown-field handling."""
    w = normalize_match_weights(weights)
    prefs = user_preferences or {}

    job_title = str(job.get("job_title") or job.get("title") or "").strip()
    job_desc = str(
        job.get("job_description")
        or job.get("description_clean")
        or job.get("description_raw")
        or ""
    ).strip()
    job_location = str(job.get("location") or "").strip()
    job_work_mode = str(job.get("work_mode") or "").strip().lower()

    # Combine explicit skills with deterministic extraction from job description
    det_tech, det_soft = extract_skills_from_text(f"{job_title}\n{job_desc}")
    explicit_req = dedupe_skills([str(s) for s in (job.get("required_skills") or [])])
    explicit_pref = dedupe_skills([str(s) for s in (job.get("preferred_skills") or [])])
    required_skills = dedupe_skills(explicit_req or det_tech, limit=30)
    preferred_skills = dedupe_skills(
        [s for s in explicit_pref if s.lower() not in {r.lower() for r in required_skills}],
        limit=20,
    )
    if not preferred_skills and det_soft:
        preferred_skills = det_soft[:6]

    resume_skills = dedupe_skills(
        [str(s) for s in (resume_profile.get("technical_skills") or [])]
        + [str(s) for s in (resume_profile.get("skills") or [])]
        + [str(s) for s in (resume_profile.get("soft_skills") or [])]
    )
    resume_skills_lower = {s.lower() for s in resume_skills}
    resume_raw_lower = resume_raw_text.lower()

    dimension_scores: dict[str, int | None] = {}
    unknown_dimensions: list[str] = []
    evidence_map: list[dict[str, Any]] = []

    # A. Required technical skills
    matching_skills: list[str] = []
    partial_skills: list[str] = []
    missing_skills: list[str] = []
    if required_skills:
        points = 0.0
        for skill in required_skills:
            st = _skill_match_status(skill, resume_skills_lower, resume_raw_lower)
            snippet = (
                _find_evidence_snippet(skill, resume_raw_text, resume_profile)
                if st != "missing"
                else None
            )
            if st == "matched":
                matching_skills.append(skill)
                points += 1.0
            elif st == "partial":
                partial_skills.append(skill)
                points += 0.5
            else:
                missing_skills.append(skill)
            evidence_map.append(
                {
                    "category": "required_skill",
                    "requirement": skill,
                    "status": st,
                    "evidence": snippet,
                }
            )
        dimension_scores["required_skills"] = round((points / len(required_skills)) * 100)
    else:
        dimension_scores["required_skills"] = None
        unknown_dimensions.append("required_skills")

    # B. Experience match
    exp_min = job.get("experience_min_years")
    exp_max = job.get("experience_max_years")
    if exp_min is None and exp_max is None:
        exp_min, exp_max = parse_experience_range(
            f"{job.get('experience_required') or ''} {job_desc[:2500]}"
        )
    resume_exp = resume_profile.get("experience_years")
    matching_experience: str | None = None
    experience_gap: str | None = None
    if exp_min is not None or exp_max is not None:
        if resume_exp is None:
            dimension_scores["experience"] = None
            unknown_dimensions.append("experience")
            experience_gap = (
                "Resume total experience is not specified; add years of experience "
                "to improve accuracy."
            )
        else:
            r_exp = float(resume_exp)
            req_low = float(exp_min) if exp_min is not None else 0.0
            req_high = float(exp_max) if exp_max is not None else None
            range_str = f"{req_low:g}-{req_high:g}" if req_high else f"{req_low:g}+"
            if r_exp >= req_low and (req_high is None or r_exp <= req_high + 2.0):
                dimension_scores["experience"] = 100
                matching_experience = (
                    f"Resume shows ~{r_exp:g} yrs, matching requirement ({range_str} yrs)."
                )
            elif r_exp < req_low:
                deficit = req_low - r_exp
                score = max(15, round(100 - min(85.0, deficit * 22.0)))
                dimension_scores["experience"] = score
                experience_gap = (
                    f"Requires {req_low:g}+ yrs; resume reflects ~{r_exp:g} yrs "
                    f"(~{deficit:g} yr gap)."
                )
            else:
                # Overqualified slightly -> still strong fit
                excess = r_exp - (req_high or req_low)
                dimension_scores["experience"] = max(72, round(100 - excess * 4.0))
                matching_experience = (
                    f"Resume shows ~{r_exp:g} yrs (exceeds {req_high:g} yr target range)."
                )
            evidence_map.append(
                {
                    "category": "experience",
                    "requirement": f"{range_str} years experience",
                    "status": "matched"
                    if (dimension_scores["experience"] or 0) >= 80
                    else "partial"
                    if (dimension_scores["experience"] or 0) >= 55
                    else "missing",
                    "evidence": matching_experience or experience_gap,
                }
            )
    else:
        dimension_scores["experience"] = None
        unknown_dimensions.append("experience")

    # C. Responsibilities match (semantic similarity + lexical overlap)
    if job_desc:
        job_tokens = _tokenize(job_desc)
        resume_tokens = _tokenize(
            f"{resume_raw_text}\n{resume_profile.get('career_summary') or ''}\n"
            + " ".join(str(x) for x in (resume_profile.get("employment_history") or []))
        )
        if job_tokens:
            overlap = len(job_tokens & resume_tokens) / max(1, min(len(job_tokens), 60))
            lex_score = min(100.0, overlap * 135.0)
        else:
            lex_score = 0.0
        if semantic_similarity is not None:
            sem_score = max(0.0, min(100.0, semantic_similarity * 100.0))
            resp_score = round(0.6 * sem_score + 0.4 * lex_score)
        else:
            resp_score = round(lex_score)
        dimension_scores["responsibilities"] = max(0, min(100, resp_score))
    else:
        dimension_scores["responsibilities"] = None
        unknown_dimensions.append("responsibilities")

    # D. Job title relevance
    if job_title:
        title_tokens = _tokenize(job_title)
        prev_roles = [str(r) for r in (resume_profile.get("previous_roles") or [])]
        pref_titles = [str(t) for t in (prefs.get("preferred_titles") or [])]
        candidates = prev_roles + pref_titles
        best_title = 0.0
        for cand in candidates:
            ratio = SequenceMatcher(None, job_title.lower(), cand.lower()).ratio()
            c_tokens = _tokenize(cand)
            tok_overlap = len(title_tokens & c_tokens) / max(1, len(title_tokens))
            best_title = max(best_title, max(ratio, tok_overlap))
        # Also allow title tokens present directly in skills/summary
        summary_tokens = _tokenize(
            f"{resume_profile.get('career_summary') or ''} {' '.join(resume_skills)}"
        )
        if title_tokens:
            best_title = max(
                best_title, (len(title_tokens & summary_tokens) / len(title_tokens)) * 0.85
            )
        dimension_scores["job_title"] = round(min(100.0, best_title * 100.0))
    else:
        dimension_scores["job_title"] = None
        unknown_dimensions.append("job_title")

    # E. Preferred skills match
    if preferred_skills:
        p_points = 0.0
        for skill in preferred_skills:
            st = _skill_match_status(skill, resume_skills_lower, resume_raw_lower)
            snippet = (
                _find_evidence_snippet(skill, resume_raw_text, resume_profile)
                if st != "missing"
                else None
            )
            if st == "matched":
                p_points += 1.0
            elif st == "partial":
                p_points += 0.5
            evidence_map.append(
                {
                    "category": "preferred_skill",
                    "requirement": skill,
                    "status": st,
                    "evidence": snippet,
                }
            )
        dimension_scores["preferred_skills"] = round((p_points / len(preferred_skills)) * 100)
    else:
        dimension_scores["preferred_skills"] = None
        unknown_dimensions.append("preferred_skills")

    # F. Education compatibility
    edu_reqs_text = " ".join(str(x) for x in (job.get("education_requirements") or []))
    req_edu_label, req_edu_rank = _highest_degree_level(f"{edu_reqs_text} {job_desc}")
    resume_edu_text = " ".join(
        json.dumps(e) if isinstance(e, dict) else str(e)
        for e in (resume_profile.get("education") or [])
    )
    res_edu_label, res_edu_rank = _highest_degree_level(f"{resume_edu_text} {resume_raw_text}")
    education_compatibility: str
    if req_edu_rank > 0:
        if res_edu_rank == 0:
            dimension_scores["education"] = None
            unknown_dimensions.append("education")
            education_compatibility = "unknown"
        elif res_edu_rank >= req_edu_rank:
            dimension_scores["education"] = 100
            education_compatibility = "meets_requirement"
        elif res_edu_rank == req_edu_rank - 1:
            dimension_scores["education"] = 65
            education_compatibility = "partially_meets"
        else:
            dimension_scores["education"] = 35
            education_compatibility = "below_requirement"
        evidence_map.append(
            {
                "category": "education",
                "requirement": f"Degree level: {req_edu_label}",
                "status": "matched"
                if education_compatibility == "meets_requirement"
                else "partial"
                if education_compatibility == "partially_meets"
                else "missing",
                "evidence": f"Resume degree: {res_edu_label or 'not detected'}",
            }
        )
    else:
        dimension_scores["education"] = None
        unknown_dimensions.append("education")
        education_compatibility = "not_specified"

    # G. Location & work-mode compatibility
    pref_locs = [
        str(x).strip().lower() for x in (prefs.get("preferred_locations") or []) if str(x).strip()
    ]
    pref_modes = [str(x).strip().lower() for x in (prefs.get("work_modes") or []) if str(x).strip()]
    location_compatibility: str
    if (pref_locs or pref_modes) and (job_location or job_work_mode):
        loc_hit = not pref_locs or any(
            pl in job_location.lower()
            or (pl == "remote" and ("remote" in job_location.lower() or job_work_mode == "remote"))
            for pl in pref_locs
        )
        mode_hit = (
            not pref_modes or not job_work_mode or any(pm in job_work_mode for pm in pref_modes)
        )
        if loc_hit and mode_hit:
            dimension_scores["location_work_mode"] = 100
            location_compatibility = "compatible"
        elif loc_hit or mode_hit:
            dimension_scores["location_work_mode"] = 65
            location_compatibility = "partially_compatible"
        else:
            dimension_scores["location_work_mode"] = 25
            location_compatibility = "mismatch"
    else:
        dimension_scores["location_work_mode"] = None
        unknown_dimensions.append("location_work_mode")
        location_compatibility = "not_specified"

    # Re-normalize active weights across known dimensions (missing fields never score 0)
    known_weights = {
        dim: weight
        for dim, weight in w.items()
        if dimension_scores.get(dim) is not None and weight > 0
    }
    weight_sum = sum(known_weights.values())
    if weight_sum > 0:
        effective_weights = {dim: round(val / weight_sum, 4) for dim, val in known_weights.items()}
        weighted_total = sum(
            float(dimension_scores[dim] or 0) * (val / weight_sum)
            for dim, val in known_weights.items()
        )
        final_score = max(0, min(100, round(weighted_total)))
    else:
        effective_weights = {}
        final_score = 50  # Neutral when no structured information exists on job

    band = classify_match_band(final_score)

    # Grounded deterministic strengths, weaknesses, and recommendations
    strengths: list[str] = []
    weaknesses: list[str] = []
    recommendations: list[str] = []

    if matching_skills:
        strengths.append(
            f"Matches {len(matching_skills)}/{len(required_skills)} required skills: "
            f"{', '.join(matching_skills[:8])}."
        )
    if matching_experience:
        strengths.append(matching_experience)
    if education_compatibility == "meets_requirement":
        strengths.append(f"Education aligns with role requirement ({res_edu_label}).")
    if location_compatibility == "compatible":
        strengths.append(
            f"Location/work mode matches preferences ({job_location or job_work_mode})."
        )

    if missing_skills:
        weaknesses.append(
            f"Missing {len(missing_skills)} listed skill(s) in resume: "
            f"{', '.join(missing_skills[:8])}."
        )
        recommendations.append(
            f"If you have real project or work experience with {', '.join(missing_skills[:5])}, "
            "highlight concrete examples in your experience or projects section."
        )
    if experience_gap:
        weaknesses.append(experience_gap)
    if location_compatibility == "mismatch":
        weaknesses.append(
            f"Role location/mode ({job_location or job_work_mode}) differs from preferred settings."
        )
    if unknown_dimensions:
        recommendations.append(
            f"Job posting omitted details for: {', '.join(unknown_dimensions)} "
            "— verify directly on the company listing."
        )
    if not recommendations:
        recommendations.append(
            "Tailor your professional summary to emphasize measurable outcomes matching the role."
        )

    return {
        "job_match_score": final_score,
        "match_band": band,
        "dimension_scores": dimension_scores,
        "weights_used": effective_weights,
        "configured_weights": w,
        "unknown_dimensions": unknown_dimensions,
        "matching_skills": matching_skills,
        "partial_skills": partial_skills,
        "missing_skills": missing_skills,
        "matching_experience": matching_experience,
        "experience_gap": experience_gap,
        "education_compatibility": education_compatibility,
        "location_compatibility": location_compatibility,
        "strengths": strengths,
        "weaknesses": weaknesses,
        "recommendations": recommendations,
        "evidence_map": evidence_map,
        "config_version": MATCH_CONFIG_VERSION,
        "is_estimate": True,
    }
