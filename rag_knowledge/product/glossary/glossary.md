---
document_id: product_glossary
document_type: glossary
module: platform
tool: browser_toolbox
category: platform
subcategory: glossary
route: /
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - src/core/registry/types.ts
  - src/core/features/contribution.ts
  - src/core/registry/workspaces.ts
  - server/app/core/plugins/module.py
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Browser Tool Box (One Panel) — Glossary

- **One Panel / Browser Tool Box**: The Chrome/Firefox extension and optional local FastAPI backend in this repository.
- **Side Panel / Sidebar**: The persistent browser sidebar (`index.html`) where all 99 tools run.
- **Command Palette**: Quick launcher (`Ctrl+K` / `Cmd+K`) searching all tools, aliases, keywords, settings, and deep-linked tool tabs.
- **Home Section**: Top-level curated grouping on the Home page (`Develop & QA`, `Design & Accessibility`, `Web & Security`, `Productivity & Browser`, `Files, Media & Utilities`, and `Career`).
- **Workspace**: A multi-tool tabbed shell (`src/core/registry/workspaces.ts`) grouping related tools (e.g., `developer.formatter-studio` hosts JSON, XML, YAML, SQL, Regex, and UUID).
- **Feature Contribution (`defineFeature`)**: Backend-gated extension feature bundle (`src/tools/*/*/contribution.ts`) that appears only when the backend capability manifest enables it.
- **Site Access Bar (`SiteAccessBar`)**: In-tool banner prompting the user to grant optional per-site host permission for tools that inspect or modify the active web page.
- **Capability Manifest**: Backend payload from `/api/v1/meta/capabilities` telling the extension which server modules and feature flags are enabled for the signed-in user.
- **Product Knowledge RAG**: Shared hybrid vector (HNSW) + BM25 index built from `rag_knowledge/` via `npm run rag:ingest`, powering tool navigation and user-guide answers.
- **Live Personal Chat Tools (`CHAT_TOOLS`)**: Backend read-only query handlers contributed by `job_assistant` so the AI Assistant answers personal application questions directly from live SQL tables.
