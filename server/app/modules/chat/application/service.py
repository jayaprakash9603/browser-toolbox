from __future__ import annotations

import json
from collections.abc import AsyncIterator

from app.core.ports import UowFactory
from app.modules.chat.application.ports import CHAT_REPO, ConversationRecord, MessageRecord


class ChatService:
    def __init__(self, uow: UowFactory) -> None:
        self._uow = uow

    async def create_conversation(self, user_id: str, title: str | None) -> ConversationRecord:
        async with self._uow() as work:
            row = await work.repo(CHAT_REPO).create_conversation(user_id, title)
            await work.commit()
            return row

    async def post_user_message(
        self, user_id: str, conversation_id: str, content: str
    ) -> MessageRecord:
        async with self._uow() as work:
            row = await work.repo(CHAT_REPO).add_message(user_id, conversation_id, "user", content)
            await work.commit()
            return row

    async def stream_stub_reply(
        self, user_id: str, conversation_id: str, content: str
    ) -> AsyncIterator[dict[str, str]]:
        async with self._uow() as work:
            await work.repo(CHAT_REPO).get_conversation(user_id, conversation_id)
            await work.commit()
        yield {"event": "status", "data": json.dumps({"phase": "thinking"})}
        text = f"Echo: {content.strip()[:200]}"
        for index, char in enumerate(text):
            yield {"event": "token", "data": json.dumps({"index": index, "text": char})}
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
