"""Deterministic PDF/DOCX resume parser and ATS-friendly DOCX/Markdown exporter."""

from __future__ import annotations

import contextlib
import io
from dataclasses import dataclass
from typing import Any

from docx import Document
from pypdf import PdfReader

from app.modules.job_assistant.domain.resume_schema import (
    evaluate_resume_readability,
    extract_deterministic_resume_profile,
)


@dataclass(frozen=True, slots=True)
class ParsedResumeDocument:
    raw_text: str
    deterministic_profile: dict[str, Any]
    readability_report: dict[str, Any]


class ResumeDocumentParser:
    """Extracts text, structure metrics, and deterministic profile from PDF/DOCX/TXT bytes."""

    def parse_bytes(self, data: bytes, *, extension: str) -> ParsedResumeDocument:
        ext = extension.lower()
        page_count = 1
        table_count = 0
        image_count = 0
        is_scanned_pdf = False

        if ext == ".pdf":
            reader = PdfReader(io.BytesIO(data))
            page_count = max(1, len(reader.pages))
            page_texts: list[str] = []
            for page in reader.pages:
                text = page.extract_text() or ""
                page_texts.append(text.strip())
                with contextlib.suppress(Exception):
                    image_count += len(list(page.images))
            raw_text = "\n\n".join(t for t in page_texts if t).strip()
            if len(raw_text) < 40 and page_count >= 1:
                is_scanned_pdf = True
        elif ext == ".docx":
            doc = Document(io.BytesIO(data))
            parts: list[str] = []
            for para in doc.paragraphs:
                if para.text.strip():
                    parts.append(para.text.strip())
            table_count = len(doc.tables)
            for table in doc.tables:
                for row in table.rows:
                    cells = [c.text.strip() for c in row.cells if c.text.strip()]
                    if cells:
                        parts.append(" | ".join(cells))
            try:
                image_count = len(doc.inline_shapes)
            except Exception:
                image_count = 0
            raw_text = "\n".join(parts).strip()
            page_count = max(1, (len(raw_text.split()) // 450) + 1)
        else:
            raw_text = data.decode("utf-8", errors="replace").strip()
            page_count = max(1, (len(raw_text.split()) // 450) + 1)

        deterministic = extract_deterministic_resume_profile(raw_text)
        readability = evaluate_resume_readability(
            raw_text,
            page_count=page_count,
            table_count=table_count,
            image_count=image_count,
            is_scanned_pdf=is_scanned_pdf,
            file_extension=ext,
        )
        return ParsedResumeDocument(
            raw_text=raw_text,
            deterministic_profile=deterministic,
            readability_report=readability,
        )

    def parse_text(self, text: str) -> ParsedResumeDocument:
        return self.parse_bytes(text.encode("utf-8"), extension=".txt")


class ResumeDocumentExporter:
    """Exports any structured/tailored resume version to ATS-friendly DOCX or Markdown."""

    def to_markdown(self, label: str, profile: dict[str, Any], raw_text: str | None = None) -> str:
        name = str(profile.get("full_name") or label or "Resume").strip()
        contact_parts = [
            str(profile.get(k)).strip() for k in ("email", "phone", "location") if profile.get(k)
        ]
        links = [str(u) for u in (profile.get("links") or []) if u]
        lines: list[str] = [f"# {name}"]
        if contact_parts or links:
            lines.append(" | ".join(contact_parts + links[:3]))
        lines.append("")

        summary = str(profile.get("career_summary") or "").strip()
        if summary:
            lines.extend(["## Professional Summary", summary, ""])

        skills = list(profile.get("technical_skills") or profile.get("skills") or [])
        soft = list(profile.get("soft_skills") or [])
        if skills or soft:
            lines.append("## Skills")
            if skills:
                lines.append(f"- **Technical:** {', '.join(str(s) for s in skills)}")
            if soft:
                lines.append(f"- **Soft Skills:** {', '.join(str(s) for s in soft)}")
            lines.append("")

        history = list(profile.get("employment_history") or [])
        if history:
            lines.append("## Experience")
            for item in history:
                if isinstance(item, dict):
                    header = " — ".join(
                        str(item[k]) for k in ("title", "company", "dates") if item.get(k)
                    )
                    if header:
                        lines.append(f"### {header}")
                    for bullet in item.get("bullets") or []:
                        lines.append(f"- {bullet}")
                    if item.get("description"):
                        lines.append(f"- {item['description']}")
                else:
                    lines.append(f"- {item}")
            lines.append("")

        projects = list(profile.get("projects") or [])
        if projects:
            lines.append("## Projects")
            for proj in projects:
                if isinstance(proj, dict):
                    title = str(proj.get("title") or proj.get("name") or "Project")
                    desc = str(proj.get("description") or "")
                    lines.append(
                        f"- **{title}**: {desc}" if desc and desc != title else f"- {title}"
                    )
                else:
                    lines.append(f"- {proj}")
            lines.append("")

        education = list(profile.get("education") or [])
        if education:
            lines.append("## Education")
            for edu in education:
                if isinstance(edu, dict):
                    text = str(
                        edu.get("raw")
                        or " — ".join(
                            str(edu[k])
                            for k in ("degree", "field", "school", "institution")
                            if edu.get(k)
                        )
                    )
                    if text:
                        lines.append(f"- {text}")
                else:
                    lines.append(f"- {edu}")
            lines.append("")

        certs = list(profile.get("certifications") or [])
        if certs:
            lines.append("## Certifications")
            for cert in certs:
                lines.append(f"- {cert}")
            lines.append("")

        if len(lines) <= 3 and raw_text:
            return raw_text
        return "\n".join(lines).strip() + "\n"

    def to_docx_bytes(
        self, label: str, profile: dict[str, Any], raw_text: str | None = None
    ) -> bytes:
        doc = Document()
        name = str(profile.get("full_name") or label or "Resume").strip()
        doc.add_heading(name, level=0)

        contact_parts = [
            str(profile.get(k)).strip() for k in ("email", "phone", "location") if profile.get(k)
        ]
        links = [str(u) for u in (profile.get("links") or []) if u]
        if contact_parts or links:
            doc.add_paragraph(" | ".join(contact_parts + links[:3]))

        summary = str(profile.get("career_summary") or "").strip()
        if summary:
            doc.add_heading("Professional Summary", level=1)
            doc.add_paragraph(summary)

        skills = list(profile.get("technical_skills") or profile.get("skills") or [])
        soft = list(profile.get("soft_skills") or [])
        if skills or soft:
            doc.add_heading("Skills", level=1)
            if skills:
                doc.add_paragraph(f"Technical: {', '.join(str(s) for s in skills)}")
            if soft:
                doc.add_paragraph(f"Soft Skills: {', '.join(str(s) for s in soft)}")

        history = list(profile.get("employment_history") or [])
        if history:
            doc.add_heading("Experience", level=1)
            for item in history:
                if isinstance(item, dict):
                    header = " — ".join(
                        str(item[k]) for k in ("title", "company", "dates") if item.get(k)
                    )
                    if header:
                        doc.add_heading(header, level=2)
                    for bullet in item.get("bullets") or []:
                        doc.add_paragraph(str(bullet), style="List Bullet")
                    if item.get("description"):
                        doc.add_paragraph(str(item["description"]), style="List Bullet")
                else:
                    doc.add_paragraph(str(item), style="List Bullet")

        projects = list(profile.get("projects") or [])
        if projects:
            doc.add_heading("Projects", level=1)
            for proj in projects:
                if isinstance(proj, dict):
                    title = str(proj.get("title") or proj.get("name") or "Project")
                    desc = str(proj.get("description") or "")
                    text = f"{title}: {desc}" if desc and desc != title else title
                    doc.add_paragraph(text, style="List Bullet")
                else:
                    doc.add_paragraph(str(proj), style="List Bullet")

        education = list(profile.get("education") or [])
        if education:
            doc.add_heading("Education", level=1)
            for edu in education:
                if isinstance(edu, dict):
                    text = str(
                        edu.get("raw")
                        or " — ".join(
                            str(edu[k])
                            for k in ("degree", "field", "school", "institution")
                            if edu.get(k)
                        )
                    )
                    if text:
                        doc.add_paragraph(text, style="List Bullet")
                else:
                    doc.add_paragraph(str(edu), style="List Bullet")

        certs = list(profile.get("certifications") or [])
        if certs:
            doc.add_heading("Certifications", level=1)
            for cert in certs:
                doc.add_paragraph(str(cert), style="List Bullet")

        if not (summary or skills or history or projects or education) and raw_text:
            for line in raw_text.splitlines():
                if line.strip():
                    doc.add_paragraph(line.strip())

        buf = io.BytesIO()
        doc.save(buf)
        return buf.getvalue()
