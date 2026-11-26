from __future__ import annotations

import asyncio
import subprocess
import sys
from collections.abc import Mapping
from pathlib import Path
from typing import Any

from app.modules.rag.api import RAG_SERVICE
from app.modules.rag.application.ingestion import (
    chunk_markdown_document,
    parse_markdown_document,
)
from tests.support import client, signed_in


def _write_sample_corpus(root: Path) -> None:
    (root / "tools").mkdir(parents=True, exist_ok=True)
    (root / "workflows").mkdir(parents=True, exist_ok=True)

    (root / "tools" / "design.color-picker.md").write_text(
        """---
document_type: tool_documentation
tool: design.color-picker
tool_name: Color Picker
category: Design
route: /tools/design.color-picker
source_id: product.tools
keywords: [color, eyedropper, hex, rgb, hsl, palette]
---

# Color Picker (`design.color-picker`)

## How to Find and Open
- Open **One Panel Home** and select **Design -> Color Picker**.
- Or press `Ctrl+K` / `Cmd+K` in the Command Palette and search **Color Picker**.
- Direct hash route: `#/tools/design.color-picker`.

## Step-by-Step User Guide
1. Click **Pick Color** to activate the Chrome EyeDropper on any visible webpage pixel.
2. Inspect converted HEX, RGB, HSL, and OKLCH formats immediately.
3. Click any format value to copy it to your clipboard or save to your recent swatch history.
""",
        encoding="utf-8",
    )

    (root / "workflows" / "job_assistant_workflows.md").write_text(
        """---
document_type: workflow
tool: career.job-assistant
tool_name: Job Assistant
category: Career
route: /tools/career.job-assistant
source_id: product.workflows
keywords: [kanban, applications, pipeline, drag, drop, interview, tracking]
---

# Job Assistant End-to-End Workflows

## Kanban Application Pipeline Workflow
1. Open **Job Assistant** at `#/tools/career.job-assistant` and switch to the **Kanban** tab.
2. Drag cards across pipeline columns: Saved, Applied, Screening, Interviewing, Offer, Rejected.
3. Every column transition invokes `POST /api/v1/ja/applications/{id}/transition` and logs an event.
""",
        encoding="utf-8",
    )


def test_markdown_frontmatter_and_section_chunking(tmp_path: Path) -> None:
    _write_sample_corpus(tmp_path)
    doc = parse_markdown_document(tmp_path / "tools" / "design.color-picker.md", tmp_path)
    assert doc.document_id == "tools_design.color-picker"
    assert doc.source_id == "product.tools"
    assert doc.metadata["tool"] == "design.color-picker"
    assert doc.metadata["tool_name"] == "Color Picker"
    assert len(doc.content_hash) == 64

    chunks = chunk_markdown_document(doc, max_chars=400, overlap_chars=60)
    assert len(chunks) >= 2
    assert all("Tool: Color Picker (design.color-picker)" in c.text for c in chunks)
    assert all("Route: #/tools/design.color-picker" in c.text for c in chunks)
    sections = {c.section_title for c in chunks}
    assert "How to Find and Open" in sections
    assert "Step-by-Step User Guide" in sections


def test_product_ingestion_incremental_hybrid_search_and_isolation(tmp_path: Path) -> None:
    corpus_dir = tmp_path / "rag_knowledge"
    vectors_dir = tmp_path / "vectors"
    _write_sample_corpus(corpus_dir)

    modules: Mapping[str, Mapping[str, Any]] = {
        "ai": {
            "enabled": True,
            "provider": "fake",
            "vector_index_dir": str(vectors_dir),
        },
        "rag": {"enabled": True},
    }
    with client(modules) as api:
        user_a = signed_in(api, email="alice@example.com")
        user_b = signed_in(api, email="bob@example.com")
        rag = api.app.state.container.resolve(RAG_SERVICE)  # type: ignore[attr-defined]

        # 1. Dry-run plans without mutating
        dry = asyncio.run(rag.ingest_product_directory(corpus_dir, dry_run=True))
        assert dry.docs_scanned == 2
        assert dry.docs_indexed == 2
        assert dry.embedder_backend == "dry_run"

        # 2. Initial ingest writes SQLite rows + LocalHnswVectorStore namespace
        first = asyncio.run(rag.ingest_product_directory(corpus_dir))
        assert first.docs_scanned == 2
        assert first.docs_indexed == 2
        assert first.docs_skipped == 0
        assert first.chunks_written >= 3
        assert (vectors_dir / "rag_product.json").is_file()

        # 3. Incremental second run skips all unchanged docs
        second = asyncio.run(rag.ingest_product_directory(corpus_dir))
        assert second.docs_indexed == 0
        assert second.docs_skipped == 2
        assert second.chunks_written == 0

        # 4. Product status endpoint works for authenticated users
        status_resp = api.get("/api/v1/rag/product/status", headers=user_a)
        assert status_resp.status_code == 200, status_resp.text
        status_rows = status_resp.json()
        source_ids = {row["source_id"] for row in status_rows}
        assert "product.tools" in source_ids
        assert "product.workflows" in source_ids
        assert all(row["chunks_pending_embed"] == 0 for row in status_rows)

        # 5. Hybrid product search ranks exact tool guide & workflow first
        cp_resp = api.post(
            "/api/v1/rag/search",
            json={"query": "how do I open and use Color Picker", "scope": "product", "limit": 4},
            headers=user_a,
        )
        assert cp_resp.status_code == 200, cp_resp.text
        cp_hits = cp_resp.json()["hits"]
        assert cp_hits
        assert cp_hits[0]["document_id"] == "tools_design.color-picker"

        kb_resp = api.post(
            "/api/v1/rag/search",
            json={
                "query": "how does Job Assistant Kanban pipeline work",
                "scope": "product",
                "limit": 4,
            },
            headers=user_a,
        )
        assert kb_resp.status_code == 200, kb_resp.text
        kb_hits = kb_resp.json()["hits"]
        assert kb_hits
        assert kb_hits[0]["document_id"] == "workflows_job_assistant_workflows"

        # 6. User-scoped chunks remain isolated from other users and from scope="product"
        idx = api.post(
            "/api/v1/rag/index",
            json={
                "source_id": "builtin.notes",
                "document_id": "alice-secret-note",
                "chunks": ["Alice private interview notes for QuantumWidgets."],
            },
            headers=user_a,
        )
        assert idx.status_code == 200, idx.text

        bob_user_search = api.post(
            "/api/v1/rag/search",
            json={"query": "QuantumWidgets", "scope": "user", "limit": 5},
            headers=user_b,
        )
        assert bob_user_search.status_code == 200
        assert bob_user_search.json()["hits"] == []

        alice_all = api.post(
            "/api/v1/rag/search",
            json={"query": "QuantumWidgets", "scope": "all", "limit": 5},
            headers=user_a,
        )
        assert alice_all.status_code == 200
        assert any(h["document_id"] == "alice-secret-note" for h in alice_all.json()["hits"])

        # 7. Deleting a markdown file prunes its chunks on re-ingest
        (corpus_dir / "workflows" / "job_assistant_workflows.md").unlink()
        pruned = asyncio.run(rag.ingest_product_directory(corpus_dir))
        assert pruned.docs_deleted == 1
        assert pruned.docs_skipped == 1


def test_cli_rag_ingest_dry_run_and_status(tmp_path: Path) -> None:
    corpus_dir = tmp_path / "rag_knowledge"
    _write_sample_corpus(corpus_dir)
    python = sys.executable
    ingest = subprocess.run(  # noqa: S603
        [python, "-m", "app.cli", "rag", "ingest", "--dry-run", "--path", str(corpus_dir)],
        capture_output=True,
        text=True,
        check=False,
    )
    assert ingest.returncode == 0, ingest.stderr or ingest.stdout
    assert "docs scanned    2" in ingest.stdout

    status = subprocess.run(  # noqa: S603
        [python, "-m", "app.cli", "rag", "status"],
        capture_output=True,
        text=True,
        check=False,
    )
    assert status.returncode == 0, status.stderr or status.stdout
    assert "documents" in status.stdout.lower()
