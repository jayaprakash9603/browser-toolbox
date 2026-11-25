from __future__ import annotations

from collections.abc import AsyncIterator
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field
from sse_starlette.sse import EventSourceResponse

from app.core.container import inject
from app.core.http.access import AUTHENTICATED, CurrentPrincipal
from app.core.http.problems import not_found
from app.core.ports import NotFound
from app.modules.chat.api import CHAT_SERVICE, CHAT_TOOLS_REG
from app.modules.chat.application.registry import ChatToolRegistry
from app.modules.chat.application.service import ChatService


class ConversationIn(BaseModel):
    title: str | None = Field(default=None, max_length=200)


class ConversationOut(BaseModel):
    id: str
    title: str | None
    created_at: datetime
    updated_at: datetime


class MessageOut(BaseModel):
    id: str
    role: str
    content: str
    created_at: datetime


class MessageIn(BaseModel):
    content: str = Field(min_length=1, max_length=16000)


class ToolOut(BaseModel):
    module: str
    name: str
    description: str


Chat = Annotated[ChatService, Depends(inject(CHAT_SERVICE))]
Tools = Annotated[ChatToolRegistry, Depends(inject(CHAT_TOOLS_REG))]


def build_router() -> APIRouter:
    router = APIRouter(tags=["chat"])

    @router.get("/tools", operation_id="chatListTools", openapi_extra=AUTHENTICATED)
    async def list_tools(_principal: CurrentPrincipal, registry: Tools) -> list[ToolOut]:
        return [
            ToolOut(module=module, name=spec.name, description=spec.description)
            for module, spec in registry.list()
        ]

    @router.post(
        "/conversations",
        status_code=status.HTTP_201_CREATED,
        operation_id="chatCreateConversation",
        openapi_extra=AUTHENTICATED,
    )
    async def create_conversation(
        payload: ConversationIn, principal: CurrentPrincipal, service: Chat
    ) -> ConversationOut:
        row = await service.create_conversation(principal.user_id, payload.title)
        return ConversationOut(
            id=row.id, title=row.title, created_at=row.created_at, updated_at=row.updated_at
        )

    @router.get(
        "/conversations",
        operation_id="chatListConversations",
        openapi_extra=AUTHENTICATED,
    )
    async def list_conversations(
        principal: CurrentPrincipal, service: Chat
    ) -> list[ConversationOut]:
        rows = await service.list_conversations(principal.user_id)
        return [
            ConversationOut(
                id=row.id, title=row.title, created_at=row.created_at, updated_at=row.updated_at
            )
            for row in rows
        ]

    @router.get(
        "/conversations/{conversation_id}/messages",
        operation_id="chatListMessages",
        openapi_extra=AUTHENTICATED,
    )
    async def list_messages(
        conversation_id: str, principal: CurrentPrincipal, service: Chat
    ) -> list[MessageOut]:
        try:
            rows = await service.list_messages(principal.user_id, conversation_id)
        except NotFound as error:
            raise not_found(str(error)) from error
        return [
            MessageOut(id=row.id, role=row.role, content=row.content, created_at=row.created_at)
            for row in rows
        ]

    @router.post(
        "/conversations/{conversation_id}/messages",
        operation_id="chatPostMessage",
        openapi_extra=AUTHENTICATED,
    )
    async def post_message(
        conversation_id: str,
        payload: MessageIn,
        principal: CurrentPrincipal,
        service: Chat,
    ) -> EventSourceResponse:
        try:
            await service.post_user_message(principal.user_id, conversation_id, payload.content)
        except NotFound as error:
            raise not_found(str(error)) from error

        async def events() -> AsyncIterator[dict[str, str]]:
            async for item in service.stream_reply(
                principal.user_id, conversation_id, payload.content
            ):
                yield item

        return EventSourceResponse(
            events(),
            ping=8,
            headers={
                "Cache-Control": "no-cache, no-transform",
                "X-Accel-Buffering": "no",
                "Connection": "keep-alive",
            },
        )

    return router
