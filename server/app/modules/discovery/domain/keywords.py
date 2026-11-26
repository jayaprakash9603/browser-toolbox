"""Pure stdlib deterministic keyword expansion and natural-language prompt interpreter."""

from __future__ import annotations

import re
from typing import Any

from app.modules.discovery.domain.normalization import extract_canonical_skills, parse_salary_bounds

_ROLE_EXPANSIONS: dict[str, tuple[str, ...]] = {
    "backend engineer": (
        "Backend Developer",
        "API Engineer",
        "Platform Engineer",
        "Distributed Systems Engineer",
        "Software Engineer (Backend)",
    ),
    "python developer": (
        "Python Backend Engineer",
        "Backend Software Engineer",
        "FastAPI Developer",
        "Django Developer",
        "Platform Engineer",
    ),
    "frontend engineer": (
        "Frontend Developer",
        "React Developer",
        "UI Engineer",
        "TypeScript Frontend Engineer",
        "Web Application Engineer",
    ),
    "full stack engineer": (
        "Full Stack Developer",
        "Software Engineer",
        "Product Engineer",
        "Web Developer",
        "Application Engineer",
    ),
    "software engineer": (
        "Software Developer",
        "Backend Engineer",
        "Full Stack Engineer",
        "Platform Engineer",
        "Product Engineer",
    ),
    "data engineer": (
        "Analytics Engineer",
        "Data Platform Engineer",
        "ETL Developer",
        "Big Data Engineer",
        "Pipeline Engineer",
    ),
    "machine learning engineer": (
        "AI Engineer",
        "Applied Scientist",
        "MLOps Engineer",
        "LLM Engineer",
        "Data Scientist",
    ),
    "devops engineer": (
        "Site Reliability Engineer",
        "Cloud Engineer",
        "Platform Engineer",
        "Infrastructure Engineer",
        "DevSecOps Engineer",
    ),
    "product manager": (
        "Technical Product Manager",
        "Associate Product Manager",
        "Group Product Manager",
        "Product Owner",
    ),
}

_SENIORITY_PREFIXES: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("intern", ("Intern", "Internship")),
    ("junior", ("Junior", "Associate", "Entry Level")),
    ("mid", ("", "Mid-Level")),
    ("senior", ("Senior", "Staff", "Lead")),
    ("staff", ("Staff", "Principal", "Lead")),
    ("lead", ("Lead", "Senior", "Principal")),
)


def _dedupe_strs(items: list[str], *, limit: int = 16) -> list[str]:
    out: list[str] = []
    seen: set[str] = set()
    for raw in items:
        clean = re.sub(r"\s+", " ", str(raw or "").strip())
        if not clean:
            continue
        key = clean.lower()
        if key not in seen:
            seen.add(key)
            out.append(clean)
        if len(out) >= limit:
            break
    return out


def build_boolean_queries(
    *,
    primary_titles: list[str],
    alternative_titles: list[str],
    required_skills: list[str],
    excluded_keywords: list[str],
) -> list[str]:
    titles = _dedupe_strs(primary_titles[:3] + alternative_titles[:3], limit=5)
    skills = _dedupe_strs(required_skills[:5], limit=5)
    excls = _dedupe_strs(excluded_keywords[:4], limit=4)

    queries: list[str] = []
    if titles:
        title_clause = " OR ".join(f'"{t}"' for t in titles[:4])
        q1 = f"({title_clause})"
        if skills:
            skill_clause = " OR ".join(f'"{s}"' if " " in s else s for s in skills[:4])
            q1 = f"{q1} AND ({skill_clause})"
        if excls:
            excl_clause = " ".join(f'NOT "{e}"' if " " in e else f"NOT {e}" for e in excls)
            q1 = f"{q1} {excl_clause}"
        queries.append(q1)

    if primary_titles and len(skills) >= 2:
        q2 = f'"{primary_titles[0]}" AND {skills[0]} AND {skills[1]}'
        if excls:
            q2 = f"{q2} NOT {excls[0]}"
        queries.append(q2)
    return queries


def expand_keywords_deterministic(
    *,
    profile: dict[str, Any],
    resume_profile: dict[str, Any] | None = None,
    prompt: str | None = None,
) -> dict[str, Any]:
    """Generate a high-signal structured KeywordStrategy deterministically."""
    primary_titles = _dedupe_strs(
        list(profile.get("target_roles") or [])
        + ([str(profile["current_title"])] if profile.get("current_title") else []),
        limit=6,
    )
    if not primary_titles and resume_profile:
        primary_titles = _dedupe_strs(list(resume_profile.get("previous_roles") or []), limit=4)
    if not primary_titles:
        primary_titles = ["Software Engineer"]

    alt_titles: list[str] = []
    for title in primary_titles:
        low = title.lower()
        for key, variants in _ROLE_EXPANSIONS.items():
            if key in low or any(word in low for word in key.split() if len(word) >= 5):
                alt_titles.extend(variants)
        # Add skill-qualified variants if relevant
        if "python" in low and "Backend Engineer" not in alt_titles:
            alt_titles.append("Backend Engineer")
        if "react" in low and "Frontend Engineer" not in alt_titles:
            alt_titles.append("Frontend Engineer")

    # Respect seniority level
    seniority = str(profile.get("seniority_level") or "").strip().lower()
    exp_years = profile.get("experience_years")
    if not seniority and isinstance(exp_years, (int, float)):
        if exp_years >= 5:
            seniority = "senior"
        elif exp_years <= 1.5:
            seniority = "junior"

    if seniority in ("senior", "staff", "lead"):
        prefixed = [
            f"Senior {t}"
            for t in primary_titles[:2]
            if not any(w in t.lower() for w in ("senior", "staff", "lead", "principal"))
        ]
        alt_titles = prefixed + alt_titles

    primary_lower = {p.lower() for p in primary_titles}
    alt_titles = [t for t in _dedupe_strs(alt_titles, limit=10) if t.lower() not in primary_lower]

    # Required & preferred skills
    profile_skills = list(profile.get("skills") or [])
    resume_skills = (
        list(resume_profile.get("technical_skills") or resume_profile.get("skills") or [])
        if resume_profile
        else []
    )
    prompt_skills = extract_canonical_skills([], prompt or "", None) if prompt else []
    combined_skills = _dedupe_strs(profile_skills + prompt_skills + resume_skills, limit=16)
    required_skills = combined_skills[:8]
    preferred_skills = combined_skills[8:16]

    excluded = _dedupe_strs(list(profile.get("excluded_keywords") or []), limit=12)
    if seniority in ("senior", "staff", "lead") and "intern" not in {e.lower() for e in excluded}:
        excluded.append("Intern")

    locations = _dedupe_strs(list(profile.get("preferred_locations") or []), limit=8)
    work_modes = _dedupe_strs(list(profile.get("work_modes") or []), limit=4)
    location_queries = _dedupe_strs(locations + [m.title() for m in work_modes], limit=8)

    combos: list[str] = []
    for title in primary_titles[:3]:
        combos.append(title)
        for skill in required_skills[:2]:
            if skill.lower() not in title.lower():
                combos.append(f"{title} {skill}")
    for alt in alt_titles[:3]:
        combos.append(alt)
    keyword_combinations = _dedupe_strs(combos, limit=12)

    boolean_queries = build_boolean_queries(
        primary_titles=primary_titles,
        alternative_titles=alt_titles,
        required_skills=required_skills,
        excluded_keywords=excluded,
    )

    reasoning = (
        f"Expanded {len(primary_titles)} primary role(s) into {len(alt_titles)} adjacent titles "
        f"anchored on {len(required_skills)} core skills"
        + (f" across {', '.join(location_queries[:4])}" if location_queries else "")
        + "."
    )

    return {
        "primary_titles": primary_titles,
        "alternative_titles": alt_titles,
        "required_skills": required_skills,
        "preferred_skills": preferred_skills,
        "keyword_combinations": keyword_combinations,
        "boolean_queries": boolean_queries,
        "excluded_keywords": excluded,
        "location_queries": location_queries,
        "reasoning": reasoning,
        "source_mode": "deterministic",
    }


def sanitize_ai_keyword_strategy(
    raw_ai: dict[str, Any], fallback: dict[str, Any]
) -> dict[str, Any]:
    """Validate and merge AI keyword expansion output cleanly with deterministic fallback."""

    def _str_list(key: str, *, limit: int = 12) -> list[str]:
        val = raw_ai.get(key)
        if isinstance(val, list):
            cleaned = _dedupe_strs([str(x) for x in val if isinstance(x, str)], limit=limit)
            if cleaned:
                return cleaned
        return list(fallback.get(key) or [])

    primary_titles = _str_list("primary_titles", limit=6)
    alt_titles = _str_list("alternative_titles", limit=10)
    req_skills = _str_list("required_skills", limit=10)
    pref_skills = _str_list("preferred_skills", limit=10)
    excluded = _str_list("excluded_keywords", limit=12)
    location_queries = _str_list("location_queries", limit=8)
    combos = _str_list("keyword_combinations", limit=14)
    booleans = _str_list("boolean_queries", limit=6)
    if not booleans:
        booleans = build_boolean_queries(
            primary_titles=primary_titles,
            alternative_titles=alt_titles,
            required_skills=req_skills,
            excluded_keywords=excluded,
        )
    reasoning = str(raw_ai.get("reasoning") or "").strip()[:800] or str(
        fallback.get("reasoning") or ""
    )
    return {
        "primary_titles": primary_titles,
        "alternative_titles": alt_titles,
        "required_skills": req_skills,
        "preferred_skills": pref_skills,
        "keyword_combinations": combos,
        "boolean_queries": booleans,
        "excluded_keywords": excluded,
        "location_queries": location_queries,
        "reasoning": reasoning,
        "source_mode": "ai",
    }


def interpret_prompt_deterministic(prompt: str) -> dict[str, Any]:
    """Parse a natural-language job search prompt into structured profile preferences."""
    text = prompt.strip()
    low = text.lower()

    # Work modes
    work_modes: list[str] = []
    if any(w in low for w in ("remote", "work from home", "wfh")):
        work_modes.append("remote")
    if "hybrid" in low:
        work_modes.append("hybrid")
    if any(w in low for w in ("onsite", "on-site", "in office", "in-office")):
        work_modes.append("onsite")

    # Employment types
    employment_types: list[str] = []
    if (
        "intern" in low
        and "exclude intern" not in low
        and "no intern" not in low
        and "skip intern" not in low
    ):
        employment_types.append("internship")
    if "contract" in low or "freelance" in low:
        employment_types.append("contract")
    if "full-time" in low or "full time" in low:
        employment_types.append("full-time")

    # Excluded keywords
    excluded: list[str] = []
    for m in re.finditer(
        r"(?:exclude|no|without|avoid|not|skip)\s+([a-zA-Z0-9+/# -]{2,35}?)(?:[,.;]|$|\band\b)",
        text,
        re.IGNORECASE,
    ):
        cand = m.group(1).strip()
        if cand and len(cand.split()) <= 3:
            excluded.append(cand)

    # Experience years
    exp_years: float | None = None
    exp_m = re.search(r"\b(\d{1,2}(?:\.\d)?)\s*\+?\s*(?:years?|yrs?)\b", text, re.IGNORECASE)
    if exp_m:
        exp_years = float(exp_m.group(1))

    # Seniority
    seniority: str | None = None
    for level, words in _SENIORITY_PREFIXES:
        if any(w and w.lower() in low for w in words):
            if level == "intern" and any("intern" in e.lower() for e in excluded):
                continue
            seniority = level
            break

    # Salary
    sal_min, _sal_max, sal_curr = parse_salary_bounds(text)

    # Known locations
    known_places = (
        "India",
        "Bengaluru",
        "Bangalore",
        "Hyderabad",
        "Pune",
        "Mumbai",
        "Delhi",
        "NCR",
        "Gurgaon",
        "Noida",
        "Chennai",
        "Remote",
        "US",
        "United States",
        "UK",
        "London",
        "Europe",
        "Germany",
        "Berlin",
        "Canada",
        "Singapore",
        "Dubai",
        "Australia",
    )
    locations = [
        place
        for place in known_places
        if re.search(rf"\b{re.escape(place)}\b", text, re.IGNORECASE)
    ]

    # Target roles
    role_matches = re.findall(
        r"\b((?:Senior|Lead|Principal|Staff|Junior|Associate|Full[- ]?Stack|"
        r"Backend|Frontend|Software|Data|AI|ML|DevOps|Cloud|Platform|Product|QA)"
        r"(?:\s+[A-Za-z0-9+#.-]+){0,3}\s+"
        r"(?:Engineer|Developer|Architect|Scientist|Analyst|Manager))\b",
        text,
        re.IGNORECASE,
    )
    target_roles = _dedupe_strs([r.title() for r in role_matches], limit=5)
    skills = extract_canonical_skills([], text, None)
    if not target_roles:
        target_roles = [f"{skills[0]} Engineer"] if skills else ["Software Engineer"]

    name = f"{target_roles[0]}" + (f" ({locations[0]})" if locations else "")
    return {
        "name": name[:120],
        "target_roles": target_roles,
        "skills": skills[:12],
        "experience_years": exp_years,
        "seniority_level": seniority,
        "preferred_locations": _dedupe_strs(locations, limit=6),
        "work_modes": work_modes,
        "employment_types": employment_types,
        "min_salary": sal_min,
        "salary_currency": sal_curr,
        "excluded_keywords": _dedupe_strs(excluded, limit=8),
        "source_mode": "deterministic",
    }
