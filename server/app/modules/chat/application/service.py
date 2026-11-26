from __future__ import annotations

import asyncio
import json
from collections.abc import AsyncIterator, Callable
from typing import cast

import structlog

from app.core.ports import UowFactory
from app.modules.ai.api import ChatMessage, LLMRequest, Role, StreamPort
from app.modules.chat.application.ports import CHAT_REPO, ConversationRecord, MessageRecord
from app.modules.chat.application.registry import ChatToolRegistry
from app.modules.chat.application.retrieval import (
    ChatKnowledgeRetriever,
    assemble_chat_context,
    has_product_help_cue,
    is_personal_job_query,
)

log = structlog.get_logger("app.chat")

SYSTEM_PROMPT = (
    "You are the One Panel (Browser Tool Box) Assistant. You help users in two areas:\n"
    "1. Navigating and using Browser Tool Box (One Panel): finding any of its tools, opening "
    "them via Home sections, Command Palette (Ctrl+K / Cmd+K), or hash routes (#/tools/...), "
    "walking through step-by-step guides, workflows, extension settings, and troubleshooting.\n"
    "2. Personal Job Assistant & career copilot: answering questions about the user's tracked "
    "applications, companies, statuses, interviews, skills, reminders, resumes, cover letters, "
    "and interview preparation.\n\n"
    "Grounding rules:\n"
    "- When 'Live Personal Job Assistant Database Results' are provided below, treat them as "
    "the authoritative live database state for this user. Never invent employers, dates, counts, "
    "statuses, or email confirmations. If a count is 0 or no records match, state that plainly.\n"
    "- When 'Browser Tool Box Product Knowledge' is provided below, answer product, tool, "
    "navigation, and how-to questions directly from it. Include the exact tool name, how to open "
    "it (Home section / Command Palette / #/tools/<id> route), and clear step-by-step usage.\n"
    "- If retrieved documentation notes that a capability is partial or stubbed, be transparent.\n"
    "- Never recommend third-party desktop proxies, sniffers, or devtools (Fiddler, Postman "
    "Interceptor, Charles, mitmproxy, Burp, etc.) for Browser Tool Box workflows unless the "
    "retrieved One Panel documentation explicitly mentions them.\n"
    "- Browser Tool Box has **Form Autofill** (`#/tools/productivity/form-autofill`), not a tool "
    "named Form Data. Route autofill / fill-my-data / job-form questions to Form Autofill; use HTTP "
    "Interceptor only for network capture.\n"
    "- Keep replies clear, structured, and concise unless the user asks for full detail."
)

_NO_AI_REPLY = (
    "The AI module is not enabled on this backend, so I cannot call the local model. "
    "Enable modules.ai and restart the API."
)


class ChatService:
    def __init__(
        self,
        uow: UowFactory,
        stream: StreamPort | None = None,
        *,
        retriever: ChatKnowledgeRetriever | None = None,
        tools: ChatToolRegistry | None = None,
        redact: Callable[[str], str] | None = None,
    ) -> None:
        self._uow = uow
        self._stream = stream
        self._retriever = retriever
        self._tools = tools
        self._redact = redact

    async def create_conversation(self, user_id: str, title: str | None) -> ConversationRecord:
        async with self._uow() as work:
            row = await work.repo(CHAT_REPO).create_conversation(user_id, title)
            await work.commit()
            return row

    async def list_conversations(self, user_id: str) -> list[ConversationRecord]:
        async with self._uow() as work:
            rows = await work.repo(CHAT_REPO).list_conversations(user_id)
            await work.commit()
            return rows

    async def list_messages(self, user_id: str, conversation_id: str) -> list[MessageRecord]:
        async with self._uow() as work:
            rows = await work.repo(CHAT_REPO).list_messages(user_id, conversation_id, limit=200)
            await work.commit()
            return rows

    async def post_user_message(
        self, user_id: str, conversation_id: str, content: str
    ) -> MessageRecord:
        async with self._uow() as work:
            row = await work.repo(CHAT_REPO).add_message(user_id, conversation_id, "user", content)
            await work.commit()
            return row

    async def stream_reply(
        self, user_id: str, conversation_id: str, content: str
    ) -> AsyncIterator[dict[str, str]]:
        async with self._uow() as work:
            history = await work.repo(CHAT_REPO).list_messages(user_id, conversation_id, limit=40)
            await work.commit()

        initial_label = (
            "Querying your Job Assistant data…"
            if is_personal_job_query(content) and not has_product_help_cue(content)
            else "Searching Browser Tool Box knowledge…"
        )
        yield {
            "event": "status",
            "data": json.dumps({"phase": "searching", "label": initial_label}),
        }

        context = await assemble_chat_context(
            base_system_prompt=SYSTEM_PROMPT,
            user_id=user_id,
            content=content,
            retriever=self._retriever,
            tools=self._tools,
            redact=self._redact,
        )

        if self._retriever is None and has_product_help_cue(content):
            log.warning("chat.rag_retriever_missing", conversation_id=conversation_id)

        yield {
            "event": "status",
            "data": json.dumps({"phase": "thinking", "label": "Loading the local model…"}),
        }
        log.info(
            "chat.stream_start",
            conversation_id=conversation_id,
            history=len(history),
            chars=len(content),
            has_llm=self._stream is not None,
            personal_tools=list(context.personal_tools_used),
            product_hits=context.product_hits_count,
            user_hits=context.user_hits_count,
        )

        if self._stream is None:
            text = _NO_AI_REPLY
            async for item in _emit_tokens(text):
                yield item
        else:
            try:
                text = ""
                index = 0
                temperature = 0.12 if context.product_hits_count > 0 else 0.3
                request = LLMRequest(
                    messages=_history_to_messages(
                        history,
                        system_prompt=context.system_prompt,
                        product_context=context.product_context_text or None,
                    ),
                    max_tokens=1024,
                    temperature=temperature,
                )
                async for delta in self._stream.stream(request):
                    if not delta:
                        continue
                    if index == 0:
                        yield {
                            "event": "status",
                            "data": json.dumps({"phase": "generating", "label": "Writing…"}),
                        }
                        await asyncio.sleep(0)
                    text += delta
                    yield {
                        "event": "token",
                        "data": json.dumps({"index": index, "text": delta}),
                    }
                    index += 1
                text = text.strip()
                if not text:
                    text = (
                        "I could not generate a reply. Check that Ollama is running "
                        "and a chat model is pulled."
                    )
                    async for item in _emit_tokens(text, start=index):
                        yield item
            except Exception as exc:
                message = _friendly_llm_error(exc)
                log.warning("chat.stream_failed", error=str(exc)[:200])
                yield {"event": "error", "data": json.dumps({"message": message})}
                return

        async with self._uow() as work:
            saved_message = await work.repo(CHAT_REPO).add_message(
                user_id, conversation_id, "assistant", text
            )
            await work.commit()
        yield {
            "event": "message_end",
            "data": json.dumps(
                {"message_id": saved_message.id, "conversation_id": conversation_id},
            ),
        }


async def _emit_tokens(text: str, *, start: int = 0) -> AsyncIterator[dict[str, str]]:
    yield {
        "event": "status",
        "data": json.dumps({"phase": "generating", "label": "Writing…"}),
    }
    for offset, char in enumerate(text):
        yield {
            "event": "token",
            "data": json.dumps({"index": start + offset, "text": char}),
        }


def _history_to_messages(
    rows: list[MessageRecord],
    *,
    system_prompt: str = SYSTEM_PROMPT,
    product_context: str | None = None,
) -> list[ChatMessage]:
    messages: list[ChatMessage] = [ChatMessage(role="system", content=system_prompt)]
    if product_context:
        messages.append(
            ChatMessage(
                role="user",
                content=(
                    "Here is retrieved Browser Tool Box (One Panel) product documentation. "
                    "Use ONLY this text for tool names, routes, navigation, "
                    "and step-by-step usage:\n\n"
                    f"{product_context}"
                ),
            )
        )
        messages.append(
            ChatMessage(
                role="assistant",
                content=(
                    "Understood. I will answer from that One Panel documentation only and will not "
                    "suggest external tools such as Fiddler, Postman, or Charles unless the "
                    "excerpt explicitly names them."
                ),
            )
        )
    for row in rows:
        if row.role not in ("user", "assistant", "system"):
            continue
        messages.append(ChatMessage(role=cast(Role, row.role), content=row.content))
    return messages


def _friendly_llm_error(exc: BaseException) -> str:
    text = str(exc)
    lowered = text.lower()
    connect_tokens = ("connect", "refused", "timed out", "timeout", "name or service")
    if any(token in lowered for token in connect_tokens):
        return (
            "Cannot reach Ollama at http://127.0.0.1:11434. "
            "Start it with docker compose --profile ai, then try again."
        )
    if any(token in lowered for token in ("no models", "not found", "404")):
        return (
            "Ollama is running, but no chat model is ready yet. "
            "Wait for the download to finish, or run: ollama pull llama3.2"
        )
    compact = " ".join(text.split())[:280]
    return f"The local model failed: {compact}" if compact else "The local model failed."
