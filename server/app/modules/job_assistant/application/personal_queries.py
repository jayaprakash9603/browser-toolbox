"""Live, user-scoped Job Assistant SQL query handlers exposed to ChatService as chat tools."""

from __future__ import annotations

from collections import Counter
from datetime import datetime
from typing import Any

from app.core.ports import UowFactory
from app.core.query import CollectionQuery
from app.modules.job_assistant.api import JA_REPO

_STATUS_ALIASES: dict[str, tuple[str, ...]] = {
    "rejected": ("rejected",),
    "rejection": ("rejected",),
    "rejections": ("rejected",),
    "offer": ("offer", "accepted"),
    "offers": ("offer", "accepted"),
    "accepted": ("accepted",),
    "interview": ("interview_scheduled", "interviewing"),
    "interviews": ("interview_scheduled", "interviewing"),
    "interviewing": ("interview_scheduled", "interviewing"),
    "waiting": ("applied", "confirmed"),
    "pending": ("applied", "confirmed", "screening", "assessment"),
    "response": ("applied", "confirmed"),
    "unanswered": ("applied", "confirmed"),
    "applied": ("applied", "confirmed"),
    "confirmed": ("confirmed",),
    "saved": ("saved",),
    "wishlist": ("saved",),
    "screening": ("screening",),
    "assessment": ("assessment",),
    "ghosted": ("ghosted",),
    "withdrawn": ("withdrawn",),
}

_STOPWORDS = frozenset(
    {
        "a",
        "an",
        "and",
        "any",
        "about",
        "all",
        "am",
        "applied",
        "application",
        "applications",
        "are",
        "at",
        "been",
        "companies",
        "company",
        "confirmation",
        "did",
        "do",
        "email",
        "emails",
        "for",
        "from",
        "get",
        "got",
        "has",
        "have",
        "how",
        "i",
        "in",
        "interview",
        "interviews",
        "is",
        "job",
        "jobs",
        "list",
        "many",
        "me",
        "my",
        "of",
        "on",
        "or",
        "pending",
        "received",
        "rejected",
        "rejection",
        "rejections",
        "response",
        "role",
        "roles",
        "show",
        "so",
        "status",
        "still",
        "tell",
        "that",
        "the",
        "to",
        "waiting",
        "what",
        "which",
        "with",
    }
)


def _list_query(resource: str, limit: int = 200) -> CollectionQuery:
    return CollectionQuery(resource=resource, filters=(), sort=(), limit=limit)


def _fmt_dt(value: Any) -> str:
    if value is None:
        return "n/a"
    if isinstance(value, datetime):
        return value.strftime("%Y-%m-%d")
    text = str(value)
    return text[:10] if len(text) >= 10 else text


def _clean_company(app: dict[str, Any]) -> str:
    return str(app.get("company_name") or "Unknown company").strip() or "Unknown company"


def _clean_title(app: dict[str, Any]) -> str:
    return str(app.get("title") or "Untitled role").strip() or "Untitled role"


def _extract_query_terms(text: str) -> list[str]:
    tokens = [
        "".join(ch for ch in raw if ch.isalnum() or ch in ("-", "+", ".", "#")).lower()
        for raw in text.split()
    ]
    return [tok for tok in tokens if len(tok) >= 2 and tok not in _STOPWORDS]


class JobAssistantPersonalQueries:
    """Executes read-only personal Job Assistant queries strictly scoped to `user_id`."""

    def __init__(self, uow: UowFactory) -> None:
        self._uow = uow

    async def applications_summary(self, user_id: str, _args: dict[str, Any]) -> str:
        async with self._uow() as work:
            repo = work.repo(JA_REPO)
            summary = await repo.analytics_summary(user_id)
            apps = await repo.list_applications_enriched(user_id, limit=200)
            companies_page = await repo.list_resource(
                user_id, "companies", _list_query("companies", 200)
            )
            await work.commit()

        kpis = summary.get("kpis") or {}
        by_status = summary.get("by_status") or {}
        by_portal = summary.get("by_portal") or {}
        total = int(kpis.get("applications_total", len(apps)))

        if total == 0:
            saved_companies = [str(c.get("name")) for c in companies_page.items if c.get("name")]
            lines = [
                "### Personal Job Applications Summary",
                "- Total applications: 0",
                "- No applications are currently recorded in your Job Assistant database.",
            ]
            if saved_companies:
                lines.append(
                    f"- Saved companies without applications ({len(saved_companies)}): "
                    + ", ".join(saved_companies[:25])
                )
            return "\n".join(lines)

        company_counts: Counter[str] = Counter()
        for app in apps:
            company_counts[_clean_company(app)] += 1

        lines = [
            "### Personal Job Applications Summary",
            f"- Total applications: {total}",
            f"- Active applications: {kpis.get('applications_active', 0)}",
            f"- Applied this month: {kpis.get('applications_this_month', 0)}",
            f"- Confirmed applications: {kpis.get('confirmed_applications', 0)}",
            f"- Interviews scheduled: {kpis.get('interviews_scheduled', 0)}",
            f"- Offers: {kpis.get('offers', 0)}",
            f"- Rejections: {kpis.get('rejections', 0)}",
            f"- Waiting for response (applied/confirmed): {kpis.get('pending_responses', 0)}",
        ]
        response_rate = kpis.get("response_rate")
        if response_rate is not None:
            lines.append(f"- Response rate: {response_rate}%")

        if by_status:
            breakdown = ", ".join(
                f"{status}: {count}" for status, count in sorted(by_status.items())
            )
            lines.append(f"- Status breakdown: {breakdown}")

        if by_portal:
            portals = ", ".join(
                f"{portal}: {count}"
                for portal, count in sorted(by_portal.items(), key=lambda x: -x[1])
            )
            lines.append(f"- By portal: {portals}")

        if company_counts:
            companies_fmt = ", ".join(
                f"{name} ({count})" if count > 1 else name
                for name, count in company_counts.most_common(40)
            )
            lines.append(f"- Companies applied to ({len(company_counts)} unique): {companies_fmt}")

        lines.append("- Recent applications:")
        for app in apps[:12]:
            company = _clean_company(app)
            title = _clean_title(app)
            status = str(app.get("status") or "unknown")
            applied = _fmt_dt(app.get("applied_at") or app.get("created_at"))
            portal = str(app.get("portal_name") or app.get("source") or "Manual")
            email_conf = str(app.get("email_confirmation_status") or "unconfirmed")
            lines.append(
                f"  - {company} — {title} | status: {status} | applied: {applied} "
                f"| portal: {portal} | email_confirmation: {email_conf}"
            )
        return "\n".join(lines)

    async def search_applications(self, user_id: str, args: dict[str, Any]) -> str:
        raw_query = str(args.get("query") or "").strip()
        company_filter = str(args.get("company") or "").strip().lower()
        status_arg = str(args.get("status") or "").strip().lower()

        async with self._uow() as work:
            apps = await work.repo(JA_REPO).list_applications_enriched(user_id, limit=200)
            await work.commit()

        if not apps:
            return (
                "### Personal Application Search\n"
                "- 0 applications exist in your Job Assistant database."
            )

        target_statuses: set[str] = set()
        if status_arg:
            target_statuses.update(_STATUS_ALIASES.get(status_arg, (status_arg,)))
        else:
            for token in raw_query.lower().replace("?", " ").replace(",", " ").split():
                clean = token.strip(".!?:;\"'")
                if clean in _STATUS_ALIASES:
                    target_statuses.update(_STATUS_ALIASES[clean])

        terms = [company_filter] if company_filter else _extract_query_terms(raw_query)
        # Drop pure status alias words from free-text terms so status queries filter cleanly.
        terms = [t for t in terms if t not in _STATUS_ALIASES]

        matched: list[dict[str, Any]] = []
        for app in apps:
            status = str(app.get("status") or "").lower()
            if target_statuses and status not in target_statuses:
                continue
            if terms:
                haystack = " ".join(
                    str(app.get(key) or "")
                    for key in (
                        "company_name",
                        "title",
                        "portal_name",
                        "source",
                        "job_location",
                        "notes",
                        "job_summary",
                    )
                ).lower()
                if not any(term in haystack for term in terms):
                    continue
            matched.append(app)

        lines = ["### Personal Application Search"]
        filters_desc: list[str] = []
        if target_statuses:
            filters_desc.append("status in {" + ", ".join(sorted(target_statuses)) + "}")
        if terms:
            filters_desc.append("terms: " + ", ".join(terms))
        if filters_desc:
            lines.append("- Filters: " + "; ".join(filters_desc))
        lines.append(f"- Matches found: {len(matched)} (out of {len(apps)} total applications)")

        if not matched:
            known_companies = sorted({_clean_company(a) for a in apps})[:20]
            lines.append("- No matching applications found in your Job Assistant database.")
            if known_companies:
                lines.append("- Companies currently tracked: " + ", ".join(known_companies))
            return "\n".join(lines)

        for app in matched[:25]:
            company = _clean_company(app)
            title = _clean_title(app)
            status = str(app.get("status") or "unknown")
            applied = _fmt_dt(app.get("applied_at") or app.get("created_at"))
            email_conf = str(app.get("email_confirmation_status") or "unconfirmed")
            location = str(app.get("job_location") or "").strip()
            salary = str(app.get("salary_range") or "").strip()
            extras = [
                f"status: {status}",
                f"applied: {applied}",
                f"email_confirmation: {email_conf}",
            ]
            if location:
                extras.append(f"location: {location}")
            if salary:
                extras.append(f"salary: {salary}")
            lines.append(f"- {company} — {title} | " + " | ".join(extras))
        return "\n".join(lines)

    async def interviews_overview(self, user_id: str, _args: dict[str, Any]) -> str:
        async with self._uow() as work:
            repo = work.repo(JA_REPO)
            interviews_page = await repo.list_resource(
                user_id, "interviews", _list_query("interviews", 100)
            )
            apps = await repo.list_applications_enriched(user_id, limit=200)
            await work.commit()

        apps_by_id = {str(a.get("id")): a for a in apps if a.get("id")}
        interviews = list(interviews_page.items)
        interview_stage_apps = [
            a for a in apps if str(a.get("status") or "") in ("interview_scheduled", "interviewing")
        ]

        lines = [
            "### Personal Interviews Overview",
            f"- Recorded interview rounds: {len(interviews)}",
            f"- Applications in interview stage: {len(interview_stage_apps)}",
        ]
        if not interviews and not interview_stage_apps:
            lines.append("- No interviews are currently scheduled or recorded.")
            return "\n".join(lines)

        if interviews:
            lines.append("- Interview schedule & history:")
            for iv in interviews[:20]:
                app = apps_by_id.get(str(iv.get("application_id") or ""))
                company = _clean_company(app) if app else "Unknown company"
                title = _clean_title(app) if app else "Unknown role"
                kind = str(iv.get("kind") or "interview")
                when = _fmt_dt(iv.get("scheduled_at"))
                outcome = str(iv.get("outcome") or "pending")
                location = str(iv.get("location") or "").strip()
                detail = (
                    f"  - {company} — {title} | round: {kind} | date: {when} | outcome: {outcome}"
                )
                if location:
                    detail += f" | location: {location}"
                lines.append(detail)

        linked_app_ids = {str(iv.get("application_id") or "") for iv in interviews}
        unlinked = [a for a in interview_stage_apps if str(a.get("id") or "") not in linked_app_ids]
        if unlinked:
            lines.append("- Applications in interview stage without a scheduled round row:")
            for app in unlinked[:15]:
                lines.append(
                    f"  - {_clean_company(app)} — {_clean_title(app)} | status: {app.get('status')}"
                )
        return "\n".join(lines)

    async def skills_analytics(self, user_id: str, _args: dict[str, Any]) -> str:
        async with self._uow() as work:
            repo = work.repo(JA_REPO)
            apps = await repo.list_applications_enriched(user_id, limit=200)
            jobs_page = await repo.list_jobs(user_id, _list_query("jobs", 200))
            profile = await repo.get_full_profile(user_id)
            await work.commit()

        skill_counts: Counter[str] = Counter()
        display_name: dict[str, str] = {}

        def _count_list(items: Any) -> None:
            if not isinstance(items, list):
                return
            for raw in items:
                label = str(raw).strip()
                if not label:
                    continue
                key = label.lower()
                display_name.setdefault(key, label)
                skill_counts[key] += 1

        seen_job_ids: set[str] = set()
        for app in apps:
            job_id = str(app.get("job_id") or "")
            if job_id:
                seen_job_ids.add(job_id)
            _count_list(app.get("required_skills"))
            _count_list(app.get("preferred_skills"))

        for job in jobs_page.items:
            if str(job.get("id") or "") in seen_job_ids:
                continue
            _count_list(job.get("required_skills"))
            _count_list(job.get("preferred_skills"))
            _count_list(job.get("technical_skills"))

        raw_profile_skills = profile.get("skills") or []
        profile_skills: list[str] = []
        profile_skill_keys: set[str] = set()
        for entry in raw_profile_skills:
            name = (
                str(entry.get("name") or "").strip()
                if isinstance(entry, dict)
                else str(entry).strip()
            )
            if name:
                profile_skills.append(name)
                profile_skill_keys.add(name.lower())

        lines = [
            "### Personal Skills Analytics",
            f"- Applications analyzed: {len(apps)} | Saved jobs analyzed: {len(jobs_page.items)}",
        ]
        if skill_counts:
            top_skills = ", ".join(
                f"{display_name[k]} ({count})" for k, count in skill_counts.most_common(20)
            )
            lines.append(f"- Most frequent skills across your jobs: {top_skills}")
        else:
            lines.append(
                "- No structured skills have been extracted from your jobs yet "
                "(analyze saved jobs with Job Assistant AI to populate required_skills)."
            )

        if profile_skills:
            lines.append(
                f"- Skills on your Job Assistant profile: {', '.join(profile_skills[:30])}"
            )
        else:
            lines.append("- Your Job Assistant profile does not list any skills yet.")

        missing = [
            f"{display_name[k]} ({count})"
            for k, count in skill_counts.most_common(25)
            if k not in profile_skill_keys
        ][:12]
        if missing:
            lines.append(
                "- Frequently requested job skills not yet on your profile: " + ", ".join(missing)
            )
        return "\n".join(lines)

    async def reminders_and_followups(self, user_id: str, _args: dict[str, Any]) -> str:
        async with self._uow() as work:
            repo = work.repo(JA_REPO)
            reminders_page = await repo.list_resource(
                user_id, "reminders", _list_query("reminders", 100)
            )
            summary = await repo.analytics_summary(user_id)
            apps = await repo.list_applications_enriched(user_id, limit=200)
            await work.commit()

        apps_by_id = {str(a.get("id")): a for a in apps if a.get("id")}
        reminders = list(reminders_page.items)
        pending_reminders = [r for r in reminders if not r.get("completed_at")]
        waiting_apps = [a for a in apps if str(a.get("status") or "") in ("applied", "confirmed")]
        confirmed_by_email = [
            a
            for a in apps
            if str(a.get("email_confirmation_status") or "").lower() == "confirmed"
            or str(a.get("status") or "").lower() == "confirmed"
        ]
        unconfirmed_apps = [
            a
            for a in apps
            if str(a.get("status") or "").lower() == "applied"
            and str(a.get("email_confirmation_status") or "").lower() != "confirmed"
        ]
        recent_events = summary.get("recent_events") or []
        email_events = [
            ev
            for ev in recent_events
            if "email" in str(ev.get("kind") or "").lower()
            or "email" in str(ev.get("actor") or "").lower()
        ]

        lines = [
            "### Personal Reminders, Follow-ups & Confirmation Status",
            f"- Open reminders: {len(pending_reminders)} (total reminders: {len(reminders)})",
            f"- Pending capture reviews: {summary.get('pending_reviews', 0)}",
            f"- Pending assessments: {len(summary.get('pending_assessments') or [])}",
            f"- Applications waiting for response: {len(waiting_apps)}",
            (
                f"- Applications marked email-confirmed: {len(confirmed_by_email)} "
                f"| applied without confirmation yet: {len(unconfirmed_apps)}"
            ),
            f"- Recent email-sourced application events: {len(email_events)}",
        ]

        if pending_reminders:
            lines.append("- Open reminders:")
            for rem in pending_reminders[:15]:
                app = apps_by_id.get(str(rem.get("application_id") or ""))
                ctx = f" ({_clean_company(app)} — {_clean_title(app)})" if app else ""
                lines.append(
                    f"  - {rem.get('title') or 'Reminder'}{ctx} | due: {_fmt_dt(rem.get('due_at'))}"
                )

        if waiting_apps:
            lines.append("- Applications waiting for response:")
            for app in waiting_apps[:15]:
                company = _clean_company(app)
                title = _clean_title(app)
                applied = _fmt_dt(app.get("applied_at") or app.get("created_at"))
                email_conf = app.get("email_confirmation_status") or "unconfirmed"
                lines.append(
                    f"  - {company} — {title} | status: {app.get('status')} "
                    f"| applied: {applied} | email_confirmation: {email_conf}"
                )

        if not email_events and not confirmed_by_email:
            lines.append(
                "- Note: No email confirmation records exist yet in your Job Assistant database. "
                "Live mailbox polling requires connecting an email account and running email sync."
            )
        return "\n".join(lines)
