"""Pure stdlib multi-key deterministic deduplication for discovered job listings."""

from __future__ import annotations

from difflib import SequenceMatcher
from typing import Any

from app.modules.discovery.domain.normalization import normalize_company_key, normalize_job_title


def _location_compatible(loc_a: str | None, loc_b: str | None) -> bool:
    if not loc_a or not loc_b:
        return True
    la, lb = loc_a.strip().lower(), loc_b.strip().lower()
    if la == lb or la in lb or lb in la:
        return True
    if "remote" in la and "remote" in lb:
        return True
    return SequenceMatcher(None, la, lb).ratio() >= 0.78


def is_duplicate_job(a: dict[str, Any], b: dict[str, Any]) -> tuple[bool, str | None]:
    """Return (is_duplicate, reason) using IDs, canonical URL, requisition ID, or fuzzy match."""
    # 1. Same source + source_job_id
    if (
        a.get("source")
        and a.get("source") == b.get("source")
        and a.get("source_job_id")
        and a.get("source_job_id") == b.get("source_job_id")
    ):
        return True, "exact_source_job_id"

    # 2. Same canonical URL
    url_a = str(a.get("canonical_url") or "").strip()
    url_b = str(b.get("canonical_url") or "").strip()
    if url_a and url_b and url_a == url_b:
        return True, "canonical_url"

    comp_a = normalize_company_key(str(a.get("company_name") or ""))
    comp_b = normalize_company_key(str(b.get("company_name") or ""))

    # 3. Same company + requisition ID
    req_a = str(a.get("requisition_id") or "").strip().lower()
    req_b = str(b.get("requisition_id") or "").strip().lower()
    if comp_a and comp_a == comp_b and req_a and req_a == req_b:
        return True, "company_requisition_id"

    # 4. Fuzzy (company, title, location) across sources
    title_a = str(a.get("normalized_title") or normalize_job_title(a.get("job_title")))
    title_b = str(b.get("normalized_title") or normalize_job_title(b.get("job_title")))
    if comp_a and comp_b and title_a and title_b:
        comp_sim = SequenceMatcher(None, comp_a, comp_b).ratio()
        title_sim = SequenceMatcher(None, title_a, title_b).ratio()
        if (
            comp_sim >= 0.88
            and title_sim >= 0.88
            and _location_compatible(a.get("location"), b.get("location"))
        ):
            return True, "fuzzy_company_title_location"

    return False, None


def merge_job_records(primary: dict[str, Any], duplicate: dict[str, Any]) -> dict[str, Any]:
    """Merge duplicate metadata into primary, preferring richer non-empty fields."""
    merged = dict(primary)
    for field in (
        "company_domain",
        "company_logo_url",
        "requisition_id",
        "location",
        "work_mode",
        "employment_type",
        "experience_required",
        "experience_min_years",
        "experience_max_years",
        "salary_range",
        "salary_min",
        "salary_max",
        "salary_currency",
        "posted_at",
    ):
        if merged.get(field) is None and duplicate.get(field) is not None:
            merged[field] = duplicate[field]

    desc_a = str(merged.get("job_description") or "")
    desc_b = str(duplicate.get("job_description") or "")
    if len(desc_b) > len(desc_a):
        merged["job_description"] = desc_b

    skills_a = list(merged.get("required_skills") or [])
    for skill in duplicate.get("required_skills") or []:
        if skill not in skills_a:
            skills_a.append(skill)
    merged["required_skills"] = skills_a[:30]

    prov = dict(merged.get("provenance") or {})
    also_seen = list(prov.get("also_seen_on") or [])
    dup_source = str(duplicate.get("source") or "")
    if dup_source and dup_source != merged.get("source") and dup_source not in also_seen:
        also_seen.append(dup_source)
    if also_seen:
        prov["also_seen_on"] = also_seen
    merged["provenance"] = prov
    return merged


def deduplicate_normalized_jobs(
    jobs: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], int]:
    """Deduplicate a batch of normalized jobs, returning (unique_jobs, duplicates_removed)."""
    unique: list[dict[str, Any]] = []
    removed = 0
    for candidate in jobs:
        matched_idx: int | None = None
        for idx, existing in enumerate(unique):
            dup, _ = is_duplicate_job(existing, candidate)
            if dup:
                matched_idx = idx
                break
        if matched_idx is not None:
            unique[matched_idx] = merge_job_records(unique[matched_idx], candidate)
            removed += 1
        else:
            unique.append(candidate)
    return unique, removed
