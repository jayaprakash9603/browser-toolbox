"""AI-powered keyword expansion & prompt interpretation with RAG + deterministic fallback."""

from __future__ import annotations

import json
from typing import Any

import structlog

from app.core.ports import UowFactory
from app.modules.ai.api import AIExecutor
from app.modules.discovery.api import DISCOVERY_REPO
from app.modules.discovery.domain.keywords import (
    expand_keywords_deterministic,
    interpret_prompt_deterministic,
    sanitize_ai_keyword_strategy,
)
from app.modules.job_assistant.api import ResumeIntelligencePort
from app.modules.rag.api import RagService

log = structlog.get_logger("app.discovery.keywords")


class KeywordStrategyService:
    """Expands search queries with Ollama + resume/RAG context, falling back deterministically."""

    def __init__(
        self,
        uow: UowFactory,
        *,
        ai: AIExecutor | None = None,
        resume_port: ResumeIntelligencePort | None = None,
        rag: RagService | None = None,
    ) -> None:
        self._uow = uow
        self._ai = ai
        self._resume_port = resume_port
        self._rag = rag

    async def generate_strategy(
        self,
        user_id: str,
        *,
        profile_id: str | None = None,
        profile_override: dict[str, Any] | None = None,
        resume_id: str | None = None,
        prompt: str | None = None,
        use_ai: bool = True,
        save: bool = True,
    ) -> dict[str, Any]:
        profile: dict[str, Any] = dict(profile_override or {})
        if profile_id:
            async with self._uow() as work:
                stored = await work.repo(DISCOVERY_REPO).get_profile(user_id, profile_id)
                if stored is not None:
                    merged = dict(stored)
                    merged.update({k: v for k, v in profile.items() if v is not None})
                    profile = merged

        resume_profile: dict[str, Any] | None = None
        if self._resume_port is not None:
            try:
                ctx = await self._resume_port.get_active_resume_context(
                    user_id, resume_id=resume_id or profile.get("resume_id")
                )
                if ctx is not None:
                    resume_profile = dict(ctx.get("structured_profile") or {})
            except Exception as err:
                log.debug("discovery_resume_context_unavailable", error=str(err))

        fallback = expand_keywords_deterministic(
            profile=profile,
            resume_profile=resume_profile,
            prompt=prompt,
        )

        rag_snippets: list[str] = []
        if use_ai and self._rag is not None:
            try:
                query_str = " ".join(
                    fallback["primary_titles"][:2] + fallback["required_skills"][:4]
                )
                hits = await self._rag.search(
                    user_id,
                    query_str or "software engineer resume",
                    limit=4,
                    scope="user",
                )
                for hit in hits:
                    snippet = str(hit.text or "")[:220]
                    if snippet:
                        rag_snippets.append(snippet)
            except Exception as err:
                log.debug("discovery_rag_context_skipped", error=str(err))

        strategy_data = fallback
        if use_ai and self._ai is not None:
            try:
                ai_payload = {
                    "profile": {
                        "target_roles": profile.get("target_roles") or [],
                        "current_title": profile.get("current_title"),
                        "skills": profile.get("skills") or [],
                        "experience_years": profile.get("experience_years"),
                        "seniority_level": profile.get("seniority_level"),
                        "preferred_locations": profile.get("preferred_locations") or [],
                        "work_modes": profile.get("work_modes") or [],
                        "excluded_keywords": profile.get("excluded_keywords") or [],
                    },
                    "resume_skills": (
                        list((resume_profile or {}).get("technical_skills") or [])[:15]
                    ),
                    "resume_roles": list((resume_profile or {}).get("previous_roles") or [])[:6],
                    "user_prompt": (prompt or "")[:500],
                    "rag_context": rag_snippets[:4],
                }
                result = await self._ai.run(
                    "discovery.expand_keywords",
                    user_id=user_id,
                    variables={"context_json": json.dumps(ai_payload, ensure_ascii=False)},
                    consent=True,
                )
                parsed = dict(result.output)
                if parsed:
                    strategy_data = sanitize_ai_keyword_strategy(parsed, fallback)
            except Exception as err:
                log.debug("discovery_ai_keyword_fallback", error=str(err))

        strategy_data["profile_id"] = profile_id
        strategy_data["approved"] = False
        if not save:
            return strategy_data

        async with self._uow() as work:
            saved = await work.repo(DISCOVERY_REPO).create_strategy(user_id, strategy_data)
            await work.commit()
        return saved

    async def interpret_prompt_to_profile(
        self,
        user_id: str,
        *,
        prompt: str,
        save_profile: bool = True,
        generate_strategy: bool = True,
        use_ai: bool = True,
    ) -> dict[str, Any]:
        """Turn a natural-language search prompt into a SearchProfile + KeywordStrategy."""
        draft = interpret_prompt_deterministic(prompt)
        if use_ai and self._ai is not None:
            try:
                result = await self._ai.run(
                    "discovery.interpret_prompt",
                    user_id=user_id,
                    variables={"user_prompt": prompt[:1200]},
                    consent=True,
                )
                parsed = dict(result.output)
                if parsed:
                    for key in (
                        "name",
                        "target_roles",
                        "skills",
                        "experience_years",
                        "seniority_level",
                        "preferred_locations",
                        "work_modes",
                        "employment_types",
                        "min_salary",
                        "salary_currency",
                        "excluded_keywords",
                    ):
                        if parsed.get(key) not in (None, "", []):
                            draft[key] = parsed[key]
                    draft["source_mode"] = "ai"
            except Exception as err:
                log.debug("discovery_ai_prompt_fallback", error=str(err))

        profile_record: dict[str, Any] = draft
        if save_profile:
            async with self._uow() as work:
                profile_record = await work.repo(DISCOVERY_REPO).create_profile(
                    user_id,
                    {
                        "name": str(draft.get("name") or "AI Search Profile")[:120],
                        "target_roles": list(draft.get("target_roles") or []),
                        "skills": list(draft.get("skills") or []),
                        "experience_years": draft.get("experience_years"),
                        "seniority_level": draft.get("seniority_level"),
                        "preferred_locations": list(draft.get("preferred_locations") or []),
                        "work_modes": list(draft.get("work_modes") or []),
                        "employment_types": list(draft.get("employment_types") or []),
                        "min_salary": draft.get("min_salary"),
                        "salary_currency": draft.get("salary_currency"),
                        "excluded_keywords": list(draft.get("excluded_keywords") or []),
                        "enabled_sources": [
                            "remotive",
                            "arbeitnow",
                            "greenhouse",
                            "lever",
                            "ashby",
                        ],
                    },
                )
                await work.commit()

        strategy_record: dict[str, Any] | None = None
        if generate_strategy:
            strategy_record = await self.generate_strategy(
                user_id,
                profile_id=str(profile_record["id"]) if save_profile else None,
                profile_override=profile_record,
                prompt=prompt,
                use_ai=use_ai,
                save=save_profile,
            )

        return {
            "profile": profile_record,
            "strategy": strategy_record,
            "source_mode": draft.get("source_mode", "deterministic"),
        }
