from __future__ import annotations

import asyncio
from datetime import timedelta

from app.core.clock import utcnow
from app.core.services import UOW
from app.modules.chat.api import CHAT_TOOLS_REG
from app.modules.job_assistant.api import JA_REPO
from tests.support import client, signed_in


def _me_id(api: object, headers: dict[str, str]) -> str:
    resp = api.get("/api/v1/users/me", headers=headers)  # type: ignore[attr-defined]
    assert resp.status_code == 200, resp.text
    return str(resp.json()["id"])


def test_personal_job_assistant_chat_tools_and_user_isolation() -> None:
    modules = {
        "chat": {"enabled": True},
        "job_assistant": {"enabled": True},
    }
    with client(modules) as api:
        alice_headers = signed_in(api, email="alice-ja@example.com")
        bob_headers = signed_in(api, email="bob-ja@example.com")
        alice_id = _me_id(api, alice_headers)
        bob_id = _me_id(api, bob_headers)

        # Seed Alice's job with required_skills + 3 applications
        job = api.post(
            "/api/v1/ja/jobs",
            json={
                "title": "Senior Backend Engineer",
                "company_name": "Acme Robotics",
                "location": "Remote",
                "required_skills": ["Python", "TypeScript", "FastAPI"],
            },
            headers=alice_headers,
        )
        assert job.status_code == 201, job.text
        job_id = job.json()["id"]

        async def _enrich_job(user_id: str, jid: str) -> None:
            async with api.app.state.container.resolve(UOW)() as work:  # type: ignore[attr-defined]
                await work.repo(JA_REPO).update_job(
                    user_id,
                    jid,
                    {"required_skills": ["Python", "TypeScript", "FastAPI"]},
                )
                await work.commit()

        asyncio.run(_enrich_job(alice_id, job_id))

        app_applied = api.post(
            "/api/v1/ja/applications",
            json={
                "job_id": job_id,
                "company_name": "Acme Robotics",
                "title": "Senior Backend Engineer",
                "status": "applied",
                "portal_name": "LinkedIn",
            },
            headers=alice_headers,
        )
        assert app_applied.status_code == 201, app_applied.text

        app_rejected = api.post(
            "/api/v1/ja/applications",
            json={
                "company_name": "BetaCloud",
                "title": "Staff Platform Engineer",
                "status": "rejected",
                "portal_name": "Greenhouse",
            },
            headers=alice_headers,
        )
        assert app_rejected.status_code == 201, app_rejected.text

        app_interview = api.post(
            "/api/v1/ja/applications",
            json={
                "company_name": "Gamma Labs",
                "title": "AI Systems Engineer",
                "status": "interview_scheduled",
                "portal_name": "Lever",
            },
            headers=alice_headers,
        )
        assert app_interview.status_code == 201, app_interview.text
        interview_app_id = app_interview.json()["id"]
        applied_app_id = app_applied.json()["id"]

        async def _seed_interview_and_reminder(user_id: str, app_iv: str, app_ap: str) -> None:
            due = utcnow() + timedelta(days=7)
            scheduled = utcnow() + timedelta(days=14)
            async with api.app.state.container.resolve(UOW)() as work:  # type: ignore[attr-defined]
                repo = work.repo(JA_REPO)
                await repo.create_interview_if_new(
                    user_id,
                    app_iv,
                    kind="technical",
                    scheduled_at=scheduled,
                    prep_notes=None,
                )
                await repo.create_resource(
                    user_id,
                    "reminders",
                    {
                        "application_id": app_ap,
                        "title": "Send follow-up note to Acme recruiter",
                        "due_at": due,
                    },
                )
                await work.commit()

        asyncio.run(_seed_interview_and_reminder(alice_id, interview_app_id, applied_app_id))

        # Seed Bob's completely separate application
        bob_app = api.post(
            "/api/v1/ja/applications",
            json={
                "company_name": "BobPrivateCorp",
                "title": "Principal Architect",
                "status": "offer",
            },
            headers=bob_headers,
        )
        assert bob_app.status_code == 201, bob_app.text

        # Verify all 5 tools are registered on /api/v1/chat/tools and in CHAT_TOOLS_REG
        tools_resp = api.get("/api/v1/chat/tools", headers=alice_headers)
        assert tools_resp.status_code == 200
        tool_names = {t["name"] for t in tools_resp.json()}
        assert {
            "ja.applications_summary",
            "ja.search_applications",
            "ja.interviews_overview",
            "ja.skills_analytics",
            "ja.reminders_and_followups",
        }.issubset(tool_names)

        registry = api.app.state.container.resolve(CHAT_TOOLS_REG)  # type: ignore[attr-defined]

        # 1. Applications summary
        summary = asyncio.run(registry.invoke("ja.applications_summary", alice_id))
        assert summary is not None
        assert "Total applications: 3" in summary
        assert "Acme Robotics" in summary
        assert "BetaCloud" in summary
        assert "Gamma Labs" in summary
        assert "BobPrivateCorp" not in summary

        # 2. Search applications (rejections filter)
        rejected = asyncio.run(
            registry.invoke(
                "ja.search_applications",
                alice_id,
                {"query": "which companies rejected me"},
            )
        )
        assert rejected is not None
        assert "BetaCloud" in rejected
        assert "Matches found: 1" in rejected
        assert "Acme Robotics" not in rejected

        # 3. Interviews overview
        interviews = asyncio.run(registry.invoke("ja.interviews_overview", alice_id))
        assert interviews is not None
        assert "Gamma Labs" in interviews
        assert "technical" in interviews

        # 4. Skills analytics
        skills = asyncio.run(registry.invoke("ja.skills_analytics", alice_id))
        assert skills is not None
        assert "Python" in skills
        assert "TypeScript" in skills
        assert "FastAPI" in skills
        assert "does not list any skills" in skills

        # 5. Reminders & follow-ups
        reminders = asyncio.run(registry.invoke("ja.reminders_and_followups", alice_id))
        assert reminders is not None
        assert "Send follow-up note to Acme recruiter" in reminders
        assert "Acme Robotics" in reminders
        assert "No email confirmation records exist yet" in reminders

        # 6. Bob sees ONLY BobPrivateCorp
        bob_summary = asyncio.run(registry.invoke("ja.applications_summary", bob_id))
        assert bob_summary is not None
        assert "Total applications: 1" in bob_summary
        assert "BobPrivateCorp" in bob_summary
        assert "Acme Robotics" not in bob_summary
        assert "BetaCloud" not in bob_summary
