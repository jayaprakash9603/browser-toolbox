from app.modules.email.domain.classifier import EMAIL_TYPE_TO_STATUS, classify_job_email
from app.modules.job_assistant.domain.gmail_verify import html_to_text, targeted_gmail_query
from app.modules.job_assistant.domain.detection import EMAIL_TYPE_TO_DETAIL, kanban_for_detail_status


def _classify(subject: str, body: str):
    return classify_job_email(
        subject=subject,
        snippet=body[:120],
        body_text=body,
        sender_email="recruiting@acme.com",
        sender_name="Acme Recruiting",
    )


def test_under_review_and_on_hold_are_classified() -> None:
    review = _classify("Update on your application", "Your application is currently under review for Backend Engineer.")
    assert review.email_type == "application_under_review"
    hold = _classify("Role update", "This application is on hold while we finalize the Backend Engineer requisition.")
    assert hold.email_type == "on_hold"


def test_detail_status_maps_onto_kanban_without_dropping_columns() -> None:
    assert kanban_for_detail_status("ASSESSMENT_INVITATION", "applied") == "assessment"
    assert kanban_for_detail_status("INTERVIEW_SCHEDULED", "applied") == "interview_scheduled"
    assert kanban_for_detail_status("OFFER_RECEIVED", "applied") == "offer"
    assert EMAIL_TYPE_TO_DETAIL["application_confirmation"] == "APPLICATION_RECEIVED"
    assert EMAIL_TYPE_TO_STATUS["application_under_review"] == "confirmed"


def test_html_sanitizer_strips_markup() -> None:
    text = html_to_text("<html><script>alert(1)</script><p>Thanks for applying</p></html>")
    assert "script" not in text.lower()
    assert "Thanks for applying" in text
    query = targeted_gmail_query(company_name="Acme", job_title="Staff Engineer")
    assert "Acme" in query
    assert "newer_than:" in query
