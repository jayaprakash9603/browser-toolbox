"""Pure stdlib pre-AI job filtering distinguishing INSUFFICIENT_INFO vs DOES_NOT_MEET."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from app.modules.discovery.domain.normalization import normalize_company_key


@dataclass(frozen=True, slots=True)
class FilterDecision:
    status: str  # MEETS_CRITERIA | DOES_NOT_MEET | INSUFFICIENT_INFO
    reasons: tuple[str, ...]
    matched_rules: tuple[str, ...]
    unknown_fields: tuple[str, ...]

    def to_dict(self) -> dict[str, Any]:
        return {
            "filter_status": self.status,
            "filter_reasons": list(self.reasons),
            "matched_rules": list(self.matched_rules),
            "unknown_fields": list(self.unknown_fields),
        }


def _contains_any(haystack: str, needles: list[str]) -> list[str]:
    low = haystack.lower()
    return [n for n in needles if n.strip() and n.strip().lower() in low]


def evaluate_job_against_profile(
    job: dict[str, Any],
    profile: dict[str, Any],
    strategy: dict[str, Any] | None = None,
    *,
    now: datetime | None = None,
) -> FilterDecision:
    """Deterministically evaluate a normalized job against SearchProfile + KeywordStrategy.

    Never fabricates missing fields and never rejects a job purely because a posting omitted
    optional details like salary or years of experience — those are marked INSUFFICIENT_INFO.
    """
    current_time = now or datetime.now(tz=UTC)
    reasons: list[str] = []
    matched_rules: list[str] = []
    unknown_fields: list[str] = []

    title = str(job.get("job_title") or "")
    company = str(job.get("company_name") or "")
    desc = str(job.get("job_description") or "")
    location = str(job.get("location") or "")
    work_mode = str(job.get("work_mode") or "").lower() or None
    emp_type = str(job.get("employment_type") or "").lower() or None
    skills_text = " ".join(str(s) for s in (job.get("required_skills") or []))
    corpus = f"{title}\n{company}\n{location}\n{skills_text}\n{desc[:4000]}"

    # 1. Excluded companies (hard reject)
    excluded_companies = [
        normalize_company_key(str(c))
        for c in (profile.get("excluded_companies") or [])
        if str(c).strip()
    ]
    job_company_key = normalize_company_key(company)
    if job_company_key and any(ec and ec in job_company_key for ec in excluded_companies):
        reasons.append(f"Excluded company: {company}")

    # 2. Excluded keywords (hard reject when appearing in title or explicit tags)
    excl_kw = list(profile.get("excluded_keywords") or [])
    if strategy:
        excl_kw.extend(list(strategy.get("excluded_keywords") or []))
    title_excl_hits = _contains_any(title, excl_kw)
    if title_excl_hits:
        reasons.append(f"Title contains excluded term(s): {', '.join(title_excl_hits[:4])}")

    # 3. Employment type check
    pref_emp = [
        str(e).strip().lower() for e in (profile.get("employment_types") or []) if str(e).strip()
    ]
    if pref_emp:
        if emp_type is None:
            unknown_fields.append("employment_type")
        elif emp_type in pref_emp:
            matched_rules.append(f"employment_type:{emp_type}")
        else:
            reasons.append(f"Employment type '{emp_type}' not in preferred {pref_emp}")

    # 4. Work mode check
    pref_modes = [
        str(m).strip().lower() for m in (profile.get("work_modes") or []) if str(m).strip()
    ]
    if pref_modes:
        if work_mode is None:
            unknown_fields.append("work_mode")
        elif work_mode in pref_modes:
            matched_rules.append(f"work_mode:{work_mode}")
        else:
            reasons.append(f"Work mode '{work_mode}' differs from preferred {pref_modes}")

    # 5. Location check (remote jobs satisfy location if remote is allowed)
    pref_locs = [
        str(loc).strip().lower()
        for loc in (profile.get("preferred_locations") or [])
        if str(loc).strip()
    ]
    if pref_locs:
        remote_allowed = "remote" in pref_modes or any("remote" in p for p in pref_locs)
        if work_mode == "remote" and remote_allowed:
            matched_rules.append("location:remote_allowed")
        elif not location:
            unknown_fields.append("location")
        else:
            loc_low = location.lower()
            loc_hit = any(p in loc_low or loc_low in p for p in pref_locs if p != "remote")
            if (
                loc_hit
                or ("remote" in loc_low and remote_allowed)
                or "worldwide" in loc_low
                or "anywhere" in loc_low
            ):
                matched_rules.append(f"location:{location}")
            else:
                reasons.append(f"Location '{location}' outside preferred locations")

    # 6. Experience compatibility (tolerant +/- 1.5 yrs, never rejects if job omits experience)
    user_exp = profile.get("experience_years")
    job_exp_min = job.get("experience_min_years")
    job_exp_max = job.get("experience_max_years")
    if isinstance(user_exp, (int, float)):
        if job_exp_min is None and job_exp_max is None:
            unknown_fields.append("experience_required")
        else:
            u_exp = float(user_exp)
            if isinstance(job_exp_min, (int, float)) and u_exp + 2.0 < float(job_exp_min):
                reasons.append(f"Requires {job_exp_min:g}+ yrs experience (profile: {u_exp:g} yrs)")
            elif isinstance(job_exp_max, (int, float)) and u_exp > float(job_exp_max) + 4.0:
                reasons.append(
                    f"Target range capped at {job_exp_max:g} yrs (profile: {u_exp:g} yrs)"
                )
            else:
                matched_rules.append("experience:within_range")

    # 7. Minimum salary check (when both profile min_salary and job salary exist)
    min_salary = profile.get("min_salary")
    pref_curr = str(profile.get("salary_currency") or "").upper() or None
    job_sal_max = job.get("salary_max") or job.get("salary_min")
    job_curr = str(job.get("salary_currency") or "").upper() or None
    if isinstance(min_salary, (int, float)) and min_salary > 0:
        if job_sal_max is None:
            unknown_fields.append("salary")
        elif pref_curr and job_curr and pref_curr != job_curr:
            unknown_fields.append("salary_currency_mismatch")
        elif float(job_sal_max) < float(min_salary) * 0.85:
            reasons.append(f"Listed salary ({job.get('salary_range')}) below minimum target")
        else:
            matched_rules.append("salary:compatible")

    # 8. Posted date recency
    posted_within_days = profile.get("posted_within_days")
    posted_at = job.get("posted_at")
    if isinstance(posted_within_days, int) and posted_within_days > 0:
        if isinstance(posted_at, datetime):
            p_dt = posted_at.astimezone(UTC) if posted_at.tzinfo else posted_at.replace(tzinfo=UTC)
            cutoff = current_time - timedelta(days=posted_within_days)
            if p_dt < cutoff:
                reasons.append(f"Posted more than {posted_within_days} days ago")
            else:
                matched_rules.append("recency:within_window")
        else:
            unknown_fields.append("posted_at")

    # 9. Role/keyword relevance (must match at least one target title or skill when configured)
    target_terms: list[str] = []
    if strategy:
        target_terms.extend(str(x) for x in (strategy.get("primary_titles") or []))
        target_terms.extend(str(x) for x in (strategy.get("alternative_titles") or []))
        target_terms.extend(str(x) for x in (strategy.get("required_skills") or []))
        target_terms.extend(str(x) for x in (strategy.get("preferred_skills") or []))
    target_terms.extend(str(x) for x in (profile.get("target_roles") or []))
    target_terms.extend(str(x) for x in (profile.get("skills") or []))
    clean_targets = [t.strip() for t in target_terms if t.strip()]
    if clean_targets:
        hits = _contains_any(corpus, clean_targets)
        if hits:
            matched_rules.append(f"keywords:{len(hits)}_hits")
        else:
            # Also try token overlap on title words (>= 4 chars)
            target_tokens = {
                tok.lower() for phrase in clean_targets for tok in phrase.split() if len(tok) >= 4
            }
            corpus_low = corpus.lower()
            token_hits = [t for t in target_tokens if t in corpus_low]
            if len(token_hits) >= 2:
                matched_rules.append(f"keyword_tokens:{len(token_hits)}_hits")
            else:
                reasons.append("No overlap with target roles or core skills")

    if reasons:
        return FilterDecision(
            status="DOES_NOT_MEET",
            reasons=tuple(reasons),
            matched_rules=tuple(matched_rules),
            unknown_fields=tuple(unknown_fields),
        )
    if unknown_fields:
        return FilterDecision(
            status="INSUFFICIENT_INFO",
            reasons=tuple(f"Job posting omitted: {f}" for f in unknown_fields),
            matched_rules=tuple(matched_rules),
            unknown_fields=tuple(unknown_fields),
        )
    return FilterDecision(
        status="MEETS_CRITERIA",
        reasons=(),
        matched_rules=tuple(matched_rules),
        unknown_fields=(),
    )
