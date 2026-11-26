"""Grounded resume improvement validation, deterministic fallback, and safe version builder."""

from __future__ import annotations

import copy
import re
from typing import Any

_FABRICATED_CERT_RE = re.compile(
    r"\b(?:aws\s+certified|google\s+cloud\s+certified|azure\s+certified|pmp|cissp|cka|ckad|ph\.?d\.?|mba)\b",
    re.IGNORECASE,
)
_YEARS_CLAIM_RE = re.compile(r"\b(\d{1,2})\s*\+?\s*(?:years?|yrs?)\b", re.IGNORECASE)


def validate_grounded_suggestions(
    suggestions: list[Any],
    *,
    resume_raw_text: str,
    resume_profile: dict[str, Any],
) -> list[dict[str, Any]]:
    """Block/flag suggestions that add ungrounded credentials or inflate experience."""
    raw_lower = resume_raw_text.lower()
    actual_years = resume_profile.get("experience_years")
    validated: list[dict[str, Any]] = []

    for idx, item in enumerate(suggestions[:15]):
        if not isinstance(item, dict):
            continue
        section = str(item.get("section") or "general").strip()[:48]
        original = str(item.get("original_text") or "").strip()[:1000]
        suggested = str(item.get("suggested_text") or "").strip()[:1200]
        rationale = str(item.get("rationale") or "").strip()[:500]
        evidence = str(item.get("evidence_from_resume") or "").strip()[:400]
        is_gap_only = bool(item.get("is_gap_only", False))

        if not suggested:
            continue

        # Guard 1: Do not introduce certifications/degrees absent from the original resume
        if not is_gap_only:
            for match in _FABRICATED_CERT_RE.finditer(suggested):
                term = match.group(0).lower()
                if term not in raw_lower:
                    is_gap_only = True
                    rationale = (
                        f"{rationale} [Flagged: '{match.group(0)}' is not present in your "
                        "resume — only include if genuinely earned.]"
                    ).strip()
                    break

        # Guard 2: Do not inflate years of experience beyond documented years
        if not is_gap_only and isinstance(actual_years, (int, float)):
            for m in _YEARS_CLAIM_RE.finditer(suggested):
                claimed = float(m.group(1))
                if claimed > float(actual_years) + 0.5 and m.group(0).lower() not in raw_lower:
                    is_gap_only = True
                    rationale = (
                        f"{rationale} [Flagged: avoids inflating years of experience "
                        f"above ~{actual_years:g} yrs.]"
                    ).strip()
                    break

        validated.append(
            {
                "id": str(item.get("id") or f"sug_{idx + 1}"),
                "section": section,
                "original_text": original,
                "suggested_text": suggested,
                "rationale": rationale
                or "Clarifies existing experience using language from the job description.",
                "evidence_from_resume": evidence
                or (original[:200] if original else "Based on active resume profile"),
                "is_gap_only": is_gap_only,
                "decision": "pending",
            }
        )
    return validated


def build_deterministic_improvements(
    *,
    resume_profile: dict[str, Any],
    resume_raw_text: str,
    job: dict[str, Any],
    match_result: dict[str, Any],
    ats_result: dict[str, Any],
) -> tuple[str, list[dict[str, Any]]]:
    """Deterministic, strictly grounded improvement suggestions when Ollama is unavailable."""
    job_title = str(job.get("job_title") or job.get("title") or "Target Role").strip()
    matching_skills = list(match_result.get("matching_skills") or [])
    missing_skills = list(match_result.get("missing_skills") or [])
    missing_keywords = list(ats_result.get("missing_keywords") or [])

    suggestions: list[dict[str, Any]] = []

    # 1. Summary sharpening using ONLY demonstrated skills
    current_summary = str(resume_profile.get("career_summary") or "").strip()
    if matching_skills:
        top_skills = ", ".join(matching_skills[:6])
        exp_val = resume_profile.get("experience_years")
        exp_phrase = (
            f" with ~{exp_val:g} years of experience" if isinstance(exp_val, (int, float)) else ""
        )
        suggested_summary = (
            f"Software professional{exp_phrase} targeting {job_title} roles, "
            f"with demonstrated hands-on experience in {top_skills}."
        )
        if current_summary:
            suggested_summary = f"{suggested_summary} {current_summary[:350]}"
        suggestions.append(
            {
                "id": "sug_summary",
                "section": "career_summary",
                "original_text": current_summary or "(No summary section detected)",
                "suggested_text": suggested_summary.strip(),
                "rationale": (
                    f"Front-loads verified skills ({top_skills}) aligned to {job_title} "
                    "without adding unverified claims."
                ),
                "evidence_from_resume": f"Verified resume skills: {top_skills}",
                "is_gap_only": False,
                "decision": "pending",
            }
        )

    # 2. Weak/short experience bullets lacking specifics
    history = list(resume_profile.get("employment_history") or [])
    weak_idx = 0
    for item in history:
        text = item if isinstance(item, str) else str(item.get("description") or "")
        text = text.strip()
        if not text:
            continue
        has_metric = bool(re.search(r"\b\d+[%xXkKmM+]?\b", text))
        if len(text) < 90 or not has_metric:
            weak_idx += 1
            related = [s for s in matching_skills if s.lower() in resume_raw_text.lower()][:3]
            tech_note = f" leveraging {', '.join(related)}" if related else ""
            suggestions.append(
                {
                    "id": f"sug_exp_{weak_idx}",
                    "section": "experience",
                    "original_text": text,
                    "suggested_text": (
                        f"{text.rstrip('.')}{tech_note} — add concrete scope/outcome metric "
                        "if available (e.g., latency, throughput, users, or delivery impact)."
                    ),
                    "rationale": (
                        "Adding measurable outcomes and naming specific tools already on your "
                        "resume strengthens recruiter and ATS screening."
                    ),
                    "evidence_from_resume": text[:200],
                    "is_gap_only": False,
                    "decision": "pending",
                }
            )
            if weak_idx >= 3:
                break

    # 3. Honest missing-skill / keyword gap callouts (never fabricating!)
    gaps = list(missing_skills + [m for m in missing_keywords if m not in missing_skills])[:6]
    if gaps:
        suggestions.append(
            {
                "id": "sug_skill_gaps",
                "section": "skills_gap",
                "original_text": ", ".join(matching_skills[:10]) or "(Current listed skills)",
                "suggested_text": (
                    f"Missing job keywords not evidenced in resume: {', '.join(gaps)}. "
                    "Add only the ones you genuinely used in past work or projects; "
                    "consider a focused portfolio project for the rest."
                ),
                "rationale": (
                    "Surfaces missing keywords transparently without inventing skills "
                    "you have not practiced."
                ),
                "evidence_from_resume": "Not currently found in uploaded resume text.",
                "is_gap_only": True,
                "decision": "pending",
            }
        )

    # 4. Formatting/readability suggestions
    for ridx, risk in enumerate((ats_result.get("formatting_risks") or [])[:2], start=1):
        msg = str(risk.get("message") or "").strip()
        if msg:
            suggestions.append(
                {
                    "id": f"sug_format_{ridx}",
                    "section": "formatting",
                    "original_text": str(risk.get("code") or "document_structure"),
                    "suggested_text": msg,
                    "rationale": "Improves automated parser extraction accuracy.",
                    "evidence_from_resume": (
                        "Detected during deterministic PDF/DOCX structure inspection."
                    ),
                    "is_gap_only": True,
                    "decision": "pending",
                }
            )

    summary = (
        f"Prepared {len(suggestions)} grounded improvement suggestion(s) for {job_title} "
        f"(Match {match_result.get('job_match_score', 0)}/100, "
        f"Est. ATS {ats_result.get('estimated_ats_compatibility', 0)}/100)."
    )
    return summary, suggestions


def apply_approved_suggestions_to_profile(
    base_profile: dict[str, Any],
    base_raw_text: str,
    approved_items: list[dict[str, Any]],
) -> tuple[dict[str, Any], str]:
    """Create updated resume profile + text from approved edits without mutating base."""
    updated = copy.deepcopy(base_profile)
    updated_text = base_raw_text

    for item in approved_items:
        section = str(item.get("section") or "").lower()
        original = str(item.get("original_text") or "").strip()
        final_text = str(item.get("edited_text") or item.get("suggested_text") or "").strip()
        if not final_text:
            continue

        if section in ("career_summary", "summary", "professional_summary"):
            updated["career_summary"] = final_text[:1200]
            if original and original in updated_text:
                updated_text = updated_text.replace(original, final_text, 1)
            else:
                updated_text = f"Professional Summary\n{final_text}\n\n{updated_text}"
        elif section in ("experience", "experience_bullet", "employment_history"):
            history = list(updated.get("employment_history") or [])
            replaced = False
            for idx, entry in enumerate(history):
                if isinstance(entry, str) and original and entry.strip() == original:
                    history[idx] = final_text
                    replaced = True
                    break
            if not replaced:
                history.append(final_text)
            updated["employment_history"] = history
            if original and original in updated_text:
                updated_text = updated_text.replace(original, final_text, 1)
            else:
                updated_text = f"{updated_text}\n- {final_text}"
        elif section in ("skills", "skills_highlight", "technical_skills"):
            added = [
                s.strip()
                for s in re.split(r"[,;\n]+", final_text)
                if s.strip() and len(s.strip()) <= 60
            ]
            existing = list(updated.get("technical_skills") or updated.get("skills") or [])
            seen = {str(s).lower() for s in existing}
            for skill in added:
                if skill.lower() not in seen:
                    existing.append(skill)
                    seen.add(skill.lower())
            updated["technical_skills"] = existing
            updated["skills"] = list(
                dict.fromkeys(existing + list(updated.get("soft_skills") or []))
            )
            updated_text = f"{updated_text}\nSkills: {', '.join(existing)}"
        elif section in ("projects", "project_framing"):
            projects = list(updated.get("projects") or [])
            projects.append({"title": final_text[:120], "description": final_text[:400]})
            updated["projects"] = projects
            updated_text = f"{updated_text}\nProject: {final_text}"

    return updated, updated_text.strip()
