"""6-tier email-to-application matching engine (pure domain)."""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import datetime
from typing import Any
from urllib.parse import urlparse

from rapidfuzz import fuzz


@dataclass(frozen=True, slots=True)
class MatchCandidate:
    application_id: str
    score: float
    tier: str
    reason: str


@dataclass(frozen=True, slots=True)
class EmailMatchDecision:
    match_state: str  # matched | needs_review | unmatched
    application_id: str | None
    confidence: float
    tier: str
    reason: str
    candidates: tuple[MatchCandidate, ...] = ()


def _norm(value: str | None) -> str:
    if not value:
        return ""
    text = re.sub(r"[^a-z0-9]+", " ", value.lower()).strip()
    return re.sub(
        r"\b(?:inc|llc|ltd|corp|corporation|technologies|technology|labs|solutions|pvt)\b",
        "",
        text,
    ).strip()


def _url_domain(url: str | None) -> str | None:
    if not url:
        return None
    try:
        host = (urlparse(url).hostname or "").lower()
    except ValueError:
        return None
    if not host:
        return None
    parts = host.split(".")
    if len(parts) > 2 and parts[-2] not in ("co", "com", "org", "net", "gov", "ac"):
        return ".".join(parts[-2:])
    return host


def _days_between(a: datetime | None, b: datetime | None) -> float | None:
    if a is None or b is None:
        return None
    return abs((a.replace(tzinfo=None) - b.replace(tzinfo=None)).total_seconds()) / 86400.0


def match_email_to_applications(
    *,
    company_name: str | None,
    company_domain: str | None,
    job_title: str | None,
    application_id: str | None,
    requisition_id: str | None,
    received_at: datetime | None,
    applications: list[dict[str, Any]],
    rag_boost_ids: dict[str, float] | None = None,
) -> EmailMatchDecision:
    """Match an extracted email against tracked applications using 6 priority tiers."""
    if not applications:
        return EmailMatchDecision(
            match_state="unmatched",
            application_id=None,
            confidence=0.0,
            tier="none",
            reason="No tracked applications available",
        )

    norm_company = _norm(company_name)
    norm_title = _norm(job_title)
    norm_app_id = (application_id or "").strip().lower()
    norm_req_id = (requisition_id or "").strip().lower()
    rag_boosts = rag_boost_ids or {}

    scored: list[MatchCandidate] = []

    for app in applications:
        app_pk = str(app.get("id") or "")
        if not app_pk:
            continue
        ext_app = str(app.get("external_application_id") or "").strip().lower()
        conf_ref = str(app.get("confirmation_reference") or "").strip().lower()
        req = str(app.get("requisition_id") or "").strip().lower()
        app_company = _norm(app.get("company_name"))
        app_title = _norm(app.get("title") or app.get("job_title"))
        app_domain = _url_domain(app.get("job_url")) or _url_domain(app.get("application_url"))

        # Tier 1: Exact external application ID or confirmation reference
        if norm_app_id and norm_app_id in {ext_app, conf_ref} - {""}:
            scored.append(
                MatchCandidate(
                    application_id=app_pk,
                    score=0.99,
                    tier="exact_application_id",
                    reason=f"Exact application/reference ID match ({application_id})",
                )
            )
            continue

        # Tier 2: Exact requisition / job ID
        if norm_req_id and req and norm_req_id == req:
            scored.append(
                MatchCandidate(
                    application_id=app_pk,
                    score=0.96,
                    tier="exact_requisition_id",
                    reason=f"Exact requisition ID match ({requisition_id})",
                )
            )
            continue

        # Tier 3: Exact normalized company + title
        if (
            norm_company
            and app_company
            and norm_company == app_company
            and norm_title
            and app_title
            and norm_title == app_title
        ):
            scored.append(
                MatchCandidate(
                    application_id=app_pk,
                    score=0.94,
                    tier="exact_company_title",
                    reason="Exact company and role title match",
                )
            )
            continue

        # Tier 4: Sender company domain + title similarity
        title_sim = (
            fuzz.token_set_ratio(norm_title, app_title) / 100.0 if norm_title and app_title else 0.0
        )
        company_sim = (
            fuzz.token_set_ratio(norm_company, app_company) / 100.0
            if norm_company and app_company
            else 0.0
        )
        domain_match = bool(company_domain and app_domain and company_domain == app_domain)
        if not domain_match and company_domain and app_company:
            domain_label = company_domain.split(".")[0]
            if len(domain_label) >= 3 and domain_label in app_company.replace(" ", ""):
                domain_match = True

        if domain_match and title_sim >= 0.72:
            score = round(0.84 + 0.10 * title_sim, 3)
            scored.append(
                MatchCandidate(
                    application_id=app_pk,
                    score=min(0.93, score),
                    tier="domain_title",
                    reason="Sender company domain and role title matched",
                )
            )
            continue

        # Tier 5: Company match (exact or domain) + date proximity
        if (company_sim >= 0.88 or domain_match) and (norm_company or domain_match):
            applied_dt = app.get("applied_at") or app.get("created_at")
            days = _days_between(
                received_at, applied_dt if isinstance(applied_dt, datetime) else None
            )
            date_bonus = 0.0
            if days is not None:
                if days <= 14:
                    date_bonus = 0.08
                elif days <= 60:
                    date_bonus = 0.04
                elif days <= 120:
                    date_bonus = 0.0
                else:
                    date_bonus = -0.10
            base = 0.72 + (0.12 * title_sim) + date_bonus
            scored.append(
                MatchCandidate(
                    application_id=app_pk,
                    score=round(max(0.4, min(0.90, base)), 3),
                    tier="company_date",
                    reason="Company and application timeline matched",
                )
            )
            continue

        # Tier 6: Fuzzy company + role + optional RAG boost
        rag_boost = min(0.18, float(rag_boosts.get(app_pk, 0.0)) * 0.18)
        if company_sim >= 0.65 or title_sim >= 0.78 or rag_boost >= 0.08:
            fuzzy_score = 0.55 * company_sim + 0.35 * title_sim + rag_boost
            if fuzzy_score >= 0.52:
                scored.append(
                    MatchCandidate(
                        application_id=app_pk,
                        score=round(min(0.85, fuzzy_score), 3),
                        tier="fuzzy_semantic",
                        reason="Fuzzy company/role or semantic match",
                    )
                )

    if not scored:
        return EmailMatchDecision(
            match_state="unmatched",
            application_id=None,
            confidence=0.0,
            tier="none",
            reason="No matching application found",
        )

    scored.sort(key=lambda c: c.score, reverse=True)
    top = scored[0]
    runner_up = scored[1] if len(scored) > 1 else None

    # Ambiguity guard: two close candidates -> needs human review
    if runner_up is not None and top.score < 0.95 and (top.score - runner_up.score) < 0.06:
        return EmailMatchDecision(
            match_state="needs_review",
            application_id=top.application_id,
            confidence=top.score,
            tier=top.tier,
            reason=(
                "Multiple applications matched with similar confidence; "
                "manual confirmation required"
            ),
            candidates=tuple(scored[:3]),
        )

    if top.score >= 0.72:
        return EmailMatchDecision(
            match_state="matched",
            application_id=top.application_id,
            confidence=top.score,
            tier=top.tier,
            reason=top.reason,
            candidates=tuple(scored[:3]),
        )

    return EmailMatchDecision(
        match_state="needs_review",
        application_id=top.application_id,
        confidence=top.score,
        tier=top.tier,
        reason="Low-confidence match routed to review queue",
        candidates=tuple(scored[:3]),
    )
