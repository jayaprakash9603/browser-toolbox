---
document_id: product_overview
document_type: product_overview
module: platform
tool: browser_toolbox
category: platform
subcategory: overview
route: /
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - package.json
  - manifest.config.ts
  - src/app/App.tsx
  - src/modules/index.ts
  - server/app/main.py
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Browser Tool Box (One Panel) — Product Overview

## What Is Browser Tool Box?

**One Panel** (repository package `browser-toolbox`, version `1.3.0`) is a local-first Chrome and Firefox browser extension plus optional Python FastAPI backend that consolidates **99 productivity, developer, QA, design, web, security, privacy, media, and career tools** into a single side-panel workbench.

## Core Design Principles

- **Local-First & Privacy-Preserving**: 96 of 99 tools run 100% locally inside the browser with zero server requirement.
- **Optional Local Backend**: 3 backend-powered tools (`career.job-assistant`, `ai.assistant`, `admin.console`) connect to a self-hosted Python 3.12 FastAPI server (`server/`, **18 modular plugins**, **214 OpenAPI endpoints**, **56 SQLAlchemy tables**) with SQLite/MySQL persistence, local Ollama LLM/embeddings, and hybrid HNSW + BM25 RAG search.
- **Extension Surfaces**:
  - **Chrome Side Panel** (`side_panel.default_path: index.html`) — primary persistent sidebar workspace.
  - **Firefox Sidebar** (`sidebar_action.default_panel: index.html`) — native Firefox sidebar support.
  - **Extension Tab Fallback** (`src/platform/panel.ts`) — opens in a full browser tab when side panel is unavailable or when clicking "Open in new tab" inside `ToolPage`.
  - **Chrome DevTools Panel** (`devtools.html`) — hosts HTTP Interceptor and Selector Studio inside DevTools.
  - **Dedicated Tool Pages**: `simulator.html`, `draw.html`, `page-draw.html`, `recorder.html`, `script-sandbox.html`.
  - **Toolbar Action**: Clicking the extension icon opens the panel directly (there is no separate small action popup).

## Tool Categories & Home Sections

Browser Tool Box organizes its **99 tools** across **5 primary Home workbench sections**, the **Career** home section (when backend is connected), **24 categories**, and **11 multi-tool workspaces**:

- **Develop & QA** (`develop-qa`): Format, inspect, test and debug code, APIs and pages. (10 primary tools)
- **Design & Accessibility** (`design-accessibility`): Colors, palettes, CSS, responsive previews and layout debugging. (7 primary tools)
- **Web & Security** (`web-security`): Links, SEO, site technology, scraping and browser protection. (8 primary tools)
- **Productivity & Browser** (`productivity-browser`): Tabs, notes, tasks, autofill and everyday browser workflow. (18 primary tools)
- **Files, Media & Utilities** (`files-media`): Images, screenshots, recordings, documents, conversions and codes. (10 primary tools)
- **Career** (`career` home section): Backend-backed career tools (`career.job-assistant`, plus embedded `ai.assistant`).

## Related Documents

- [Complete Navigation & User Guide](product/navigation.md)
- [System Architecture](product/architecture.md)
- [Job Assistant Tool Guide](product/tools/career_job_assistant.md)
- [AI Assistant Tool Guide](product/tools/ai_assistant.md)
- [Coverage Report](coverage_report.md)
