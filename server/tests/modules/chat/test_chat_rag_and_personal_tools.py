from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator, Mapping
from pathlib import Path
from typing import Any

from app.modules.ai.api import LLMRequest
from app.modules.chat.api import CHAT_SERVICE
from app.modules.rag.api import RAG_SERVICE
from tests.support import client, signed_in


class _RecordingStream:
    """Captures the exact LLMRequest sent by ChatService and yields a short grounded reply."""

    def __init__(self) -> None:
        self.requests: list[LLMRequest] = []

    async def stream(self, request: LLMRequest) -> AsyncIterator[str]:
        self.requests.append(request)
        yield "Grounded response ready."


def _seed_product_docs(root: Path) -> None:
    (root / "tools").mkdir(parents=True, exist_ok=True)
    (root / "tools" / "design.color-picker.md").write_text(
        """---
document_type: tool_documentation
tool: design.color-picker
tool_name: Color Picker
category: Design
route: /tools/design.color-picker
source_id: product.tools
keywords: [color, picker, eyedropper, hex]
---

# Color Picker

## How to Find and Open
Open **Design -> Color Picker** from Home, Command Palette (`Ctrl+K`), or
`#/tools/design.color-picker`.

## Step-by-Step User Guide
1. Click **Pick Color** to sample any pixel on the page.
2. Copy HEX, RGB, or HSL directly from the swatch card.
""",
        encoding="utf-8",
    )


def test_chat_streams_grounded_product_rag_and_live_personal_ja_data(tmp_path: Path) -> None:
    corpus_dir = tmp_path / "rag_knowledge"
    vectors_dir = tmp_path / "vectors"
    _seed_product_docs(corpus_dir)

    modules: Mapping[str, Mapping[str, Any]] = {
        "ai": {"enabled": True, "provider": "fake", "vector_index_dir": str(vectors_dir)},
        "rag": {"enabled": True},
        "chat": {"enabled": True},
        "job_assistant": {"enabled": True},
    }
    recorder = _RecordingStream()

    with client(modules) as api:
        container = api.app.state.container  # type: ignore[attr-defined]
        chat_service = container.resolve(CHAT_SERVICE)
        chat_service._stream = recorder

        rag = container.resolve(RAG_SERVICE)
        asyncio.run(rag.ingest_product_directory(corpus_dir))

        alice = signed_in(api, email="chat-alice@example.com")
        bob = signed_in(api, email="chat-bob@example.com")

        # Seed 2 applications for Alice (with a secret-looking note to verify redaction)
        r1 = api.post(
            "/api/v1/ja/applications",
            json={
                "company_name": "OrbitalAI",
                "title": "ML Platform Engineer",
                "status": "applied",
                "notes": "Do not leak sk_live_1234567890abcdef12345678",
            },
            headers=alice,
        )
        assert r1.status_code == 201, r1.text

        r2 = api.post(
            "/api/v1/ja/applications",
            json={
                "company_name": "Northstar Systems",
                "title": "Backend Engineer",
                "status": "rejected",
            },
            headers=alice,
        )
        assert r2.status_code == 201, r2.text

        # 1. Product navigation / user-guide question -> grounded in product RAG
        conv1 = api.post("/api/v1/chat/conversations", json={}, headers=alice).json()["id"]
        stream1 = api.post(
            f"/api/v1/chat/conversations/{conv1}/messages",
            json={"content": "How do I open and use Color Picker?"},
            headers=alice,
        )
        assert stream1.status_code == 200, stream1.text
        assert '"phase": "searching"' in stream1.text
        assert '"phase": "thinking"' in stream1.text
        assert '"phase": "generating"' in stream1.text
        assert "Grounded response ready." in stream1.text

        system_prompt_1 = recorder.requests[-1].messages[0].content
        user_grounding = next(
            m.content
            for m in recorder.requests[-1].messages
            if m.role == "user" and "retrieved Browser Tool Box" in m.content
        )
        assert "Browser Tool Box" in system_prompt_1
        assert "#/tools/design.color-picker" in user_grounding
        assert "Pick Color" in user_grounding
        assert recorder.requests[-1].max_tokens == 1024

        # 2. Personal Job Assistant query for Alice -> invokes live ja.* SQL tools
        conv2 = api.post("/api/v1/chat/conversations", json={}, headers=alice).json()["id"]
        stream2 = api.post(
            f"/api/v1/chat/conversations/{conv2}/messages",
            json={"content": "How many applications do I have and which company rejected me?"},
            headers=alice,
        )
        assert stream2.status_code == 200, stream2.text
        assert "Querying your Job Assistant data" in stream2.text

        system_prompt_2 = recorder.requests[-1].messages[0].content
        assert "Live Personal Job Assistant Database Results" in system_prompt_2
        assert "Total applications: 2" in system_prompt_2
        assert "OrbitalAI" in system_prompt_2
        assert "Northstar Systems" in system_prompt_2
        assert "sk_live_1234567890abcdef12345678" not in system_prompt_2

        # 3. Same personal query for Bob -> sees 0 applications, ZERO leakage from Alice
        conv3 = api.post("/api/v1/chat/conversations", json={}, headers=bob).json()["id"]
        stream3 = api.post(
            f"/api/v1/chat/conversations/{conv3}/messages",
            json={"content": "How many job applications do I have?"},
            headers=bob,
        )
        assert stream3.status_code == 200, stream3.text
        system_prompt_3 = recorder.requests[-1].messages[0].content
        assert "Total applications: 0" in system_prompt_3
        assert "OrbitalAI" not in system_prompt_3
        assert "Northstar Systems" not in system_prompt_3
