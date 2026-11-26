"""Hybrid context assembly for ChatService: live personal Job Assistant tools + product RAG."""

from __future__ import annotations

import re
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any, Protocol

import structlog

from app.modules.chat.application.registry import ChatToolRegistry
from app.modules.rag.api import ProductSearchHit, SearchHit

log = structlog.get_logger("app.chat.retrieval")

_TRIVIAL_MESSAGES = frozenset(
    {
        "hi",
        "hello",
        "hey",
        "thanks",
        "thank you",
        "ok",
        "okay",
        "bye",
        "goodbye",
        "yo",
    }
)

_PERSONAL_PATTERNS = (
    re.compile(
        r"\b(my|i|me|mine)\b.*\b(application|applications|applied|job|jobs|company|companies|"
        r"interview|interviews|offer|offers|rejection|rejections|rejected|reminder|reminders|"
        r"resume|profile|skill|skills|pipeline|confirmation|follow[\s-]?up|status|stats)\b"
    ),
    re.compile(
        r"\bhow many\b.*\b(applications?|jobs?|companies|interviews?|offers?|rejections?)\b"
    ),
    re.compile(r"\b(did i|have i)\b.*\b(apply|applied|get|receive|hear)\b"),
    re.compile(r"\bwhich companies\b.*\b(applied|apply|waiting|rejected|interview)\b"),
    re.compile(r"\b(waiting for (a )?response|pending responses?|confirmation emails?)\b"),
    re.compile(r"\b(my upcoming interviews?|scheduled interviews?|pending reviews?)\b"),
    re.compile(r"\b(skills? (appear|appearing|most|missing|gap)|skill gap)\b"),
    re.compile(r"\bsummarize my\b"),
)

_PRODUCT_CUES = (
    "how do i",
    "how to",
    "where is",
    "where do i",
    "where can i",
    "open ",
    "navigate",
    "find ",
    "route",
    "shortcut",
    "command palette",
    "tool",
    "tools",
    "feature",
    "features",
    "setting",
    "settings",
    "workflow",
    "kanban",
    "extension",
    "side panel",
    "popup",
    "workspace",
    "browser tool box",
    "one panel",
    "ollama",
    "rag",
    "api",
    "endpoint",
    "troubleshoot",
    "not working",
    "error",
    "use ",
    "what does ",
    "what is ",
    "interceptor",
    "capture",
    "autofill",
    "auto fill",
    "form fill",
    "fill form",
    "form data",
    "job application",
    "mock",
    "proxy",
    "color picker",
    "storage",
    "scraper",
    "kanban",
    "assistant",
)

def _product_search_query(content: str) -> str:
    """Bias retrieval toward One Panel product docs for tool and how-to questions."""
    lowered = " ".join(content.lower().split())
    if any(cue in lowered for cue in _PRODUCT_CUES) or "interceptor" in lowered:
        return f"Browser Tool Box One Panel {content}"
    return content


_MAX_CONTEXT_CHARS = 5800

_NO_PRODUCT_HITS_NOTICE = (
    "\n\n## Retrieval notice\n"
    "No Browser Tool Box product documentation chunks matched this question. "
    "Do NOT invent steps or recommend external products (Fiddler, Postman, Charles Proxy, etc.). "
    "Say that product RAG returned no matches and suggest rephrasing with the exact tool name "
    "(for example `api.http-interceptor` / HTTP Interceptor in One Panel) or running "
    "`npm run rag:status` to confirm embeddings."
)


class ChatKnowledgeRetriever(Protocol):
    """Minimal read-only RAG surface needed by ChatService."""

    async def search_product(self, query: str, *, limit: int = 6) -> list[ProductSearchHit]: ...

    async def search_user(self, user_id: str, query: str, *, limit: int = 4) -> list[SearchHit]: ...


@dataclass(frozen=True, slots=True)
class AssembledContext:
    system_prompt: str
    product_context_text: str
    personal_tools_used: tuple[str, ...]
    product_hits_count: int
    user_hits_count: int
    searching_label: str
    rag_enabled: bool


def is_personal_job_query(content: str) -> bool:
    lowered = " ".join(content.lower().split())
    if not lowered or lowered in _TRIVIAL_MESSAGES:
        return False
    return any(pattern.search(lowered) for pattern in _PERSONAL_PATTERNS)


def has_product_help_cue(content: str) -> bool:
    lowered = " ".join(content.lower().split())
    return any(cue in lowered for cue in _PRODUCT_CUES)


def select_chat_tools(content: str, available_tools: set[str]) -> list[tuple[str, dict[str, Any]]]:
    """Deterministic router mapping personal Job Assistant intents to registered `ja.*` tools."""
    if not available_tools or not is_personal_job_query(content):
        return []

    lowered = " ".join(content.lower().split())
    chosen: list[tuple[str, dict[str, Any]]] = []
    seen: set[str] = set()

    def _add(name: str, args: dict[str, Any] | None = None) -> None:
        if name in available_tools and name not in seen and len(chosen) < 3:
            seen.add(name)
            chosen.append((name, args or {}))

    if any(k in lowered for k in ("interview", "interviews", "round", "scheduled", "upcoming")):
        _add("ja.interviews_overview")

    if any(k in lowered for k in ("skill", "skills", "technologies", "stack", "gap")):
        _add("ja.skills_analytics")

    if any(
        k in lowered
        for k in (
            "reminder",
            "reminders",
            "follow up",
            "follow-up",
            "followup",
            "confirmation",
            "email",
            "waiting",
            "pending review",
        )
    ):
        _add("ja.reminders_and_followups")

    if any(
        k in lowered
        for k in (
            "rejected",
            "rejection",
            "rejections",
            "offer",
            "offers",
            "waiting",
            "pending",
            "ghosted",
            "withdrawn",
            "saved",
            "did i apply",
            "have i applied",
            "applied to",
            "status of",
        )
    ):
        _add("ja.search_applications", {"query": content})

    if not chosen or any(
        k in lowered
        for k in (
            "how many",
            "total",
            "summary",
            "summarize",
            "overview",
            "companies",
            "stats",
            "pipeline",
            "all my applications",
            "my applications",
            "my jobs",
        )
    ):
        _add("ja.applications_summary")

    return chosen


def should_search_product(content: str) -> bool:
    cleaned = " ".join(content.lower().split()).strip("?!.,")
    return len(cleaned) >= 3 and cleaned not in _TRIVIAL_MESSAGES


def format_product_hits(
    hits: list[ProductSearchHit],
    *,
    redact: Callable[[str], str] | None = None,
    max_chars: int = 3600,
) -> str:
    if not hits:
        return ""
    blocks: list[str] = []
    used = 0
    for hit in hits:
        text = redact(hit.text) if redact is not None else hit.text
        text = text.strip()
        if not text:
            continue
        meta = hit.metadata
        route = str(meta.get("route") or "").strip()
        tool_name = str(meta.get("tool_name") or "").strip()
        tool_id = str(meta.get("tool") or "").strip()
        label = tool_name or tool_id or hit.document_id
        header = f"#### {label} — {hit.section_title}"
        if route:
            header += f" (route: {route})"
        entry = f"{header}\n{text}"
        if used + len(entry) > max_chars and blocks:
            break
        blocks.append(entry)
        used += len(entry)
    return "\n\n".join(blocks)


def format_user_hits(
    hits: list[SearchHit],
    *,
    redact: Callable[[str], str] | None = None,
    max_chars: int = 1200,
) -> str:
    if not hits:
        return ""
    blocks: list[str] = []
    used = 0
    for hit in hits:
        text = redact(hit.text) if redact is not None else hit.text
        text = text.strip()
        if not text:
            continue
        entry = f"- [{hit.source_id} / {hit.document_id}] {text[:450]}"
        if used + len(entry) > max_chars and blocks:
            break
        blocks.append(entry)
        used += len(entry)
    return "\n".join(blocks)


async def assemble_chat_context(
    *,
    base_system_prompt: str,
    user_id: str,
    content: str,
    retriever: ChatKnowledgeRetriever | None,
    tools: ChatToolRegistry | None,
    redact: Callable[[str], str] | None = None,
) -> AssembledContext:
    """Runs live personal tools + hybrid product RAG and builds the grounded system prompt."""
    available = {spec.name for _, spec in tools.list()} if tools is not None else set()
    planned_tools = select_chat_tools(content, available)
    personal_query = bool(planned_tools)
    product_cue = has_product_help_cue(content)

    searching_label = (
        "Querying your Job Assistant data…"
        if personal_query and not product_cue
        else "Searching Browser Tool Box knowledge…"
    )

    personal_sections: list[str] = []
    executed_tools: list[str] = []
    if tools is not None and planned_tools:
        for tool_name, args in planned_tools:
            try:
                result = await tools.invoke(tool_name, user_id, args)
            except Exception as exc:
                log.warning("chat.tool_failed", tool=tool_name, error=str(exc)[:180])
                continue
            if result:
                clean_result = redact(result) if redact is not None else result
                personal_sections.append(clean_result.strip())
                executed_tools.append(tool_name)

    product_hits: list[ProductSearchHit] = []
    user_hits: list[SearchHit] = []
    rag_enabled = retriever is not None
    if retriever is not None and should_search_product(content):
        product_limit = 2 if (personal_query and not product_cue) else 6
        min_score = 0.35 if (personal_query and not product_cue) else 0.16
        search_query = _product_search_query(content)
        try:
            raw_product = await retriever.search_product(search_query, limit=product_limit)
            product_hits = [hit for hit in raw_product if hit.score >= min_score]
            if not product_hits and product_cue:
                raw_product = await retriever.search_product(content, limit=product_limit)
                product_hits = [hit for hit in raw_product if hit.score >= min_score]
        except Exception as exc:
            log.warning("chat.product_rag_failed", error=str(exc)[:180])

        if personal_query:
            try:
                raw_user = await retriever.search_user(user_id, content, limit=3)
                user_hits = [hit for hit in raw_user if hit.score >= 0.20]
            except Exception as exc:
                log.warning("chat.user_rag_failed", error=str(exc)[:180])

    sections: list[str] = [base_system_prompt]
    remaining = _MAX_CONTEXT_CHARS

    if personal_sections:
        personal_block = (
            "## Live Personal Job Assistant Database Results (Authoritative for this user)\n"
            + "\n\n".join(personal_sections)
        )[:2600]
        sections.append(personal_block)
        remaining -= len(personal_block)

    if user_hits and remaining > 400:
        user_text = format_user_hits(user_hits, redact=redact, max_chars=min(1000, remaining))
        if user_text:
            user_block = "## User-Indexed Job Assistant Notes & Job Descriptions\n" + user_text
            sections.append(user_block)
            remaining -= len(user_block)

    product_context_text = ""
    if product_hits and remaining > 400:
        product_text = format_product_hits(
            product_hits, redact=redact, max_chars=min(2400, remaining)
        )
        if product_text:
            product_context_text = product_text
    elif product_cue and should_search_product(content) and rag_enabled:
        sections.append(_NO_PRODUCT_HITS_NOTICE)

    return AssembledContext(
        system_prompt="\n\n".join(sections),
        product_context_text=product_context_text,
        personal_tools_used=tuple(executed_tools),
        product_hits_count=len(product_hits),
        user_hits_count=len(user_hits),
        searching_label=searching_label,
        rag_enabled=rag_enabled,
    )
