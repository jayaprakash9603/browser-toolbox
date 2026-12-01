"""Contextual job-application email classifier & structured extractor (pure domain)."""

from __future__ import annotations

import re
from dataclasses import dataclass

EMAIL_TYPES: tuple[str, ...] = (
    "application_confirmation",
    "application_under_review",
    "rejection",
    "interview_invitation",
    "interview_rescheduled",
    "interview_cancelled",
    "interview_completed",
    "assessment_received",
    "assessment_completed",
    "offer_received",
    "offer_accepted",
    "offer_declined",
    "recruiter_info_request",
    "on_hold",
    "withdrawn",
    "position_closed",
    "job_cancelled",
    "marketing_or_unrelated",
)

EMAIL_TYPE_TO_STATUS: dict[str, str | None] = {
    "application_confirmation": "confirmed",
    "application_under_review": "confirmed",
    "rejection": "rejected",
    "interview_invitation": "interview_scheduled",
    "interview_rescheduled": "interview_scheduled",
    # A cancelled interview is not a progress step. Leave the status to a person to decide.
    "interview_cancelled": None,
    "interview_completed": "interviewing",
    "assessment_received": "assessment",
    "assessment_completed": "assessment",
    "offer_received": "offer",
    "offer_accepted": "accepted",
    "offer_declined": "withdrawn",
    "recruiter_info_request": None,
    "on_hold": "confirmed",
    "withdrawn": "withdrawn",
    "position_closed": "withdrawn",
    "job_cancelled": "withdrawn",
    "marketing_or_unrelated": None,
}

GENERIC_EMAIL_DOMAINS: frozenset[str] = frozenset(
    {
        "gmail.com",
        "googlemail.com",
        "outlook.com",
        "hotmail.com",
        "live.com",
        "yahoo.com",
        "icloud.com",
        "me.com",
        "proton.me",
        "protonmail.com",
        "greenhouse.io",
        "greenhouse-mail.io",
        "lever.co",
        "hire.lever.co",
        "ashbyhq.com",
        "myworkday.com",
        "workday.com",
        "icims.com",
        "smartrecruiters.com",
        "jobvite.com",
        "bamboohr.com",
        "breezy.hr",
        "workablemail.com",
        "workable.com",
        "linkedin.com",
        "indeed.com",
        "indeedemail.com",
        "naukri.com",
        "wellfound.com",
        "ziprecruiter.com",
        "glassdoor.com",
        "monster.com",
        "taleo.net",
        "successfactors.com",
        "rippling.com",
        "recruitee.com",
        "jazzhr.com",
        "hackerrank.com",
        "codility.com",
        "codesignal.com",
        "karat.io",
        "hirevue.com",
        "calendly.com",
    }
)

_MARKETING_PATTERNS = (
    re.compile(r"\b(?:new\s+jobs?\s+(?:matching|for\s+you)|jobs?\s+you\s+might\s+like)\b", re.I),
    re.compile(r"\b(?:weekly|daily)\s+job\s+(?:alert|digest|recommendations?)\b", re.I),
    re.compile(r"\b(?:top\s+\d+\s+jobs?|recommended\s+jobs?\s+for\s+you)\b", re.I),
    re.compile(r"\b(?:job\s+alert|career\s+newsletter|hiring\s+trends)\b", re.I),
)

_FALSE_REJECTION_PATTERNS = (
    re.compile(
        r"\b(?:unfortunately|regret|sorry)\b[^.!\n]{0,80}\b(?:reschedul|delay|postpon|technical\s+issue|calendar|time\s+slot|inconvenience|meeting|conflict)\b",
        re.I,
    ),
    re.compile(
        r"\b(?:unable\s+to\s+make|cannot\s+attend)\b[^.!\n]{0,60}\b(?:original|scheduled)\s+(?:time|slot|call|interview)\b",
        re.I,
    ),
)

_REJECTION_PATTERNS = (
    re.compile(
        r"\b(?:decided\s+not\s+to\s+(?:move|proceed)\s+forward|not\s+(?:moving|proceeding)\s+forward\s+with\s+your\s+application)\b",
        re.I,
    ),
    re.compile(
        r"\b(?:will\s+not\s+be\s+(?:moving|proceeding)\s+forward|pursuing\s+other\s+candidates|selected\s+another\s+candidate)\b",
        re.I,
    ),
    re.compile(
        r"\b(?:position\s+has\s+been\s+filled|role\s+has\s+been\s+(?:filled|closed)|no\s+longer\s+considering\s+your\s+application)\b",
        re.I,
    ),
    re.compile(
        r"\b(?:regret\s+to\s+inform\s+you|application\s+was\s+not\s+selected|unsuccessful\s+at\s+this\s+time)\b",
        re.I,
    ),
    re.compile(
        r"\b(?:after\s+careful\s+(?:review|consideration)[^.!\n]{0,120}(?:not\s+be\s+moving|unable\s+to\s+offer|other\s+candidates))\b",
        re.I,
    ),
)

_OFFER_RECEIVED_PATTERNS = (
    re.compile(
        r"\b(?:pleased|excited|thrilled|delighted)\s+to\s+(?:extend|offer)\s+(?:you\s+)?(?:an?\s+)?(?:formal\s+)?(?:job\s+)?offer\b",
        re.I,
    ),
    re.compile(r"\b(?:formal\s+offer\s+letter|offer\s+of\s+employment|job\s+offer\s+from)\b", re.I),
    re.compile(r"\b(?:compensation\s+package|review\s+and\s+sign\s+your\s+offer)\b", re.I),
    # "We are pleased to offer you the position of ..." (offer phrased with the verb directly)
    re.compile(
        r"\b(?:pleased|excited|thrilled|delighted|happy)\s+to\s+offer\s+you\s+(?:the|a|an)\s+(?:position|role|job)\b",
        re.I,
    ),
)

_OFFER_ACCEPTED_PATTERNS = (
    re.compile(
        r"\b(?:welcome\s+to\s+the\s+team|offer\s+(?:has\s+been\s+)?accepted|signed\s+offer\s+letter\s+received|thank\s+you\s+for\s+accepting\s+(?:our|the)\s+offer)\b",
        re.I,
    ),
)

_OFFER_DECLINED_PATTERNS = (
    re.compile(r"\b(?:declined?\s+(?:our|the)\s+offer|withdrawn?\s+your\s+application)\b", re.I),
)

_INTERVIEW_CANCELLED_PATTERNS = (
    re.compile(r"\b(?:interview\s+(?:has\s+been\s+)?cancell?ed|cancel\s+our\s+interview)\b", re.I),
)

_INTERVIEW_RESCHEDULED_PATTERNS = (
    re.compile(
        r"\b(?:reschedul(?:e|ed|ing)\s+(?:your|our|the)\s+(?:interview|call|chat)|(?:your|our|the)\s+(?:interview|call|chat)\s+(?:has\s+been|was|is)\s+reschedul(?:ed|e)|updated\s+interview\s+(?:time|invitation))\b",
        re.I,
    ),
)

_INTERVIEW_INVITE_PATTERNS = (
    re.compile(
        r"\b(?:invite\s+you\s+to\s+(?:an?\s+)?(?:interview|phone\s+screen|technical\s+screen|onsite)|schedule\s+(?:your|an?)\s+(?:interview|intro\s+call|recruiter\s+call))\b",
        re.I,
    ),
    re.compile(
        r"\b(?:interview\s+(?:invitation|confirmation|scheduled|details)|phone\s+screen\s+with|technical\s+interview|panel\s+interview|final\s+round)\b",
        re.I,
    ),
    re.compile(
        r"\b(?:select\s+a\s+time\s+(?:for|to)\s+(?:your\s+)?(?:interview|chat|call)|calendly\.com/|goodtime\.io/|modernloop\.io/)\b",
        re.I,
    ),
)

_ASSESSMENT_COMPLETED_PATTERNS = (
    re.compile(
        r"\b(?:assessment\s+(?:completed|submitted|received)|thank\s+you\s+for\s+completing\s+(?:the|your)\s+(?:coding|online|technical)\s+(?:test|assessment|challenge))\b",
        re.I,
    ),
)

_ASSESSMENT_RECEIVED_PATTERNS = (
    re.compile(
        r"\b(?:coding\s+(?:challenge|test|assessment)|online\s+assessment|technical\s+(?:assessment|assignment|test)|take[\s-]?home\s+(?:assignment|exercise|project))\b",
        re.I,
    ),
    re.compile(r"\b(?:hackerrank|codility|codesignal|coderpad|karat|hirevue|testgorilla)\b", re.I),
)

_CONFIRMATION_PATTERNS = (
    re.compile(
        r"\b(?:thank\s+you\s+for\s+(?:applying|your\s+application|submitting\s+your\s+application)|thanks\s+for\s+applying)\b",
        re.I,
    ),
    re.compile(
        r"\b(?:application\s+(?:has\s+been\s+)?(?:received|submitted|confirmed)|we(?:\s+have|'ve)\s+received\s+your\s+application)\b",
        re.I,
    ),
    re.compile(r"\b(?:your\s+application\s+to\s+.{2,60}\s+was\s+sent)\b", re.I),
)

_RECRUITER_INFO_PATTERNS = (
    re.compile(
        r"\b(?:additional\s+information|could\s+you\s+(?:please\s+)?(?:share|confirm|provide)|salary\s+expectations|notice\s+period|work\s+authorization|availability\s+for\s+a\s+quick\s+call)\b",
        re.I,
    ),
)

_UNDER_REVIEW_PATTERNS = (
    re.compile(
        r"\b(?:application\s+is\s+(?:under|being)\s+review|currently\s+under\s+review)\b",
        re.I,
    ),
)
_INTERVIEW_COMPLETED_PATTERNS = (
    re.compile(
        r"\b(?:thank\s+you\s+for\s+(?:attending|taking\s+the\s+time)|"
        r"interview\s+(?:is\s+)?complete)\b",
        re.I,
    ),
)
_ON_HOLD_PATTERNS = (
    re.compile(
        r"\b(?:application\s+(?:is\s+|has\s+been\s+)?(?:on\s+hold|paused)|"
        r"role\s+is\s+on\s+hold)\b",
        re.I,
    ),
)
_WITHDRAWN_PATTERNS = (
    re.compile(
        r"\b(?:you\s+(?:have\s+)?withdrawn\s+your\s+application|"
        r"application\s+has\s+been\s+withdrawn)\b",
        re.I,
    ),
)
_POSITION_CLOSED_PATTERNS = (
    re.compile(
        r"\b(?:position\s+has\s+been\s+closed|"
        r"no\s+longer\s+hiring\s+for\s+this\s+(?:role|position))\b",
        re.I,
    ),
)
_JOB_CANCELLED_PATTERNS = (
    re.compile(r"\b(?:(?:job|role|requisition)\s+has\s+been\s+cancell?ed)\b", re.I),
)

_APP_ID_RE = re.compile(
    r"\b(?:application|confirmation|reference|ref|submission)\s*(?:id|number|no\.?|code|#)\s*[:#-]?\s*([A-Z0-9][A-Z0-9_-]{3,28})\b",
    re.I,
)
_REQ_ID_RE = re.compile(
    r"\b(?:requisition|req|job)\s*(?:id|number|no\.?|code|#)\s*[:#-]?\s*([A-Z0-9][A-Z0-9_-]{2,24})\b",
    re.I,
)
_MEETING_LINK_RE = re.compile(
    r"https?://(?:[\w-]+\.)?(?:zoom\.us|meet\.google\.com|teams\.microsoft\.com|webex\.com|chime\.aws|calendly\.com|hackerrank\.com|codesignal\.com|codility\.com|coderpad\.io)/[^\s<>\"')]+",
    re.I,
)
_INTERVIEW_DT_RE = re.compile(
    # Month-first ("Dec 8, 2026") or day-first ("8 December 2026"). The day must not run into a year.
    r"\b(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*,?\s+)?(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2}(?!\d)(?:st|nd|rd|th)?|\d{1,2}(?!\d)(?:st|nd|rd|th)?\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*)(?:,?\s+\d{4})?(?:\s+(?:at\s+)?\d{1,2}:\d{2}\s*(?:AM|PM|am|pm)?(?:\s*[A-Z]{2,4})?)?",
    re.I,
)

_SUBJECT_COMPANY_PATTERNS = (
    re.compile(r"\b(?:application\s+(?:to|at|for|with)\s+)([A-Z][A-Za-z0-9&.,' -]{1,50})", re.I),
    re.compile(
        r"\b(?:interview\s+(?:with|at)\s+)([A-Z][A-Za-z0-9&.,' -]{1,50})",
        re.I,
    ),
    re.compile(r"\b(?:offer\s+from\s+)([A-Z][A-Za-z0-9&.,' -]{1,50})", re.I),
    re.compile(r"\b(?:thank\s+you\s+for\s+applying\s+to\s+)([A-Z][A-Za-z0-9&.,' -]{1,50})", re.I),
)

_TITLE_PATTERNS = (
    re.compile(
        r"\b(?:for\s+the\s+|position\s+of\s+|role\s+of\s+|application\s+for\s+)"
        r"([A-Z][A-Za-z0-9/()&.,' -]{3,80}?)"
        r"(?:\s+(?:position|role|at|with|in|\(|-|\.|!|$))",
        re.I,
    ),
    re.compile(r"\b(?:job\s+title|position|role)\s*:\s*([^\n\r|]{3,80})", re.I),
)


@dataclass(frozen=True, slots=True)
class EmailClassification:
    is_job_related: bool
    email_type: str
    suggested_status: str | None
    confidence: float
    company_name: str | None = None
    company_domain: str | None = None
    job_title: str | None = None
    application_id: str | None = None
    requisition_id: str | None = None
    interview_datetime: str | None = None
    meeting_link: str | None = None
    assessment_link: str | None = None
    summary: str | None = None
    reasoning: str | None = None


def extract_sender_domain(sender_email: str | None) -> str | None:
    if not sender_email:
        return None
    match = re.search(r"@([a-z0-9.-]+\.[a-z]{2,})", sender_email.lower())
    if not match:
        return None
    domain = match.group(1).strip(".")
    parts = domain.split(".")
    if len(parts) > 2 and parts[-2] not in ("co", "com", "org", "net", "gov", "ac"):
        domain = ".".join(parts[-2:])
    return domain


def _company_from_domain(domain: str | None) -> str | None:
    if not domain or domain in GENERIC_EMAIL_DOMAINS:
        return None
    label = domain.split(".")[0]
    if len(label) < 2:
        return None
    return label.replace("-", " ").title()


def _clean_extracted(value: str | None, max_len: int = 80) -> str | None:
    if not value:
        return None
    cleaned = re.sub(r"\s+", " ", value).strip(" -\u2013\u2014:|.,!\"'")
    if len(cleaned) < 2:
        return None
    return cleaned[:max_len]


def _extract_entities(
    subject: str,
    body: str,
    sender_name: str | None,
    sender_email: str | None,
) -> dict[str, str | None]:
    combined = f"{subject}\n{body}"
    domain = extract_sender_domain(sender_email)
    company_domain = domain if domain and domain not in GENERIC_EMAIL_DOMAINS else None

    company_name: str | None = None
    for pat in _SUBJECT_COMPANY_PATTERNS:
        m = pat.search(subject) or pat.search(body[:800])
        if m:
            candidate = _clean_extracted(m.group(1), 64)
            if candidate and candidate.lower() not in {"the", "a", "an", "our", "your"}:
                # Trim trailing " - Role" or " for ..."
                candidate = re.split(r"\s+(?:for|regarding|on|via)\s+|\s*[-\u2013|]\s*", candidate)[
                    0
                ]
                company_name = _clean_extracted(candidate, 64)
                if company_name:
                    break

    if not company_name and sender_name:
        cleaned_sender = re.sub(
            r"\b(?:recruiting|careers|talent|hiring|hr|team|no-?reply|notifications?|jobs?)\b",
            "",
            sender_name,
            flags=re.I,
        )
        cleaned_sender = _clean_extracted(cleaned_sender, 64) or ""
        if cleaned_sender and len(cleaned_sender) >= 2 and "@" not in cleaned_sender:
            company_name = cleaned_sender

    if not company_name:
        company_name = _company_from_domain(company_domain)

    job_title: str | None = None
    for pat in _TITLE_PATTERNS:
        m = pat.search(subject) or pat.search(body[:1200])
        if m:
            candidate = _clean_extracted(m.group(1), 90)
            if candidate and len(candidate) >= 3:
                job_title = candidate
                break

    app_match = _APP_ID_RE.search(combined)
    req_match = _REQ_ID_RE.search(combined)
    link_match = _MEETING_LINK_RE.search(combined)
    dt_match = _INTERVIEW_DT_RE.search(body[:1500])

    meeting_link: str | None = None
    assessment_link: str | None = None
    if link_match:
        url = link_match.group(0).rstrip(".,;)")
        if any(k in url.lower() for k in ("hackerrank", "codesignal", "codility", "coderpad")):
            assessment_link = url
        else:
            meeting_link = url

    return {
        "company_name": company_name,
        "company_domain": company_domain,
        "job_title": job_title,
        "application_id": app_match.group(1) if app_match else None,
        "requisition_id": req_match.group(1) if req_match else None,
        "meeting_link": meeting_link,
        "assessment_link": assessment_link,
        "interview_datetime": dt_match.group(0) if dt_match else None,
    }


def classify_job_email(
    *,
    subject: str,
    snippet: str,
    body_text: str | None = None,
    sender_name: str | None = None,
    sender_email: str | None = None,
) -> EmailClassification:
    """Classify an email deterministically with false-rejection and marketing guards."""
    text_body = (body_text or snippet or "").strip()
    combined = f"{subject}\n{snippet}\n{text_body[:3500]}"
    entities = _extract_entities(subject, text_body, sender_name, sender_email)

    # Guard 1: Marketing / job alert digests
    if any(p.search(combined) for p in _MARKETING_PATTERNS) and not any(
        p.search(combined) for p in (_CONFIRMATION_PATTERNS + _INTERVIEW_INVITE_PATTERNS)
    ):
        return EmailClassification(
            is_job_related=False,
            email_type="marketing_or_unrelated",
            suggested_status=None,
            confidence=0.88,
            company_name=entities["company_name"],
            company_domain=entities["company_domain"],
            summary=subject[:220] or "Job alert / marketing message",
            reasoning="Matched job-alert/marketing pattern",
        )

    def _result(email_type: str, confidence: float, reasoning: str) -> EmailClassification:
        # The company alone (often taken from the sender domain) is not a reference to the application or role.
        # A role named in the subject ("Update on your Product Engineer application") also counts.
        # The subject may also name the application with a company ("application at Acme").
        subject_role = re.search(
            r"\b(?:your|the)\s+[A-Za-z][A-Za-z0-9/()&+'-]*(?:\s+[A-Za-z0-9/()&+'-]+){0,5}\s+(?:application|role|position)\b"
            r"|(?i:application|role|position)\s+(?i:at|with|for)\s+[A-Z]",
            subject or "",
            re.I,
        )
        has_reference = bool(subject_role) or any(
            entities[key] for key in ("job_title", "application_id", "requisition_id")
        )
        suggested = EMAIL_TYPE_TO_STATUS.get(email_type)
        if email_type == "rejection" and not has_reference:
            # Phase 9: a rejection must name the role, company or application. Otherwise a person decides.
            suggested = None
            confidence = min(confidence, 0.6)
            reasoning = "Rejection phrasing without a role, company or application reference; needs review"
        return EmailClassification(
            is_job_related=email_type != "marketing_or_unrelated",
            email_type=email_type,
            suggested_status=suggested,
            confidence=confidence,
            company_name=entities["company_name"],
            company_domain=entities["company_domain"],
            job_title=entities["job_title"],
            application_id=entities["application_id"],
            requisition_id=entities["requisition_id"],
            interview_datetime=entities["interview_datetime"],
            meeting_link=entities["meeting_link"],
            assessment_link=entities["assessment_link"],
            summary=(subject or snippet or email_type)[:260],
            reasoning=reasoning,
        )

    # Priority order: Offer -> Interview -> Assessment -> Rejection -> Confirmation -> Recruiter
    if any(p.search(combined) for p in _OFFER_DECLINED_PATTERNS):
        return _result("offer_declined", 0.90, "Matched offer declined / withdrawal phrasing")
    if any(p.search(combined) for p in _OFFER_ACCEPTED_PATTERNS):
        return _result("offer_accepted", 0.90, "Matched offer accepted phrasing")
    if any(p.search(combined) for p in _OFFER_RECEIVED_PATTERNS):
        return _result("offer_received", 0.93, "Matched formal job offer phrasing")

    if any(p.search(combined) for p in _INTERVIEW_CANCELLED_PATTERNS):
        return _result("interview_cancelled", 0.88, "Matched interview cancellation phrasing")
    if any(p.search(combined) for p in _INTERVIEW_RESCHEDULED_PATTERNS):
        return _result("interview_rescheduled", 0.88, "Matched interview reschedule phrasing")

    # False-rejection check BEFORE rejection matching
    has_false_rejection = any(p.search(combined) for p in _FALSE_REJECTION_PATTERNS)

    if any(p.search(combined) for p in _INTERVIEW_INVITE_PATTERNS):
        return _result("interview_invitation", 0.90, "Matched interview invitation phrasing")

    if any(p.search(combined) for p in _ASSESSMENT_COMPLETED_PATTERNS):
        return _result("assessment_completed", 0.86, "Matched assessment completion phrasing")
    if any(p.search(combined) for p in _ASSESSMENT_RECEIVED_PATTERNS):
        return _result("assessment_received", 0.88, "Matched assessment/coding test phrasing")

    if not has_false_rejection and any(p.search(combined) for p in _REJECTION_PATTERNS):
        return _result("rejection", 0.91, "Matched explicit application rejection phrasing")

    if any(p.search(combined) for p in _JOB_CANCELLED_PATTERNS):
        return _result("job_cancelled", 0.88, "Matched job cancelled phrasing")
    if any(p.search(combined) for p in _POSITION_CLOSED_PATTERNS):
        return _result("position_closed", 0.88, "Matched position closed phrasing")
    if any(p.search(combined) for p in _WITHDRAWN_PATTERNS):
        return _result("withdrawn", 0.86, "Matched application withdrawn phrasing")
    if any(p.search(combined) for p in _ON_HOLD_PATTERNS):
        return _result("on_hold", 0.82, "Matched application on-hold phrasing")
    if any(p.search(combined) for p in _INTERVIEW_COMPLETED_PATTERNS):
        return _result("interview_completed", 0.80, "Matched interview completed phrasing")
    if any(p.search(combined) for p in _UNDER_REVIEW_PATTERNS):
        return _result("application_under_review", 0.84, "Matched under-review phrasing")

    if any(p.search(combined) for p in _CONFIRMATION_PATTERNS):
        return _result(
            "application_confirmation", 0.90, "Matched application confirmation phrasing"
        )

    if any(p.search(combined) for p in _RECRUITER_INFO_PATTERNS):
        return _result("recruiter_info_request", 0.72, "Matched recruiter follow-up question")

    return _result("marketing_or_unrelated", 0.35, "No strong job-application email signal")
