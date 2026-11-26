"""Pure stdlib job normalization: URL canonicalization, company/title, salary/exp, skills, hash."""

from __future__ import annotations

import hashlib
import re
from datetime import datetime
from typing import Any
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

_TRACKING_PARAM_PREFIXES = (
    "utm_",
    "fbclid",
    "gclid",
    "mc_",
    "trk",
    "ref",
    "src",
    "source",
    "gh_src",
)
_KEEP_QUERY_KEYS = frozenset({"gh_jid", "jk", "jobid", "job_id", "id", "req", "requisitionid"})
_CORP_SUFFIX_RE = re.compile(
    r"\b(?:inc\.?|llc\.?|ltd\.?|limited|corp\.?|corporation|pvt\.?|private|"
    r"plc\.?|gmbh|technologies|technology|solutions|labs?|systems?|software|"
    r"group|holdings|co\.?|company)\b",
    re.IGNORECASE,
)
_NON_ALNUM_RE = re.compile(r"[^a-z0-9]+")
_WS_RE = re.compile(r"\s+")

_TITLE_REPLACEMENTS: tuple[tuple[re.Pattern[str], str], ...] = (
    (re.compile(r"\bsr\.?\b", re.IGNORECASE), "senior"),
    (re.compile(r"\bjr\.?\b", re.IGNORECASE), "junior"),
    (re.compile(r"\bsde\b", re.IGNORECASE), "software development engineer"),
    (re.compile(r"\bswe\b", re.IGNORECASE), "software engineer"),
    (re.compile(r"\bfe\b", re.IGNORECASE), "frontend"),
    (re.compile(r"\bbe\b", re.IGNORECASE), "backend"),
    (re.compile(r"\bml\b", re.IGNORECASE), "machine learning"),
    (re.compile(r"\bfull[\s-]?stack\b", re.IGNORECASE), "full stack"),
)

_EXP_RANGE_RE = re.compile(
    r"\b(\d{1,2}(?:\.\d)?)\s*(?:-|\u2013|\u2014|to)\s*"
    r"(\d{1,2}(?:\.\d)?)\s*\+?\s*(?:years?|yrs?)\b",
    re.IGNORECASE,
)
_EXP_MIN_RE = re.compile(
    r"\b(?:at\s+least\s+|minimum\s+(?:of\s+)?)?(\d{1,2}(?:\.\d)?)\s*\+?\s*"
    r"(?:years?|yrs?)\s+(?:of\s+)?(?:experience|exp|relevant|professional|hands[- ]on)?\b",
    re.IGNORECASE,
)

_LPA_RANGE_RE = re.compile(
    r"(?:\u20b9|inr|rs\.?)?\s*(\d{1,3}(?:\.\d)?)\s*(?:-|\u2013|to)\s*"
    r"(\d{1,3}(?:\.\d)?)\s*(?:lpa|lakhs?\s*(?:per\s*annum)?)\b",
    re.IGNORECASE,
)
_LPA_SINGLE_RE = re.compile(
    r"(?:\u20b9|inr|rs\.?)?\s*(\d{1,3}(?:\.\d)?)\s*\+?\s*(?:lpa|lakhs?\s*(?:per\s*annum)?)\b",
    re.IGNORECASE,
)
_CURRENCY_RANGE_RE = re.compile(
    r"(\$|usd|eur|\u20ac|gbp|\u00a3|inr|\u20b9|cad|aud|sgd)\s*"
    r"(\d{2,3}(?:,\d{3})+|\d{2,4}(?:\.\d)?\s*[kK])\s*(?:-|\u2013|to)\s*"
    r"(?:\$|usd|eur|\u20ac|gbp|\u00a3|inr|\u20b9|cad|aud|sgd)?\s*"
    r"(\d{2,3}(?:,\d{3})+|\d{2,4}(?:\.\d)?\s*[kK])",
    re.IGNORECASE,
)
_CURRENCY_SINGLE_RE = re.compile(
    r"(\$|usd|eur|\u20ac|gbp|\u00a3|inr|\u20b9|cad|aud|sgd)\s*"
    r"(\d{2,3}(?:,\d{3})+|\d{2,4}(?:\.\d)?\s*[kK])\s*\+?",
    re.IGNORECASE,
)

_CURRENCY_MAP: dict[str, str] = {
    "$": "USD",
    "usd": "USD",
    "eur": "EUR",
    "\u20ac": "EUR",
    "gbp": "GBP",
    "\u00a3": "GBP",
    "inr": "INR",
    "\u20b9": "INR",
    "cad": "CAD",
    "aud": "AUD",
    "sgd": "SGD",
}

_SKILL_CANONICAL: dict[str, str] = {
    "python": "Python",
    "typescript": "TypeScript",
    "ts": "TypeScript",
    "javascript": "JavaScript",
    "js": "JavaScript",
    "java": "Java",
    "golang": "Go",
    "go": "Go",
    "rust": "Rust",
    "c#": "C#",
    "c++": "C++",
    "react": "React",
    "reactjs": "React",
    "react.js": "React",
    "next.js": "Next.js",
    "nextjs": "Next.js",
    "vue": "Vue.js",
    "angular": "Angular",
    "node": "Node.js",
    "nodejs": "Node.js",
    "node.js": "Node.js",
    "fastapi": "FastAPI",
    "django": "Django",
    "flask": "Flask",
    "spring boot": "Spring Boot",
    "express": "Express.js",
    "graphql": "GraphQL",
    "rest": "REST APIs",
    "postgresql": "PostgreSQL",
    "postgres": "PostgreSQL",
    "mysql": "MySQL",
    "mongodb": "MongoDB",
    "redis": "Redis",
    "elasticsearch": "Elasticsearch",
    "kafka": "Kafka",
    "rabbitmq": "RabbitMQ",
    "docker": "Docker",
    "kubernetes": "Kubernetes",
    "k8s": "Kubernetes",
    "terraform": "Terraform",
    "aws": "AWS",
    "gcp": "GCP",
    "azure": "Azure",
    "linux": "Linux",
    "ci/cd": "CI/CD",
    "git": "Git",
    "pytorch": "PyTorch",
    "tensorflow": "TensorFlow",
    "llm": "LLMs",
    "rag": "RAG",
    "langchain": "LangChain",
    "sql": "SQL",
    "spark": "Apache Spark",
    "airflow": "Apache Airflow",
    "microservices": "Microservices",
    "system design": "System Design",
    "playwright": "Playwright",
    "pytest": "Pytest",
    "tailwind": "Tailwind CSS",
    "tailwindcss": "Tailwind CSS",
}


def canonicalize_job_url(url: str | None) -> str:
    if not url:
        return ""
    raw = url.strip()
    if not raw:
        return ""
    parts = urlsplit(raw)
    scheme = (parts.scheme or "https").lower()
    host = (parts.hostname or "").lower()
    if host.startswith("www."):
        host = host[4:]
    port = f":{parts.port}" if parts.port and parts.port not in (80, 443) else ""
    path = re.sub(r"/{2,}", "/", parts.path or "/").rstrip("/") or "/"
    kept_params: list[tuple[str, str]] = []
    for k, v in parse_qsl(parts.query, keep_blank_values=False):
        kl = k.lower()
        is_tracking = any(kl == p or kl.startswith(p) for p in _TRACKING_PARAM_PREFIXES)
        if kl in _KEEP_QUERY_KEYS or not is_tracking:
            kept_params.append((kl, v.strip()))
    kept_params.sort()
    query = urlencode(kept_params)
    return urlunsplit((scheme, f"{host}{port}", path, query, ""))


def normalize_company_key(company: str | None) -> str:
    if not company:
        return ""
    stripped = _CORP_SUFFIX_RE.sub(" ", company.lower())
    return _NON_ALNUM_RE.sub(" ", stripped).strip()


def normalize_job_title(title: str | None) -> str:
    if not title:
        return ""
    text = title.strip().lower()
    text = re.sub(r"\([^)]*\)", " ", text)
    for pattern, repl in _TITLE_REPLACEMENTS:
        text = pattern.sub(repl, text)
    text = _NON_ALNUM_RE.sub(" ", text)
    return _WS_RE.sub(" ", text).strip()


def parse_experience_bounds(text: str | None) -> tuple[float | None, float | None]:
    if not text:
        return None, None
    m = _EXP_RANGE_RE.search(text)
    if m:
        lo, hi = float(m.group(1)), float(m.group(2))
        if 0 <= lo <= 30 and lo <= hi <= 35:
            return lo, hi
    m2 = _EXP_MIN_RE.search(text)
    if m2:
        val = float(m2.group(1))
        if 0 <= val <= 30:
            return val, None
    if re.search(r"\b(?:fresher|entry[- ]level|new\s+grad)\b", text, re.IGNORECASE):
        return 0.0, 2.0
    return None, None


def _parse_salary_number(token: str) -> int | None:
    cleaned = token.strip().lower().replace(",", "")
    if cleaned.endswith("k"):
        try:
            return round(float(cleaned[:-1]) * 1000)
        except ValueError:
            return None
    try:
        return round(float(cleaned))
    except ValueError:
        return None


def parse_salary_bounds(
    salary_text: str | None, fallback_desc: str | None = None
) -> tuple[int | None, int | None, str | None]:
    haystack = salary_text or ""
    if not haystack and fallback_desc:
        haystack = fallback_desc[:2500]
    if not haystack:
        return None, None, None

    lpa = _LPA_RANGE_RE.search(haystack)
    if lpa:
        return round(float(lpa.group(1)) * 100_000), round(float(lpa.group(2)) * 100_000), "INR"
    lpa_s = _LPA_SINGLE_RE.search(haystack)
    if lpa_s:
        val = round(float(lpa_s.group(1)) * 100_000)
        return val, None, "INR"

    curr = _CURRENCY_RANGE_RE.search(haystack)
    if curr:
        cur_code = _CURRENCY_MAP.get(curr.group(1).lower(), "USD")
        lo = _parse_salary_number(curr.group(2))
        hi = _parse_salary_number(curr.group(3))
        if lo is not None and hi is not None and lo <= hi:
            return lo, hi, cur_code

    curr_single = _CURRENCY_SINGLE_RE.search(haystack)
    if curr_single:
        cur_code = _CURRENCY_MAP.get(curr_single.group(1).lower(), "USD")
        single_val = _parse_salary_number(curr_single.group(2))
        if single_val is not None:
            return single_val, None, cur_code
    return None, None, None


def normalize_work_mode(
    work_mode: str | None, location: str | None, title: str | None, description: str | None
) -> str | None:
    for candidate in (work_mode, location, title):
        if not candidate:
            continue
        low = candidate.lower()
        if any(
            tok in low for tok in ("remote", "work from home", "wfh", "anywhere", "distributed")
        ):
            return "remote"
        if "hybrid" in low:
            return "hybrid"
        if any(tok in low for tok in ("on-site", "onsite", "in-office", "in office")):
            return "onsite"
    if description:
        head = description[:1200].lower()
        if "fully remote" in head or "100% remote" in head or "remote-first" in head:
            return "remote"
        if "hybrid" in head:
            return "hybrid"
    return None


def normalize_employment_type(emp_type: str | None, title: str | None) -> str | None:
    combined = f"{emp_type or ''} {title or ''}".lower()
    if any(k in combined for k in ("intern", "internship")):
        return "internship"
    if any(k in combined for k in ("contract", "freelance", "consultant", "temp")):
        return "contract"
    if "part-time" in combined or "part_time" in combined or "part time" in combined:
        return "part-time"
    if any(k in combined for k in ("full-time", "full_time", "full time", "permanent")):
        return "full-time"
    return None


def extract_canonical_skills(
    raw_skills: list[str] | tuple[str, ...],
    title: str,
    description: str | None,
) -> list[str]:
    found: list[str] = []
    seen: set[str] = set()

    def _add(name: str) -> None:
        key = name.strip().lower()
        if not key:
            return
        canon = _SKILL_CANONICAL.get(key, name.strip())
        if canon.lower() not in seen:
            seen.add(canon.lower())
            found.append(canon)

    for s in raw_skills:
        _add(str(s))

    corpus = f"{title}\n{(description or '')[:5000]}".lower()
    for alias, canon in _SKILL_CANONICAL.items():
        if canon.lower() in seen:
            continue
        if len(alias) <= 2:
            # Avoid false positives on 2-letter tokens like "go" or "ts"
            if alias in ("go", "ts", "js") and re.search(
                rf"(?<![a-z0-9]){re.escape(alias)}(?![a-z0-9])", corpus
            ):
                if alias == "go" and not re.search(
                    r"\b(?:go|golang)\b.*(?:engineer|developer|api|backend|service)", corpus
                ):
                    continue
                _add(canon)
        elif re.search(rf"(?<![a-z0-9]){re.escape(alias)}(?![a-z0-9])", corpus):
            _add(canon)

    return found[:30]


def compute_job_content_hash(
    *,
    company_name: str,
    normalized_title: str,
    canonical_url: str,
    job_description: str | None,
) -> str:
    company_key = normalize_company_key(company_name)
    desc_head = _WS_RE.sub(" ", (job_description or "")[:1500].strip().lower())
    payload = f"{company_key}|{normalized_title}|{canonical_url}|{desc_head}"
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def normalize_raw_job(raw: dict[str, Any]) -> dict[str, Any]:
    """Normalize a raw job payload into the canonical disc_discovered_jobs schema."""
    title = _WS_RE.sub(" ", str(raw.get("job_title") or raw.get("title") or "").strip())[:240]
    company = _WS_RE.sub(" ", str(raw.get("company_name") or raw.get("company") or "").strip())[
        :180
    ]
    job_url = str(raw.get("job_url") or raw.get("url") or "").strip()
    canonical_url = canonicalize_job_url(job_url)
    norm_title = normalize_job_title(title)
    desc = str(raw.get("job_description") or raw.get("description") or "").strip() or None
    location = _WS_RE.sub(" ", str(raw.get("location") or "").strip())[:180] or None
    work_mode = normalize_work_mode(raw.get("work_mode"), location, title, desc)
    emp_type = normalize_employment_type(raw.get("employment_type"), title)

    exp_text = str(raw.get("experience_required") or "").strip() or None
    exp_min = raw.get("experience_min_years")
    exp_max = raw.get("experience_max_years")
    if exp_min is None and exp_max is None:
        exp_min, exp_max = parse_experience_bounds(f"{exp_text or ''} {(desc or '')[:2500]}")
        if not exp_text and exp_min is not None:
            exp_text = (
                f"{exp_min:g}-{exp_max:g} years" if exp_max is not None else f"{exp_min:g}+ years"
            )

    salary_text = str(raw.get("salary_range") or "").strip() or None
    sal_min = raw.get("salary_min")
    sal_max = raw.get("salary_max")
    sal_currency = raw.get("salary_currency")
    if sal_min is None and sal_max is None:
        sal_min, sal_max, sal_currency = parse_salary_bounds(salary_text, desc)
        if not salary_text and sal_min is not None:
            salary_text = (
                f"{sal_currency or ''} {sal_min:,}-{sal_max:,}".strip()
                if sal_max is not None
                else f"{sal_currency or ''} {sal_min:,}+".strip()
            )

    raw_req = list(raw.get("required_skills") or [])
    raw_pref = list(raw.get("preferred_skills") or [])
    req_skills = extract_canonical_skills(raw_req, title, desc)
    pref_skills = [s for s in extract_canonical_skills(raw_pref, "", None) if s not in req_skills]

    posted_at = raw.get("posted_at")
    if isinstance(posted_at, str):
        try:
            posted_at = datetime.fromisoformat(posted_at.replace("Z", "+00:00"))
        except ValueError:
            posted_at = None

    content_hash = compute_job_content_hash(
        company_name=company,
        normalized_title=norm_title,
        canonical_url=canonical_url,
        job_description=desc,
    )

    source = str(raw.get("source") or "unknown").strip().lower()[:60]
    source_job_id = str(raw.get("source_job_id") or "").strip()[:160] or content_hash[:24]

    return {
        "source": source,
        "source_job_id": source_job_id,
        "company_name": company or "Unknown Company",
        "company_domain": raw.get("company_domain"),
        "company_logo_url": raw.get("company_logo_url"),
        "job_title": title or "Untitled Role",
        "normalized_title": norm_title,
        "job_url": job_url,
        "canonical_url": canonical_url,
        "requisition_id": raw.get("requisition_id"),
        "location": location,
        "work_mode": work_mode,
        "employment_type": emp_type,
        "experience_required": exp_text,
        "experience_min_years": exp_min,
        "experience_max_years": exp_max,
        "salary_range": salary_text,
        "salary_min": sal_min,
        "salary_max": sal_max,
        "salary_currency": sal_currency,
        "job_description": desc,
        "required_skills": req_skills,
        "preferred_skills": pref_skills,
        "posted_at": posted_at,
        "content_hash": content_hash,
        "provenance": dict(raw.get("provenance") or {}),
    }
