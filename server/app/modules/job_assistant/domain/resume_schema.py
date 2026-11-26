"""Pure resume intelligence domain rules: skill taxonomy, deterministic parsing, readability."""

from __future__ import annotations

import re
from typing import Any

# Canonical technical & domain skill taxonomy with alias normalization.
SKILL_ALIASES: dict[str, str] = {
    "py": "Python",
    "python": "Python",
    "python3": "Python",
    "fastapi": "FastAPI",
    "django": "Django",
    "flask": "Flask",
    "js": "JavaScript",
    "javascript": "JavaScript",
    "ecmascript": "JavaScript",
    "ts": "TypeScript",
    "typescript": "TypeScript",
    "react": "React",
    "reactjs": "React",
    "react.js": "React",
    "nextjs": "Next.js",
    "next.js": "Next.js",
    "vue": "Vue.js",
    "vuejs": "Vue.js",
    "angular": "Angular",
    "node": "Node.js",
    "nodejs": "Node.js",
    "node.js": "Node.js",
    "express": "Express.js",
    "expressjs": "Express.js",
    "sql": "SQL",
    "postgres": "PostgreSQL",
    "postgresql": "PostgreSQL",
    "mysql": "MySQL",
    "sqlite": "SQLite",
    "mongodb": "MongoDB",
    "mongo": "MongoDB",
    "redis": "Redis",
    "celery": "Celery",
    "kafka": "Kafka",
    "rabbitmq": "RabbitMQ",
    "docker": "Docker",
    "kubernetes": "Kubernetes",
    "k8s": "Kubernetes",
    "aws": "AWS",
    "gcp": "GCP",
    "azure": "Azure",
    "terraform": "Terraform",
    "ci/cd": "CI/CD",
    "github actions": "GitHub Actions",
    "git": "Git",
    "linux": "Linux",
    "rest": "REST APIs",
    "rest api": "REST APIs",
    "rest apis": "REST APIs",
    "restful": "REST APIs",
    "graphql": "GraphQL",
    "grpc": "gRPC",
    "microservices": "Microservices",
    "sqlalchemy": "SQLAlchemy",
    "pydantic": "Pydantic",
    "alembic": "Alembic",
    "pytest": "pytest",
    "vitest": "Vitest",
    "jest": "Jest",
    "playwright": "Playwright",
    "selenium": "Selenium",
    "tailwindcss": "Tailwind CSS",
    "tailwind": "Tailwind CSS",
    "html": "HTML",
    "css": "CSS",
    "java": "Java",
    "spring boot": "Spring Boot",
    "springboot": "Spring Boot",
    "golang": "Go",
    "go": "Go",
    "rust": "Rust",
    "c++": "C++",
    "c#": "C#",
    ".net": ".NET",
    "dotnet": ".NET",
    "machine learning": "Machine Learning",
    "ml": "Machine Learning",
    "deep learning": "Deep Learning",
    "nlp": "NLP",
    "llm": "LLM",
    "llms": "LLM",
    "rag": "RAG",
    "ollama": "Ollama",
    "langchain": "LangChain",
    "pytorch": "PyTorch",
    "tensorflow": "TensorFlow",
    "scikit-learn": "scikit-learn",
    "sklearn": "scikit-learn",
    "pandas": "Pandas",
    "numpy": "NumPy",
    "spark": "Apache Spark",
    "airflow": "Apache Airflow",
    "dbt": "dbt",
    "snowflake": "Snowflake",
    "elasticsearch": "Elasticsearch",
    "prometheus": "Prometheus",
    "grafana": "Grafana",
    "chrome extension": "Chrome Extensions",
    "chrome extensions": "Chrome Extensions",
}

SOFT_SKILLS_CATALOG: tuple[str, ...] = (
    "Communication",
    "Leadership",
    "Problem Solving",
    "Teamwork",
    "Collaboration",
    "Mentoring",
    "Agile",
    "Scrum",
    "Project Management",
    "Stakeholder Management",
    "Time Management",
    "Critical Thinking",
    "Ownership",
    "Adaptability",
)

_SECTION_PATTERNS: dict[str, re.Pattern[str]] = {
    "summary": re.compile(
        r"(?im)^\s*(?:professional\s+summary|summary|profile|objective|about\s+me)\s*:?\s*$"
    ),
    "experience": re.compile(
        r"(?im)^\s*(?:work\s+experience|professional\s+experience|experience|employment\s+history)\s*:?\s*$"
    ),
    "education": re.compile(
        r"(?im)^\s*(?:education|academic\s+background|qualifications)\s*:?\s*$"
    ),
    "skills": re.compile(
        r"(?im)^\s*(?:technical\s+skills|skills|core\s+competencies|technologies|tech\s+stack)\s*:?\s*$"
    ),
    "projects": re.compile(r"(?im)^\s*(?:projects|selected\s+projects|key\s+projects)\s*:?\s*$"),
    "certifications": re.compile(
        r"(?im)^\s*(?:certifications|licenses|certificates|awards)\s*:?\s*$"
    ),
}

_EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
_PHONE_RE = re.compile(r"(?:\+?\d[\d\s().-]{7,18}\d)")
_URL_RE = re.compile(r"https?://[^\s)\]>]+", re.IGNORECASE)
_YEARS_EXP_RE = re.compile(
    r"\b(\d{1,2}(?:\.\d)?)\s*\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:experience|exp)\b",
    re.IGNORECASE,
)
_YEAR_RANGE_RE = re.compile(
    r"\b((?:19|20)\d{2})\s*(?:-|\u2013|\u2014|to)\s*"
    r"((?:19|20)\d{2}|present|current|now)\b",
    re.IGNORECASE,
)
_DEGREE_RE = re.compile(
    r"\b(Ph\.?D\.?|Doctorate|M\.?Tech|M\.?S\.?|M\.?Sc\.?|Master(?:'s)?|MBA|MCA|"
    r"B\.?Tech|B\.?E\.?|B\.?S\.?|B\.?Sc\.?|Bachelor(?:'s)?|BCA|Diploma)\b",
    re.IGNORECASE,
)
_ROLE_LINE_RE = re.compile(
    r"\b((?:Senior|Lead|Principal|Staff|Junior|Associate|Full[- ]?Stack|"
    r"Backend|Frontend|Software|Data|AI|ML|DevOps|Cloud|Platform|QA|Product|Systems?)"
    r"(?:\s+[A-Z][a-zA-Z0-9+/.-]*){0,4}\s+"
    r"(?:Engineer|Developer|Architect|Scientist|Analyst|Manager|Intern|Consultant|Specialist))\b"
)


def normalize_skill_name(raw: str) -> str:
    cleaned = re.sub(r"\s+", " ", raw.strip())
    if not cleaned:
        return ""
    low = cleaned.lower()
    if low in SKILL_ALIASES:
        return SKILL_ALIASES[low]
    return cleaned[:80]


def dedupe_skills(skills: list[str], *, limit: int = 60) -> list[str]:
    out: list[str] = []
    seen: set[str] = set()
    for raw in skills:
        norm = normalize_skill_name(str(raw))
        if not norm:
            continue
        key = norm.lower()
        if key in seen:
            continue
        seen.add(key)
        out.append(norm)
        if len(out) >= limit:
            break
    return out


def extract_skills_from_text(text: str) -> tuple[list[str], list[str]]:
    """Deterministically detect technical and soft skills present in text."""
    if not text:
        return [], []
    lowered = text.lower()
    tech_found: list[str] = []
    for alias, canonical in SKILL_ALIASES.items():
        escaped = re.escape(alias)
        # Word-ish boundaries that still allow C++, C#, .NET, CI/CD, Node.js
        pattern = rf"(?<![a-z0-9]){escaped}(?![a-z0-9])"
        if re.search(pattern, lowered):
            tech_found.append(canonical)
    soft_found = [
        skill
        for skill in SOFT_SKILLS_CATALOG
        if re.search(rf"\b{re.escape(skill.lower())}\b", lowered)
    ]
    return dedupe_skills(tech_found), dedupe_skills(soft_found)


def split_resume_sections(raw_text: str) -> dict[str, str]:
    """Split resume text into logical sections based on common headings."""
    lines = raw_text.splitlines()
    sections: dict[str, list[str]] = {"header": []}
    current = "header"
    for line in lines:
        stripped = line.strip()
        matched_section: str | None = None
        if stripped and len(stripped) <= 60:
            for name, regex in _SECTION_PATTERNS.items():
                if regex.match(stripped):
                    matched_section = name
                    break
        if matched_section:
            current = matched_section
            sections.setdefault(current, [])
            continue
        sections.setdefault(current, []).append(line)
    return {k: "\n".join(v).strip() for k, v in sections.items() if "\n".join(v).strip()}


def estimate_experience_years(raw_text: str, current_year: int = 2026) -> float | None:
    """Deterministically estimate years of experience from explicit mentions or date ranges."""
    explicit = [float(m.group(1)) for m in _YEARS_EXP_RE.finditer(raw_text)]
    if explicit:
        best = (
            max(v for v in explicit if 0.0 <= v <= 45.0)
            if any(0 <= v <= 45 for v in explicit)
            else None
        )
        if best is not None:
            return round(best, 1)

    sections = split_resume_sections(raw_text)
    exp_text = sections.get("experience") or raw_text
    spans: list[tuple[int, int]] = []
    for m in _YEAR_RANGE_RE.finditer(exp_text):
        start = int(m.group(1))
        end_raw = m.group(2).lower()
        end = current_year if end_raw in ("present", "current", "now") else int(end_raw)
        if 1975 <= start <= current_year and start <= end <= current_year + 1:
            spans.append((start, min(end, current_year)))
    if not spans:
        return None
    spans.sort()
    merged: list[list[int]] = []
    for s, e in spans:
        if merged and s <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], e)
        else:
            merged.append([s, e])
    total = sum(max(1, e - s) for s, e in merged)
    return float(min(total, 45))


def extract_deterministic_resume_profile(raw_text: str) -> dict[str, Any]:
    """Build a grounded structured profile from plain resume text without LLM calls."""
    cleaned = raw_text.strip()
    lines = [ln.strip() for ln in cleaned.splitlines() if ln.strip()]
    sections = split_resume_sections(cleaned)

    full_name: str | None = None
    if lines:
        first = lines[0]
        if (
            2 <= len(first.split()) <= 5
            and len(first) <= 64
            and "@" not in first
            and not first.lower().startswith(("http", "resume", "curriculum"))
        ):
            full_name = first

    emails = _EMAIL_RE.findall(cleaned)
    phones = _PHONE_RE.findall(cleaned[:600])
    urls = _URL_RE.findall(cleaned[:1200])

    tech_skills, soft_skills = extract_skills_from_text(cleaned)
    all_skills = dedupe_skills(tech_skills + soft_skills)
    exp_years = estimate_experience_years(cleaned)

    education: list[dict[str, Any]] = []
    edu_block = sections.get("education") or cleaned
    for line in edu_block.splitlines():
        m = _DEGREE_RE.search(line)
        if m:
            education.append({"degree": m.group(1), "raw": line.strip()[:240]})
            if len(education) >= 5:
                break

    roles: list[str] = []
    seen_roles: set[str] = set()
    role_source = sections.get("experience") or cleaned
    for m in _ROLE_LINE_RE.finditer(role_source):
        role = re.sub(r"\s+", " ", m.group(1)).strip()
        if role.lower() not in seen_roles:
            seen_roles.add(role.lower())
            roles.append(role[:100])
        if len(roles) >= 12:
            break

    projects: list[dict[str, Any]] = []
    if "projects" in sections:
        for line in sections["projects"].splitlines():
            s = line.strip(" -•*\t")
            if 8 <= len(s) <= 200:
                projects.append({"title": s[:120], "description": s[:300]})
            if len(projects) >= 8:
                break

    certifications: list[str] = []
    if "certifications" in sections:
        for line in sections["certifications"].splitlines():
            s = line.strip(" -•*\t")
            if 4 <= len(s) <= 140:
                certifications.append(s)
            if len(certifications) >= 10:
                break

    experience_bullets: list[str] = []
    if "experience" in sections:
        for line in sections["experience"].splitlines():
            s = line.strip()
            if s.startswith(("-", "•", "*", "▪")) or len(s) >= 35:
                experience_bullets.append(s.lstrip("-•*▪ ").strip()[:320])
            if len(experience_bullets) >= 25:
                break

    career_summary = sections.get("summary", "")[:800]
    if not career_summary and lines:
        career_summary = " ".join(lines[1:4])[:500]

    extracted_keywords = dedupe_skills(all_skills + roles, limit=50)

    return {
        "full_name": full_name,
        "email": emails[0] if emails else None,
        "phone": phones[0].strip() if phones else None,
        "links": urls[:6],
        "skills": all_skills,
        "technical_skills": tech_skills,
        "soft_skills": soft_skills,
        "experience_years": exp_years,
        "education": education,
        "projects": projects,
        "certifications": certifications,
        "previous_roles": roles,
        "employment_history": experience_bullets[:15],
        "achievements": [b for b in experience_bullets if re.search(r"\b\d+[%xXkKmM+]?\b", b)][:10],
        "career_summary": career_summary,
        "extracted_keywords": extracted_keywords,
        "sections_detected": sorted(k for k in sections if k != "header"),
    }


def evaluate_resume_readability(
    raw_text: str,
    *,
    page_count: int = 1,
    table_count: int = 0,
    image_count: int = 0,
    is_scanned_pdf: bool = False,
    file_extension: str = ".txt",
) -> dict[str, Any]:
    """Compute deterministic ATS readability & formatting compatibility report (0-100)."""
    cleaned = raw_text.strip()
    words = re.findall(r"[A-Za-z0-9+#.-]+", cleaned)
    word_count = len(words)
    lines = [ln.strip() for ln in cleaned.splitlines() if ln.strip()]
    bullet_lines = [ln for ln in lines if ln.startswith(("-", "•", "*", "▪", "◦"))]
    sections = split_resume_sections(cleaned)

    has_email = bool(_EMAIL_RE.search(cleaned))
    has_phone = bool(_PHONE_RE.search(cleaned[:700]))
    section_completeness = {
        "contact": has_email or has_phone,
        "summary": "summary" in sections,
        "experience": "experience" in sections,
        "education": "education" in sections,
        "skills": "skills" in sections,
        "projects": "projects" in sections,
    }

    score = 100
    risks: list[dict[str, str]] = []

    if is_scanned_pdf or word_count < 60:
        score -= 45
        risks.append(
            {
                "code": "low_extractable_text",
                "severity": "high",
                "message": (
                    "Very little extractable text found; scanned/image PDFs often fail ATS parsing."
                ),
            }
        )
    elif word_count < 150:
        score -= 15
        risks.append(
            {
                "code": "short_resume",
                "severity": "medium",
                "message": (
                    "Resume text is unusually short (<150 words) and may lack "
                    "sufficient skill evidence."
                ),
            }
        )
    elif word_count > 1600:
        score -= 10
        risks.append(
            {
                "code": "overlong_resume",
                "severity": "low",
                "message": (
                    "Resume exceeds ~1600 words; dense multi-page layouts can dilute key terms."
                ),
            }
        )

    if page_count > 3:
        score -= 8
        risks.append(
            {
                "code": "excessive_pages",
                "severity": "low",
                "message": (
                    f"Document has {page_count} pages; concise 1-2 page resumes "
                    "are typically easier to screen."
                ),
            }
        )

    if table_count > 0:
        penalty = min(18, table_count * 6)
        score -= penalty
        risks.append(
            {
                "code": "tables_present",
                "severity": "medium",
                "message": (
                    f"Detected {table_count} table(s); some older ATS parsers scramble table cells."
                ),
            }
        )

    if image_count > 0:
        penalty = min(14, image_count * 5)
        score -= penalty
        risks.append(
            {
                "code": "embedded_images",
                "severity": "medium",
                "message": (
                    f"Detected {image_count} embedded image(s); text inside images "
                    "is invisible to ATS parsers."
                ),
            }
        )

    if not section_completeness["contact"]:
        score -= 8
        risks.append(
            {
                "code": "missing_contact",
                "severity": "medium",
                "message": (
                    "No email or phone number detected in extractable body text "
                    "(avoid placing contact details solely in headers/footers)."
                ),
            }
        )

    core_missing = [s for s in ("experience", "education", "skills") if not section_completeness[s]]
    if core_missing:
        score -= len(core_missing) * 6
        risks.append(
            {
                "code": "nonstandard_headings",
                "severity": "low",
                "message": (
                    f"Standard ATS headings not clearly detected for: {', '.join(core_missing)}."
                ),
            }
        )

    if len(bullet_lines) < 3 and word_count >= 120:
        score -= 5
        risks.append(
            {
                "code": "few_bullets",
                "severity": "low",
                "message": (
                    "Few bullet points detected; structured bullet achievements "
                    "improve readability."
                ),
            }
        )

    final_score = max(0, min(100, round(score)))
    return {
        "readability_score": final_score,
        "word_count": word_count,
        "line_count": len(lines),
        "bullet_count": len(bullet_lines),
        "page_count": page_count,
        "table_count": table_count,
        "image_count": image_count,
        "is_scanned_pdf": is_scanned_pdf,
        "file_extension": file_extension,
        "section_completeness": section_completeness,
        "formatting_risks": risks,
    }


def merge_ai_and_deterministic_profile(
    deterministic: dict[str, Any],
    ai_extracted: dict[str, Any] | None,
    raw_text: str,
) -> dict[str, Any]:
    """Validate AI-extracted resume fields against raw text so ungrounded claims are excluded."""
    if not ai_extracted:
        return dict(deterministic)

    lowered = raw_text.lower()

    def _grounded_str(val: Any, max_len: int = 240) -> str | None:
        if not isinstance(val, str):
            return None
        cleaned = val.strip()
        if not cleaned:
            return None
        return cleaned[:max_len]

    def _grounded_list(
        items: Any, *, must_appear_in_text: bool = True, limit: int = 40
    ) -> list[str]:
        if not isinstance(items, list):
            return []
        out: list[str] = []
        seen: set[str] = set()
        for raw in items:
            s = str(raw).strip()
            if not s:
                continue
            if must_appear_in_text:
                tokens = list(re.findall(r"[a-z0-9+#.]{2,}", s.lower()))
                if tokens and not any(t in lowered for t in tokens):
                    continue
            norm = normalize_skill_name(s)
            if norm.lower() not in seen:
                seen.add(norm.lower())
                out.append(norm)
            if len(out) >= limit:
                break
        return out

    ai_tech = _grounded_list(ai_extracted.get("technical_skills"), must_appear_in_text=True)
    ai_soft = _grounded_list(ai_extracted.get("soft_skills"), must_appear_in_text=True)
    ai_skills = _grounded_list(ai_extracted.get("skills"), must_appear_in_text=True)
    merged_tech = dedupe_skills(list(deterministic.get("technical_skills", [])) + ai_tech)
    merged_soft = dedupe_skills(list(deterministic.get("soft_skills", [])) + ai_soft)
    merged_skills = dedupe_skills(
        list(deterministic.get("skills", [])) + ai_skills + merged_tech + merged_soft
    )

    ai_roles = _grounded_list(
        ai_extracted.get("previous_roles"), must_appear_in_text=True, limit=15
    )
    merged_roles = dedupe_skills(list(deterministic.get("previous_roles", [])) + ai_roles, limit=15)

    ai_certs = _grounded_list(
        ai_extracted.get("certifications"), must_appear_in_text=True, limit=15
    )
    merged_certs = dedupe_skills(list(deterministic.get("certifications", [])) + ai_certs, limit=15)

    ai_keywords = _grounded_list(
        ai_extracted.get("extracted_keywords"), must_appear_in_text=True, limit=50
    )
    merged_keywords = dedupe_skills(
        list(deterministic.get("extracted_keywords", [])) + ai_keywords + merged_skills,
        limit=60,
    )

    exp_years = deterministic.get("experience_years")
    ai_exp = ai_extracted.get("experience_years")
    if exp_years is None and isinstance(ai_exp, (int, float)) and 0 <= float(ai_exp) <= 45:
        exp_years = round(float(ai_exp), 1)

    merged = dict(deterministic)
    merged.update(
        {
            "full_name": _grounded_str(ai_extracted.get("full_name"), 120)
            or deterministic.get("full_name"),
            "skills": merged_skills,
            "technical_skills": merged_tech,
            "soft_skills": merged_soft,
            "experience_years": exp_years,
            "previous_roles": merged_roles,
            "certifications": merged_certs,
            "career_summary": _grounded_str(ai_extracted.get("career_summary"), 1000)
            or deterministic.get("career_summary", ""),
            "extracted_keywords": merged_keywords,
        }
    )
    if isinstance(ai_extracted.get("education"), list) and ai_extracted["education"]:
        merged["education"] = ai_extracted["education"][:6]
    if isinstance(ai_extracted.get("projects"), list) and ai_extracted["projects"]:
        merged["projects"] = ai_extracted["projects"][:10]
    return merged
