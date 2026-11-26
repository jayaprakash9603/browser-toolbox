"""Tests for Job Assistant Profile CRUD, Resume Intelligence, Matching, ATS & Improvements."""

from __future__ import annotations

import asyncio
import io
import zipfile
from typing import Any

import pytest

from app.modules.ai.application.ports import LLMRequest, LLMResponse
from app.modules.ai.application.router import ProviderRouter
from app.modules.ai.domain.messages import ChatMessage
from app.modules.job_assistant.domain.ats import compute_estimated_ats
from app.modules.job_assistant.domain.improvement import (
    apply_approved_suggestions_to_profile,
    build_deterministic_improvements,
    validate_grounded_suggestions,
)
from app.modules.job_assistant.domain.matching import compute_hybrid_match
from tests.support import client, signed_in

BASE = "/api/v1/ja"

SAMPLE_RESUME_TEXT = """
Alex Rivera
alex.rivera@example.com | +1 555-0100 | Bengaluru, India
https://github.com/alexrivera | https://linkedin.com/in/alexrivera

SUMMARY
Senior Backend Engineer with 6 years of experience building Python, FastAPI, PostgreSQL,
Docker, and distributed microservices at scale.

SKILLS
Python, FastAPI, PostgreSQL, Redis, Docker, AWS, Git, REST APIs, System Design, Mentoring

EXPERIENCE
Senior Backend Engineer — Acme Cloud (2021 - Present)
- Designed FastAPI services serving 10M+ requests/day with PostgreSQL and Redis caching.
- Mentored 4 engineers and improved p99 latency by 42%.

EDUCATION
B.Tech in Computer Science — IIT Madras (2018)
""".strip()


def _make_minimal_docx(paragraphs: list[str]) -> bytes:
    """Create a valid minimal DOCX zip archive containing paragraph XML."""
    buf = io.BytesIO()
    body = "".join(f"<w:p><w:r><w:t>{p}</w:t></w:r></w:p>" for p in paragraphs)
    doc_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
        f"<w:body>{body}</w:body></w:document>"
    )
    content_types = (
        '<?xml version="1.0" encoding="UTF-8"?>'
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        '<Default Extension="rels" '
        'ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        '<Default Extension="xml" ContentType="application/xml"/>'
        '<Override PartName="/word/document.xml" '
        'ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
        "</Types>"
    )
    rels = (
        '<?xml version="1.0" encoding="UTF-8"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" '
        'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" '
        'Target="word/document.xml"/>'
        "</Relationships>"
    )
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("[Content_Types].xml", content_types)
        zf.writestr("_rels/.rels", rels)
        zf.writestr("word/document.xml", doc_xml)
    return buf.getvalue()


# --- Pure Domain Unit Tests ---


def test_matching_engine_reweights_unknown_dimensions() -> None:
    resume_profile = {
        "full_name": "Alex Rivera",
        "technical_skills": ["python", "fastapi", "postgresql", "docker"],
        "previous_roles": ["Senior Backend Engineer"],
        "experience_years": 6.0,
        "education": ["B.Tech Computer Science"],
        "location": "Bengaluru",
        "career_summary": "Backend engineer experienced with Python and FastAPI.",
    }
    # Job omits experience and education requirements -> those dimensions become unknown
    job = {
        "job_title": "Senior Backend Engineer",
        "required_skills": ["python", "fastapi", "postgresql", "kubernetes"],
        "preferred_skills": ["docker"],
        "work_mode": "remote",
        "location": "Remote",
        "job_description": "Build scalable Python FastAPI microservices on PostgreSQL and Docker.",
    }
    result = compute_hybrid_match(
        resume_profile=resume_profile,
        resume_raw_text=SAMPLE_RESUME_TEXT,
        job=job,
    )
    assert 0.0 <= result["job_match_score"] <= 100.0
    assert "python" in [s.lower() for s in result["matching_skills"]]
    assert "kubernetes" in [s.lower() for s in result["missing_skills"]]
    # Unknown dimensions should not penalize as 0%; weights must sum to ~1.0
    used_weights = result["weights_used"]
    assert pytest.approx(sum(used_weights.values()), abs=0.05) == 1.0
    assert len(result["evidence_map"]) >= 3


def test_ats_formula_separates_from_match_and_includes_disclaimer() -> None:
    resume_profile = {
        "technical_skills": ["python", "fastapi", "postgresql", "redis"],
        "experience_years": 5.0,
        "education": ["B.Tech Computer Science"],
    }
    job = {
        "job_title": "Backend Engineer",
        "required_skills": ["python", "fastapi", "kubernetes"],
        "preferred_skills": ["redis", "terraform"],
        "experience_min_years": 4.0,
        "job_description": "Looking for Python, FastAPI, Kubernetes.",
    }
    match_res = compute_hybrid_match(
        resume_profile=resume_profile,
        resume_raw_text=SAMPLE_RESUME_TEXT,
        job=job,
    )
    ats = compute_estimated_ats(
        resume_profile=resume_profile,
        resume_raw_text=SAMPLE_RESUME_TEXT,
        readability_report={
            "readability_score": 88.0,
            "formatting_risks": [
                {"code": "tables", "severity": "medium", "message": "Avoid complex layout tables."}
            ],
        },
        job=job,
        match_result=match_res,
    )
    assert 0.0 <= ats["estimated_ats_compatibility"] <= 100.0
    assert ats["required_keyword_coverage"] > 0
    assert ats["preferred_keyword_coverage"] > 0
    assert "disclaimer" in ats
    assert "not an official score" in ats["disclaimer"].lower()
    assert len(ats["formatting_risks"]) == 1


def test_grounding_validator_flags_hallucinated_credentials_as_gap_only() -> None:
    resume_profile = {
        "technical_skills": ["python", "fastapi", "postgresql"],
        "experience_years": 6.0,
        "career_summary": "Built FastAPI services with Python and PostgreSQL.",
    }
    raw_suggestions = [
        {
            "id": "s1",
            "section": "summary",
            "original_text": "Built FastAPI services with Python and PostgreSQL.",
            "suggested_text": (
                "Architected production Python and FastAPI APIs backed by PostgreSQL."
            ),
            "rationale": "Highlight verified backend impact.",
            "evidence_from_resume": "FastAPI services with Python and PostgreSQL",
            "is_gap_only": False,
        },
        {
            "id": "s2",
            "section": "summary",
            "original_text": "Built FastAPI services with Python and PostgreSQL.",
            "suggested_text": (
                "PhD in Computer Science with AWS Certified Solutions Architect "
                "and 15 years of experience."
            ),
            "rationale": "Inflate credentials.",
            "evidence_from_resume": "",
            "is_gap_only": False,
        },
    ]
    validated = validate_grounded_suggestions(
        raw_suggestions,
        resume_raw_text=SAMPLE_RESUME_TEXT,
        resume_profile=resume_profile,
    )
    by_id = {s["id"]: s for s in validated}
    assert by_id["s1"]["is_gap_only"] is False
    # s2 injects unverified degree/cert/inflated years -> downgraded to gap-only!
    assert by_id["s2"]["is_gap_only"] is True

    # Deterministic fallback + apply preserves original dict
    job = {"job_title": "Python Engineer", "required_skills": ["python", "fastapi", "kubernetes"]}
    match_res = compute_hybrid_match(
        resume_profile=resume_profile,
        resume_raw_text=SAMPLE_RESUME_TEXT,
        job=job,
    )
    ats_res = compute_estimated_ats(
        resume_profile=resume_profile,
        resume_raw_text=SAMPLE_RESUME_TEXT,
        readability_report={"readability_score": 90.0, "formatting_risks": []},
        job=job,
        match_result=match_res,
    )
    deterministic = build_deterministic_improvements(
        resume_profile=resume_profile,
        resume_raw_text=SAMPLE_RESUME_TEXT,
        job=job,
        match_result=match_res,
        ats_result=ats_res,
    )
    assert len(deterministic) >= 1
    original_copy = dict(resume_profile)
    new_profile, _ = apply_approved_suggestions_to_profile(
        resume_profile, SAMPLE_RESUME_TEXT, [by_id["s1"]]
    )
    assert resume_profile == original_copy
    assert "Architected production Python" in str(new_profile.get("career_summary"))


@pytest.mark.asyncio
async def test_llm_router_semaphore_bounds_concurrency() -> None:
    active = 0
    peak = 0

    class _SlowFakeLlm:
        async def complete(self, request: LLMRequest) -> LLMResponse:
            nonlocal active, peak
            active += 1
            peak = max(peak, active)
            await asyncio.sleep(0.03)
            active -= 1
            return LLMResponse(content="ok", model="fake", prompt_tokens=1, completion_tokens=1)

        async def stream(self, request: LLMRequest) -> Any:  # pragma: no cover
            yield "ok"

    router = ProviderRouter(
        provider="ollama",
        llm=_SlowFakeLlm(),
        failure_threshold=5,
        recovery_s=30.0,
        max_concurrency=2,
    )
    req = LLMRequest(messages=[ChatMessage(role="user", content="hi")])
    await asyncio.gather(*(router.complete(req) for _ in range(6)))
    assert peak == 2


# --- HTTP Integration & Security Isolation Tests ---


def test_profile_crud_resume_upload_match_ats_improve_export_and_isolation() -> None:
    with client({"job_assistant": {"enabled": True}}) as api:
        alice = signed_in(api, email="alice.resume@example.com")
        bob = signed_in(api, email="bob.resume@example.com")

        # 1. Profile CRUD
        put_prof = api.put(
            f"{BASE}/profile",
            json={
                "display_name": "Alex Rivera",
                "headline": "Senior Backend Engineer",
                "email": "alex@example.com",
                "location": "Bengaluru",
                "years_experience": 6,
                "skills": [{"name": "Python"}, {"name": "FastAPI"}, {"name": "PostgreSQL"}],
                "extra": {"summary": "Backend engineer specializing in distributed Python APIs."},
            },
            headers=alice,
        )
        assert put_prof.status_code == 200, put_prof.text
        got_prof = api.get(f"{BASE}/profile", headers=alice)
        assert got_prof.status_code == 200
        assert got_prof.json()["display_name"] == "Alex Rivera"
        assert len(got_prof.json()["skills"]) == 3

        # 2. Upload real DOCX resume -> parses & creates immutable v1
        docx_bytes = _make_minimal_docx(SAMPLE_RESUME_TEXT.splitlines())
        upload = api.post(
            f"{BASE}/resumes/upload",
            files={
                "file": (
                    "alex_rivera_resume.docx",
                    docx_bytes,
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                )
            },
            data={"label": "Primary Backend Resume", "is_default": "true", "run_ai": "false"},
            headers=alice,
        )
        assert upload.status_code == 201, upload.text
        resume = upload.json()
        resume_id = resume["id"]
        v1_id = resume["active_version_id"]
        assert resume["is_default"] is True
        assert resume["parse_status"] in ("parsed", "parsed_with_warnings")
        assert "python" in [
            s.lower() for s in resume["active_version"]["structured_profile"]["technical_skills"]
        ]

        # Reject invalid unsupported extension
        bad_upload = api.post(
            f"{BASE}/resumes/upload",
            files={"file": ("evil.exe", b"MZ\x90\x00", "application/octet-stream")},
            data={"label": "Bad"},
            headers=alice,
        )
        assert bad_upload.status_code == 422

        # 3. Edit extracted profile -> creates v2 while preserving v1
        patched = api.patch(
            f"{BASE}/resumes/{resume_id}/profile",
            json={
                "career_summary": (
                    "Principal Backend Engineer with 6+ years building Python FastAPI systems."
                ),
                "technical_skills": ["python", "fastapi", "postgresql", "docker", "redis"],
            },
            headers=alice,
        )
        assert patched.status_code == 200, patched.text
        versions = api.get(f"{BASE}/resumes/{resume_id}/versions", headers=alice)
        assert versions.status_code == 200
        assert len(versions.json()) == 2

        # 4. Create job & evaluate explainable match + separate Estimated ATS score
        job_resp = api.post(
            f"{BASE}/jobs",
            json={
                "title": "Senior Python Backend Engineer",
                "company_name": "Stripe",
                "location": "Remote",
                "work_mode": "remote",
                "required_skills": ["python", "fastapi", "postgresql", "kubernetes"],
                "preferred_skills": ["docker", "redis"],
                "description_raw": (
                    "Seeking Senior Python Backend Engineer with FastAPI, PostgreSQL, "
                    "Docker, Redis, and Kubernetes experience (5+ years)."
                ),
            },
            headers=alice,
        )
        assert job_resp.status_code == 201
        job_id = job_resp.json()["id"]

        match_resp = api.post(
            f"{BASE}/resumes/match/{job_id}",
            json={"resume_id": resume_id, "use_ai_explanation": False},
            headers=alice,
        )
        assert match_resp.status_code == 200, match_resp.text
        match_data: dict[str, Any] = match_resp.json()
        assert match_data["job_match_score"] > 50
        assert "python" in [s.lower() for s in match_data["matching_skills"]]
        assert "kubernetes" in [s.lower() for s in match_data["missing_skills"]]

        ats_resp = api.post(
            f"{BASE}/resumes/ats-analysis/{job_id}",
            json={"resume_id": resume_id},
            headers=alice,
        )
        assert ats_resp.status_code == 200, ats_resp.text
        ats_data = ats_resp.json()
        assert "estimated_ats_compatibility" in ats_data
        assert "disclaimer" in ats_data

        # 5. Grounded Resume Improvement -> Apply creates v3 while original v1 stays untouched
        imp_resp = api.post(
            f"{BASE}/resumes/improve/{job_id}",
            json={"resume_id": resume_id},
            headers=alice,
        )
        assert imp_resp.status_code == 200, imp_resp.text
        imp = imp_resp.json()
        assert len(imp["suggestions"]) >= 1
        first_sug = next(
            (s for s in imp["suggestions"] if not s.get("is_gap_only")), imp["suggestions"][0]
        )

        apply_resp = api.post(
            f"{BASE}/resumes/improve/{imp['id']}/apply",
            json={
                "decisions": [
                    {
                        "id": first_sug["id"],
                        "decision": "accepted",
                        "edited_text": first_sug["suggested_text"],
                    }
                ],
                "activate_new_version": True,
            },
            headers=alice,
        )
        assert apply_resp.status_code == 200, apply_resp.text
        applied = apply_resp.json()
        assert applied["status"] == "applied"
        tailored_ver = applied["created_version"]
        assert tailored_ver is not None
        assert tailored_ver["source_kind"] == "tailored"
        assert tailored_ver["version_number"] == 3

        # 6. Export tailored version as DOCX and Markdown
        docx_export = api.get(
            f"{BASE}/resumes/{resume_id}/versions/{tailored_ver['id']}/export?format=docx",
            headers=alice,
        )
        assert docx_export.status_code == 200
        assert docx_export.content[:2] == b"PK"  # valid zip/docx binary

        md_export = api.get(
            f"{BASE}/resumes/{resume_id}/versions/{tailored_ver['id']}/export?format=md",
            headers=alice,
        )
        assert md_export.status_code == 200
        assert "Alex Rivera" in md_export.text

        # 7. Cross-user security isolation: Bob cannot read, patch, apply, or export Alice's resume
        assert api.get(f"{BASE}/resumes/{resume_id}/detail", headers=bob).status_code == 404
        assert api.get(f"{BASE}/resumes/{resume_id}/versions", headers=bob).status_code == 404
        assert (
            api.get(
                f"{BASE}/resumes/{resume_id}/versions/{v1_id}/export?format=docx",
                headers=bob,
            ).status_code
            == 404
        )
        assert (
            api.patch(
                f"{BASE}/resumes/{resume_id}/profile",
                json={"career_summary": "Hacked"},
                headers=bob,
            ).status_code
            == 404
        )
