---
document_id: codebase_coverage_report
document_type: coverage_report
module: platform
tool: browser_toolbox
category: platform
subcategory: coverage
route: /
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - scripts/rag/discover.mjs
  - scripts/rag/inspect_server.py
  - scripts/rag/generate-knowledge.mjs
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Browser Tool Box — Codebase Discovery & Coverage Report

- **Generated At**: `2026-11-26T16:37:57.229Z`
- **Application Version**: `1.3.0`
- **Generated RAG Documents**: 130

## Discovered Totals

- **Frontend Source Files Scanned**: 2214 (`src/**`)
- **Frontend Registered Tools Discovered**: 99 (matched against 99 `src/tools/**/Tool.tsx` files)
- **Home Workbench Sections**: 5 + `career` home section
- **Tool Categories**: 24
- **Multi-Tool Workspaces**: 11
- **Extension Background Subsystems**: 52
- **Extension Message Types**: 251
- **Backend Python Files Inspected**: 343 (`server/app/**`) + 44 test files
- **Backend Modules Discovered**: 18
- **Backend OpenAPI Endpoints Discovered**: 214
- **Database Tables Discovered**: 56

## Explicitly Excluded Files & Directories

- **`vendor/mobile-simulator/**`** (218 files): Frozen vendored upstream Mobile Simulator core (read-only rule; documented via src/tools/design/responsive-viewer and src/simulator-host/)
- **`public/frames/**`** (238 files): Synced static device frame assets from vendored Mobile Simulator
- **`server/.env`** (1 files): Local runtime secrets excluded from RAG knowledge
- **`server/var/**`** (excluded tree): Runtime SQLite DB, HNSW vector index, and uploaded files
- **`node_modules/**, server/.venv/**, dist/**`** (excluded tree): Third-party dependencies and build outputs

## Unregistered / Legacy Tool Entry Files Found

- `src/tools/ai/assistant/Tool.tsx` — present on disk as a legacy component; `developer.timestamp-toolkit` currently loads `src/tools/datetime/datetime-toolkit/Tool.tsx` and `LEGACY_TOOL_ROUTES` redirects `/tools/developer/timestamp-toolkit` to `datetime.toolkit`.
- `src/tools/developer/timestamp-toolkit/Tool.tsx` — present on disk as a legacy component; `developer.timestamp-toolkit` currently loads `src/tools/datetime/datetime-toolkit/Tool.tsx` and `LEGACY_TOOL_ROUTES` redirects `/tools/developer/timestamp-toolkit` to `datetime.toolkit`.

## Verified Implemented vs Stubbed Matrix (Job Assistant & Backend Integrations)

- **Implemented End-to-End**: All 96 local browser tools, Job Assistant Kanban/List/Quick Add/Transition/Undo, Dashboard live SQL KPIs, Job Intelligence pipeline (`POST /api/v1/ja/detect`, `/ja/application-events`, `/ja/scrape`, `/ja/analyze`, `/ja/detection-settings`, `/ja/review-queue`, `/ja/analytics`), Client-side Job Portal Detector & confidence scoring, Ollama chat & embeddings (`AiBackedEmbedder`), Hybrid HNSW+BM25 Product RAG, Live personal Job Assistant Chat Tools, Admin Console, Auth & AES-GCM refresh token flow.
- **Stubbed / Partial (Explicitly Documented as Limitations)**:
  - Email transport uses `ImapStubProvider` and Gmail OAuth (`POST /api/v1/email/gmail/auth-url`) is not registered yet (though pure-domain `email/domain/classifier.py` and `matcher.py` + `em_messages` schema are present).
  - `GET /api/v1/export/applications.xlsx` is not registered yet (only stub `POST /api/v1/export/jobs.csv` exists).
  - Discovery feeds (`remotive`, `greenhouse_rss`, `lever_feed`) return synthetic stub listings while DB persistence/dedupe works.
  - Scheduled tasks `job_assistant.reminders.due` and `job_assistant.applications.auto_ghost` currently only log `status="checked"` (while `job.enrich`, `ai.retry_pending`, and `dashboard.rollup` execute real logic).
  - `AtsKeywordsPanel.tsx` and `capture/extractors/generic.ts` exist on disk but are not yet mounted in `JobAssistantTool`.
  - `ProfilePanel` is read-only (`GET /api/v1/ja/profile/autofill-memory`); `ResumePanel` stores text summaries without binary file upload.

## Discovered Tool Catalog (All 99 Tools)

- **Accessibility Quick Check** (`accessibility.toolkit`) — route `#/tools/accessibility/toolkit` | category `accessibility` | section `design-accessibility` -> `product/tools/accessibility_toolkit.md`
- **Admin console** (`admin.console`) — route `#/admin` | category `productivity` | section `productivity-browser` -> `product/tools/admin_console.md`
- **AI Assistant** (`ai.assistant`) — route `#/career/job-assistant?tab=assistant` | category `ai` | section `productivity-browser` -> `product/tools/ai_assistant.md`
- **HTTP Interceptor** (`api.http-interceptor`) — route `#/tools/api/http-interceptor` | category `api` | section `develop-qa` -> `product/tools/api_http_interceptor.md`
- **API Request Builder** (`api.request-builder`) — route `#/tools/api/request-builder` | category `api` | section `develop-qa` -> `product/tools/api_request_builder.md`
- **Download Manager** (`browser.download-manager`) — route `#/tools/browser/download-manager` | category `browser` | section `productivity-browser` -> `product/tools/browser_download_manager.md`
- **History Manager** (`browser.history-manager`) — route `#/tools/browser/history-manager` | category `browser` | section `productivity-browser` -> `product/tools/browser_history_manager.md`
- **Internet Monitor** (`browser.internet-monitor`) — route `#/tools/browser/internet-monitor` | category `browser` | section `productivity-browser` -> `product/tools/browser_internet_monitor.md`
- **Picture-in-Picture** (`browser.picture-in-picture`) — route `#/tools/browser/picture-in-picture` | category `browser` | section `productivity-browser` -> `product/tools/browser_picture_in_picture.md`
- **Speed Test** (`browser.speed-test`) — route `#/tools/browser/speed-test` | category `browser` | section `productivity-browser` -> `product/tools/browser_speed_test.md`
- **Browser Toolkit** (`browser.toolkit`) — route `#/tools/browser/toolkit` | category `browser` | section `productivity-browser` -> `product/tools/browser_toolkit.md`
- **Number Base Converter** (`calculators.base-converter`) — route `#/tools/calculators/base-converter` | category `calculators` | section `files-media` -> `product/tools/calculators_base_converter.md`
- **Unit Converter** (`calculators.unit-converter`) — route `#/tools/calculators/unit-converter` | category `calculators` | section `files-media` -> `product/tools/calculators_unit_converter.md`
- **Job Assistant** (`career.job-assistant`) — route `#/career/job-assistant` | category `career` | section `productivity-browser` -> `product/tools/career_job_assistant.md`
- **Clipboard Manager** (`clipboard.manager`) — route `#/tools/clipboard/manager` | category `clipboard` | section `productivity-browser` -> `product/tools/clipboard_manager.md`
- **Data Scraper** (`data.data-scraper`) — route `#/tools/data/data-scraper` | category `data` | section `web-security` -> `product/tools/data_data_scraper.md`
- **Universal Converter** (`data.universal-converter`) — route `#/tools/data/universal-converter` | category `data` | section `files-media` -> `product/tools/data_universal_converter.md`
- **Date & Time Toolkit** (`datetime.toolkit`) — route `#/tools/datetime/toolkit` | category `datetime` | section `productivity-browser` -> `product/tools/datetime_toolkit.md`
- **Color Converter** (`design.color-converter`) — route `#/tools/design/color-converter` | category `design` | section `design-accessibility` -> `product/tools/design_color_converter.md`
- **Color Picker** (`design.color-picker`) — route `#/tools/design/color-picker` | category `design` | section `design-accessibility` -> `product/tools/design_color_picker.md`
- **Contrast Checker** (`design.contrast-checker`) — route `#/tools/design/contrast-checker` | category `design` | section `design-accessibility` -> `product/tools/design_contrast_checker.md`
- **CSS & Color Studio** (`design.css-color-studio`) — route `#/tools/design/css-color-studio` | category `design` | section `design-accessibility` -> `product/tools/design_css_color_studio.md`
- **CSS Generator** (`design.css-generator`) — route `#/tools/design/css-generator` | category `design` | section `design-accessibility` -> `product/tools/design_css_generator.md`
- **Draw** (`design.draw`) — route `#/tools/design/draw` | category `design` | section `design-accessibility` -> `product/tools/design_draw.md`
- **Font Inspector** (`design.font-inspector`) — route `#/tools/design/font-inspector` | category `design` | section `design-accessibility` -> `product/tools/design_font_inspector.md`
- **Layout Wireframe** (`design.layout-wireframe`) — route `#/tools/design/layout-wireframe` | category `design` | section `design-accessibility` -> `product/tools/design_layout_wireframe.md`
- **Palette Generator** (`design.palette-generator`) — route `#/tools/design/palette-generator` | category `design` | section `design-accessibility` -> `product/tools/design_palette_generator.md`
- **Responsive Viewer** (`design.responsive-viewer`) — route `#/tools/design/responsive-viewer` | category `design` | section `design-accessibility` -> `product/tools/design_responsive_viewer.md`
- **SVG Grabber** (`design.svg-grabber`) — route `#/tools/design/svg-grabber` | category `design` | section `design-accessibility` -> `product/tools/design_svg_grabber.md`
- **Developer Formatter Studio** (`developer.formatter-studio`) — route `#/tools/developer/formatter-studio` | category `developer` | section `develop-qa` -> `product/tools/developer_formatter_studio.md`
- **UUID / ID Toolkit** (`developer.id-toolkit`) — route `#/tools/developer/id-toolkit` | category `developer` | section `develop-qa` -> `product/tools/developer_id_toolkit.md`
- **JSON Toolkit** (`developer.json-toolkit`) — route `#/tools/developer/json-toolkit` | category `developer` | section `develop-qa` -> `product/tools/developer_json_toolkit.md`
- **React DevTools** (`developer.react-devtools`) — route `#/tools/developer/react-devtools` | category `developer` | section `develop-qa` -> `product/tools/developer_react_devtools.md`
- **Regex Toolkit** (`developer.regex-toolkit`) — route `#/tools/developer/regex-toolkit` | category `developer` | section `develop-qa` -> `product/tools/developer_regex_toolkit.md`
- **SQL Toolkit** (`developer.sql-toolkit`) — route `#/tools/developer/sql-toolkit` | category `developer` | section `develop-qa` -> `product/tools/developer_sql_toolkit.md`
- **Timestamp Toolkit** (`developer.timestamp-toolkit`) — route `#/tools/developer/timestamp-toolkit` | category `developer` | section `develop-qa` -> `product/tools/developer_timestamp_toolkit.md`
- **XML Toolkit** (`developer.xml-toolkit`) — route `#/tools/developer/xml-toolkit` | category `developer` | section `develop-qa` -> `product/tools/developer_xml_toolkit.md`
- **YAML Toolkit** (`developer.yaml-toolkit`) — route `#/tools/developer/yaml-toolkit` | category `developer` | section `develop-qa` -> `product/tools/developer_yaml_toolkit.md`
- **File Toolkit** (`files.file-toolkit`) — route `#/tools/files/file-toolkit` | category `files` | section `files-media` -> `product/tools/files_file_toolkit.md`
- **PDF Toolkit** (`files.pdf-toolkit`) — route `#/tools/files/pdf-toolkit` | category `files` | section `files-media` -> `product/tools/files_pdf_toolkit.md`
- **QR Code Toolkit** (`generators.qr-toolkit`) — route `#/tools/generators/qr-toolkit` | category `generators` | section `files-media` -> `product/tools/generators_qr_toolkit.md`
- **Image Downloader** (`image.image-downloader`) — route `#/tools/image/image-downloader` | category `image` | section `files-media` -> `product/tools/image_image_downloader.md`
- **Image Toolkit** (`image.image-toolkit`) — route `#/tools/image/image-toolkit` | category `image` | section `files-media` -> `product/tools/image_image_toolkit.md`
- **Save Image As Type** (`image.save-as-type`) — route `#/tools/image/save-as-type` | category `image` | section `files-media` -> `product/tools/image_save_as_type.md`
- **Ad Blocker** (`privacy.ad-blocker`) — route `#/tools/privacy/ad-blocker` | category `privacy` | section `web-security` -> `product/tools/privacy_ad_blocker.md`
- **Web Protection** (`privacy.web-protection`) — route `#/tools/privacy/web-protection` | category `privacy` | section `web-security` -> `product/tools/privacy_web_protection.md`
- **Bookmarks** (`productivity.bookmarks`) — route `#/tools/productivity/bookmarks` | category `productivity` | section `productivity-browser` -> `product/tools/productivity_bookmarks.md`
- **Form Autofill** (`productivity.form-autofill`) — route `#/tools/productivity/form-autofill` | category `productivity` | section `productivity-browser` -> `product/tools/productivity_form_autofill.md`
- **Notes** (`productivity.notes`) — route `#/tools/productivity/notes` | category `productivity` | section `productivity-browser` -> `product/tools/productivity_notes.md`
- **Reading List** (`productivity.reading-list`) — route `#/tools/productivity/reading-list` | category `productivity` | section `productivity-browser` -> `product/tools/productivity_reading_list.md`
- **Snippets** (`productivity.snippets`) — route `#/tools/productivity/snippets` | category `productivity` | section `productivity-browser` -> `product/tools/productivity_snippets.md`
- **Tab Manager** (`productivity.tab-manager`) — route `#/tools/productivity/tab-manager` | category `productivity` | section `productivity-browser` -> `product/tools/productivity_tab_manager.md`
- **To Do** (`productivity.tasks`) — route `#/tools/productivity/tasks` | category `productivity` | section `productivity-browser` -> `product/tools/productivity_tasks.md`
- **Timer** (`productivity.timer`) — route `#/tools/productivity/timer` | category `productivity` | section `productivity-browser` -> `product/tools/productivity_timer.md`
- **Tab Sessions** (`productivity.workspaces`) — route `#/tools/productivity/workspaces` | category `productivity` | section `productivity-browser` -> `product/tools/productivity_workspaces.md`
- **Bug Reporter** (`qa.bug-reporter`) — route `#/tools/qa/bug-reporter` | category `qa` | section `develop-qa` -> `product/tools/qa_bug_reporter.md`
- **Element Inspector** (`qa.element-inspector`) — route `#/tools/qa/element-inspector` | category `qa` | section `develop-qa` -> `product/tools/qa_element_inspector.md`
- **Selector Generator** (`qa.selector-generator`) — route `#/tools/qa/selector-generator` | category `qa` | section `develop-qa` -> `product/tools/qa_selector_generator.md`
- **Selector Studio** (`qa.selector-studio`) — route `#/tools/qa/selector-studio` | category `qa` | section `develop-qa` -> `product/tools/qa_selector_studio.md`
- **Test Data Generator** (`qa.test-data-generator`) — route `#/tools/qa/test-data-generator` | category `qa` | section `develop-qa` -> `product/tools/qa_test_data_generator.md`
- **XPath Tester** (`qa.xpath-tester`) — route `#/tools/qa/xpath-tester` | category `qa` | section `develop-qa` -> `product/tools/qa_xpath_tester.md`
- **Page Capture** (`screenshots.capture`) — route `#/tools/screenshots/capture` | category `screenshots` | section `files-media` -> `product/tools/screenshots_capture.md`
- **Screen Recorder** (`screenshots.recorder`) — route `#/tools/screenshots/recorder` | category `screenshots` | section `files-media` -> `product/tools/screenshots_recorder.md`
- **Cyber Security Center** (`security.cyber-center`) — route `#/tools/security/cyber-center` | category `security` | section `files-media` -> `product/tools/security_cyber_center.md`
- **Encoder / Decoder** (`security.encoder-decoder`) — route `#/tools/security/encoder-decoder` | category `security` | section `files-media` -> `product/tools/security_encoder_decoder.md`
- **Hash Toolkit** (`security.hash-toolkit`) — route `#/tools/security/hash-toolkit` | category `security` | section `files-media` -> `product/tools/security_hash_toolkit.md`
- **JWT Toolkit** (`security.jwt-toolkit`) — route `#/tools/security/jwt-toolkit` | category `security` | section `files-media` -> `product/tools/security_jwt_toolkit.md`
- **Password Generator** (`security.password-generator`) — route `#/tools/security/password-generator` | category `security` | section `files-media` -> `product/tools/security_password_generator.md`
- **Random Generator** (`security.random-generator`) — route `#/tools/security/random-generator` | category `security` | section `files-media` -> `product/tools/security_random_generator.md`
- **Security Toolkit** (`security.toolkit`) — route `#/tools/security/toolkit` | category `security` | section `files-media` -> `product/tools/security_toolkit.md`
- **SEO Toolkit** (`seo.toolkit`) — route `#/tools/seo/toolkit` | category `seo` | section `web-security` -> `product/tools/seo_toolkit.md`
- **Instagram Control Panel** (`sites.instagram`) — route `#/tools/sites/instagram` | category `sites` | section `productivity-browser` -> `product/tools/sites_instagram.md`
- **LinkedIn Creator Tools** (`sites.linkedin`) — route `#/tools/sites/linkedin` | category `sites` | section `productivity-browser` -> `product/tools/sites_linkedin.md`
- **Script Studio** (`sites.script-studio`) — route `#/tools/sites/script-studio` | category `sites` | section `develop-qa` -> `product/tools/sites_script_studio.md`
- **X / Twitter Power Tools** (`sites.twitter`) — route `#/tools/sites/twitter` | category `sites` | section `productivity-browser` -> `product/tools/sites_twitter.md`
- **WhatsApp** (`sites.whatsapp`) — route `#/tools/sites/whatsapp` | category `sites` | section `productivity-browser` -> `product/tools/sites_whatsapp.md`
- **YouTube Control Panel** (`sites.youtube`) — route `#/tools/sites/youtube` | category `sites` | section `productivity-browser` -> `product/tools/sites_youtube.md`
- **Storage Inspector** (`storage.inspector`) — route `#/tools/storage/inspector` | category `storage` | section `productivity-browser` -> `product/tools/storage_inspector.md`
- **Text Analyzer** (`text.analyzer`) — route `#/tools/text/analyzer` | category `text` | section `develop-qa` -> `product/tools/text_analyzer.md`
- **Case Converter** (`text.case-converter`) — route `#/tools/text/case-converter` | category `text` | section `develop-qa` -> `product/tools/text_case_converter.md`
- **Diff** (`text.diff`) — route `#/tools/text/diff` | category `text` | section `develop-qa` -> `product/tools/text_diff.md`
- **Dummy Data** (`text.dummy-data`) — route `#/tools/text/dummy-data` | category `text` | section `develop-qa` -> `product/tools/text_dummy_data.md`
- **Find & Replace** (`text.find-replace`) — route `#/tools/text/find-replace` | category `text` | section `develop-qa` -> `product/tools/text_find_replace.md`
- **Code Formatter** (`text.formatter`) — route `#/tools/text/formatter` | category `text` | section `develop-qa` -> `product/tools/text_formatter.md`
- **Line Tools** (`text.line-tools`) — route `#/tools/text/line-tools` | category `text` | section `develop-qa` -> `product/tools/text_line_tools.md`
- **Read Aloud** (`text.read-aloud`) — route `#/tools/text/read-aloud` | category `text` | section `productivity-browser` -> `product/tools/text_read_aloud.md`
- **Text Studio** (`text.studio`) — route `#/tools/text/studio` | category `text` | section `develop-qa` -> `product/tools/text_studio.md`
- **Text Cleaner** (`text.whitespace-cleaner`) — route `#/tools/text/whitespace-cleaner` | category `text` | section `develop-qa` -> `product/tools/text_whitespace_cleaner.md`
- **Copy as Markdown** (`web.copy-markdown`) — route `#/tools/web/copy-markdown` | category `web` | section `web-security` -> `product/tools/web_copy_markdown.md`
- **HTML Bundle Downloader** (`web.html-bundle`) — route `#/tools/web/html-bundle` | category `web` | section `web-security` -> `product/tools/web_html_bundle.md`
- **Image Links** (`web.image-links`) — route `#/tools/web/image-links` | category `web` | section `web-security` -> `product/tools/web_image_links.md`
- **Broken Link Checker** (`web.link-checker`) — route `#/tools/web/link-checker` | category `web` | section `web-security` -> `product/tools/web_link_checker.md`
- **Link Toolkit** (`web.link-toolkit`) — route `#/tools/web/link-toolkit` | category `web` | section `web-security` -> `product/tools/web_link_toolkit.md`
- **Page Information** (`web.page-info`) — route `#/tools/web/page-info` | category `web` | section `web-security` -> `product/tools/web_page_info.md`
- **Redirect Checker** (`web.redirect-tracer`) — route `#/tools/web/redirect-tracer` | category `web` | section `web-security` -> `product/tools/web_redirect_tracer.md`
- **Tech Stack Detective** (`web.tech-stack`) — route `#/tools/web/tech-stack` | category `web` | section `web-security` -> `product/tools/web_tech_stack.md`
- **Web Toolkit** (`web.toolkit`) — route `#/tools/web/toolkit` | category `web` | section `web-security` -> `product/tools/web_toolkit.md`
- **URL Toolkit** (`web.url-toolkit`) — route `#/tools/web/url-toolkit` | category `web` | section `web-security` -> `product/tools/web_url_toolkit.md`
- **UTM Campaign Builder** (`web.utm-builder`) — route `#/tools/web/utm-builder` | category `web` | section `web-security` -> `product/tools/web_utm_builder.md`

## Unresolved Implementation Questions

- When will `detectorCoordinator.ts` endpoints (`/api/v1/ja/application-events`, `/api/v1/ja/detect`, `/api/v1/ja/detection-settings`) be wired to `domain/confidence.py` and `domain/dedupe.py` on the FastAPI server?
- Should `src/tools/developer/timestamp-toolkit/Tool.tsx` be removed now that `developer.timestamp-toolkit` loads `datetime-toolkit`?
- Should `AtsKeywordsPanel.tsx` be mounted as a tab or drawer inside `JobAssistantTool` once context-menu SSE wiring is added?
