from __future__ import annotations

import asyncio
import json
from collections.abc import AsyncIterator
from typing import cast

import structlog

from app.core.ports import UowFactory
from app.modules.ai.application.ports import LLMRequest, StreamPort
from app.modules.ai.domain.messages import ChatMessage, Role
from app.modules.chat.application.ports import CHAT_REPO, ConversationRecord, MessageRecord

log = structlog.get_logger("app.chat")

SYSTEM_PROMPT = (
    "You are the Job Assistant in One Panel. Help with job search, resumes, cover letters, "
    "applications, and interviews. Be concise: a few short paragraphs unless the user asks "
    "for more. Do not invent employers, dates, or facts."
)

_NO_AI_REPLY = (
    "The AI module is not enabled on this backend, so I cannot call the local model. "
    "Enable modules.ai and restart the API."
)


class ChatService:
    def __init__(self, uow: UowFactory, stream: StreamPort | None = None) -> None:
        self._uow = uow
        self._stream = stream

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
        )

        if self._stream is None:
            text = _NO_AI_REPLY
            async for item in _emit_tokens(text):
                yield item
        else:
            try:
                text = ""
                index = 0
                request = LLMRequest(
                    messages=_history_to_messages(history),
                    max_tokens=512,
                    temperature=0.3,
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
            message = await work.repo(CHAT_REPO).add_message(
                user_id, conversation_id, "assistant", text
            )
            await work.commit()
        yield {
            "event": "message_end",
            "data": json.dumps(
                {"message_id": message.id, "conversation_id": conversation_id},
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


def _history_to_messages(rows: list[MessageRecord]) -> list[ChatMessage]:
    messages: list[ChatMessage] = [ChatMessage(role="system", content=SYSTEM_PROMPT)]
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
