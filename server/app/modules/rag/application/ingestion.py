"""Markdown-aware frontmatter parser and section chunker for RAG product knowledge."""

from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml

from app.modules.rag.application.ports import ProductChunkInput

_HEADING_RE = re.compile(r"^(#{1,3})\s+(.+?)\s*$")
_FENCE_RE = re.compile(r"^```")

DOC_TYPE_TO_SOURCE: dict[str, str] = {
    "tool_documentation": "product.tools",
    "navigation_guide": "product.guides",
    "product_overview": "product.overview",
    "architecture": "product.overview",
    "workflow": "product.workflows",
    "integration": "product.guides",
    "api_reference": "product.api",
    "database_schema": "product.database",
    "configuration": "product.guides",
    "troubleshooting": "product.troubleshooting",
    "security": "product.guides",
    "glossary": "product.guides",
    "coverage_report": "product.overview",
}


@dataclass(frozen=True, slots=True)
class ParsedKnowledgeDoc:
    document_id: str
    source_id: str
    rel_path: str
    content_hash: str
    metadata: dict[str, Any]
    body: str


def _parse_frontmatter(raw: str) -> tuple[dict[str, Any], str]:
    if not raw.startswith("---"):
        return {}, raw
    lines = raw.splitlines()
    end_idx: int | None = None
    for idx in range(1, len(lines)):
        if lines[idx].strip() == "---":
            end_idx = idx
            break
    if end_idx is None:
        return {}, raw
    header_text = "\n".join(lines[1:end_idx])
    body_text = "\n".join(lines[end_idx + 1 :]).lstrip("\n")
    loaded = yaml.safe_load(header_text)
    meta = loaded if isinstance(loaded, dict) else {}
    return {str(k): v for k, v in meta.items()}, body_text


def parse_markdown_document(path: Path, root: Path) -> ParsedKnowledgeDoc:
    raw = path.read_text(encoding="utf-8")
    rel_path = path.relative_to(root).as_posix()
    content_hash = hashlib.sha256(raw.encode("utf-8")).hexdigest()
    meta, body = _parse_frontmatter(raw)

    doc_type = str(meta.get("document_type") or "product_overview")
    source_id = DOC_TYPE_TO_SOURCE.get(doc_type, "product.guides")
    fallback_id = rel_path.removesuffix(".md").replace("/", "_")
    document_id = str(meta.get("document_id") or fallback_id)[:160]

    normalized_meta: dict[str, Any] = {
        "document_id": document_id,
        "document_type": doc_type,
        "module": str(meta.get("module") or "platform"),
        "tool": str(meta.get("tool") or ""),
        "tool_name": str(meta.get("tool_name") or ""),
        "category": str(meta.get("category") or ""),
        "subcategory": str(meta.get("subcategory") or ""),
        "route": str(meta.get("route") or ""),
        "implementation_status": str(meta.get("implementation_status") or "implemented"),
        "source_path": rel_path,
    }
    return ParsedKnowledgeDoc(
        document_id=document_id,
        source_id=source_id,
        rel_path=rel_path,
        content_hash=content_hash,
        metadata=normalized_meta,
        body=body,
    )


def discover_markdown_files(root: Path) -> list[Path]:
    if not root.exists():
        return []
    return sorted(p for p in root.rglob("*.md") if p.is_file())


def _split_sections(body: str) -> list[tuple[str, str]]:
    """Splits Markdown body into (section_heading, content) pairs while preserving code fences."""
    sections: list[tuple[str, list[str]]] = []
    current_heading = "Overview"
    current_lines: list[str] = []
    in_fence = False

    for line in body.splitlines():
        if _FENCE_RE.match(line.strip()):
            in_fence = not in_fence
            current_lines.append(line)
            continue
        if not in_fence:
            match = _HEADING_RE.match(line)
            if match:
                heading_text = match.group(2).strip()
                if current_lines and any(item.strip() for item in current_lines):
                    sections.append((current_heading, current_lines))
                current_heading = heading_text[:200]
                current_lines = [line]
                continue
        current_lines.append(line)

    if current_lines and any(item.strip() for item in current_lines):
        sections.append((current_heading, current_lines))

    return [(title, "\n".join(lines).strip()) for title, lines in sections if lines]


def _split_long_section(text: str, *, max_chars: int, overlap_chars: int) -> list[str]:
    if len(text) <= max_chars:
        return [text]

    blocks: list[str] = []
    cur: list[str] = []
    in_fence = False
    for line in text.splitlines():
        if _FENCE_RE.match(line.strip()):
            in_fence = not in_fence
            cur.append(line)
            continue
        if not in_fence and not line.strip() and cur:
            blocks.append("\n".join(cur).strip())
            cur = []
        else:
            cur.append(line)
    if cur:
        blocks.append("\n".join(cur).strip())

    pieces: list[str] = []
    buf = ""
    for block in blocks:
        candidate = f"{buf}\n\n{block}".strip() if buf else block
        if len(candidate) <= max_chars:
            buf = candidate
            continue
        if buf:
            pieces.append(buf)
            tail = buf[-overlap_chars:].lstrip() if overlap_chars > 0 else ""
            if len(block) <= max_chars:
                combined = f"{tail}\n\n{block}".strip() if tail else block
                buf = combined if len(combined) <= max_chars else block
                continue
            buf = ""
        # Oversized single block (e.g. long table or code block) — slice cleanly on newlines
        start = 0
        step = max(max_chars - overlap_chars, 200)
        while start < len(block):
            end = min(len(block), start + max_chars)
            if end < len(block):
                nl = block.rfind("\n", start + step // 2, end)
                if nl > start:
                    end = nl
            piece = block[start:end].strip()
            if piece:
                pieces.append(piece)
            if end >= len(block):
                break
            start = max(end - overlap_chars, start + 1)
        buf = ""
    if buf:
        pieces.append(buf)
    return [p for p in pieces if p]


def _context_prefix(doc: ParsedKnowledgeDoc, section_title: str) -> str:
    tool_name = str(doc.metadata.get("tool_name") or "").strip()
    tool_id = str(doc.metadata.get("tool") or "").strip()
    route = str(doc.metadata.get("route") or "").strip()
    doc_type = str(doc.metadata.get("document_type") or "").strip()

    parts: list[str] = []
    if tool_name and tool_id:
        parts.append(f"Tool: {tool_name} ({tool_id})")
    elif tool_id:
        parts.append(f"Tool: {tool_id}")
    else:
        parts.append(f"Document: {doc.document_id}")
    if route:
        route_fmt = route if route.startswith(("#", "/api/")) else f"#{route}"
        parts.append(f"Route: {route_fmt}")
    if doc_type:
        parts.append(f"Type: {doc_type}")
    parts.append(f"Section: {section_title}")
    return "[" + " | ".join(parts) + "]"


def chunk_markdown_document(
    doc: ParsedKnowledgeDoc,
    *,
    max_chars: int = 1050,
    overlap_chars: int = 150,
) -> list[ProductChunkInput]:
    sections = _split_sections(doc.body)
    if not sections and doc.body.strip():
        sections = [("Overview", doc.body.strip())]

    out: list[ProductChunkInput] = []
    position = 0
    for section_title, section_text in sections:
        prefix = _context_prefix(doc, section_title)
        body_budget = max(max_chars - len(prefix) - 2, 300)
        segments = _split_long_section(
            section_text, max_chars=body_budget, overlap_chars=overlap_chars
        )
        for seg in segments:
            chunk_text = f"{prefix}\n{seg}"
            meta = {
                **doc.metadata,
                "section_title": section_title,
                "chunk_position": position,
            }
            out.append(
                ProductChunkInput(
                    position=position,
                    section_title=section_title[:200],
                    text=chunk_text,
                    metadata=meta,
                )
            )
            position += 1
    return out
