from __future__ import annotations

from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel

from app import __version__


class Health(BaseModel):
    status: Literal["ok"]
    version: str


def build_router() -> APIRouter:
    router = APIRouter(tags=["meta"])

    @router.get("/health", operation_id="getHealth")
    async def health() -> Health:
        return Health(status="ok", version=__version__)

    return router
