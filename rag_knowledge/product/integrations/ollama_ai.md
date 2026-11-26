---
document_id: integration_ollama_ai
document_type: integration
module: ai
tool: ai.assistant
category: ai
subcategory: integrations
route: /career/job-assistant?tab=assistant
implementation_status: implemented
source_type: codebase_analysis
source_files:
  - server/app/modules/ai/plugin.py
  - server/app/modules/ai/adapters/outbound/ollama.py
  - server/app/modules/ai/adapters/outbound/factory.py
  - server/app/modules/ai/adapters/outbound/local_hnsw.py
  - server/app/modules/rag/adapters/outbound/ai_embedder.py
last_analyzed_version: 1.3.0
last_updated: "2026-11-26T16:37:57.229Z"
---
# Ollama & Local AI Platform Integration

## Configuration (`server/app/modules/ai/plugin.py`)

- **Provider Setting**: `modules.ai.provider` — `fake` (default in `settings.yaml`/tests), `ollama` (enabled in `settings.development.yaml`), or `openai` (optional cloud adapter).
- **Default Ollama Base URL**: `http://127.0.0.1:11434` (`ollama_base_url`).
- **Default Chat Model**: `llama3.2` (`ollama_chat_model`).
- **Default Embedding Model**: `nomic-embed-text` (`ollama_embed_model`, 768 dimensions).
- **Vector Store Directory**: `server/var/ai/vectors` (`vector_index_dir`, `vector_dimensions: 768`).
- **Guardrails**: `max_requests_per_user_per_day: 200`, `max_tokens_per_request: 4096`, `provider_timeout_s: 120.0`, circuit breaker (`circuit_failure_threshold: 5`, `circuit_recovery_s: 60`).

## Model Selection & Fallback Behavior

- `OllamaLLM._model_for()` calls `GET /api/tags` on Ollama and matches the requested model (exact or tag prefix). If the requested model isn't pulled yet but another model is installed, `select_installed_model()` falls back to the first installed model and logs `ollama.model_fallback`.
- If no models are installed, Ollama returns a clear error instructing the user to run `ollama pull llama3.2`.
- `AiBackedEmbedder` calls `OllamaEmbeddings` (`POST /api/embeddings`). If Ollama is unreachable during local testing, it falls back cleanly to `FakeEmbedder` (unless `rag ingest --require-real-embeddings` is specified).

## Registered AI Tasks (`AI_TASKS`)

- **`discovery.expand_keywords`** (module `discovery`, consent: `none`): Expand a job search profile & resume into structured search keywords.
- **`discovery.interpret_prompt`** (module `discovery`, consent: `none`): Convert a natural-language job search request into a profile.
- **`email.classify_message`** (module `email`, consent: `required`): Classify a job-related email and extract structured entities.
- **`example_classifier.label`** (module `example_classifier`, consent: `required`): Classify short text into positive, negative or neutral.
- **`job_assistant.classify_page`** (module `job_assistant`, consent: `required`): Classify a sanitized webpage outline for job application tracking.
- **`job_assistant.extract_job`** (module `job_assistant`, consent: `required`): Extract structured job fields from user-provided page text.
- **`job_assistant.ats_keywords`** (module `job_assistant`, consent: `required`): Extract ATS-style keywords that appear in a user-selected job-description excerpt, with a category and an optional verbatim excerpt.
- **`job_assistant.summarize_job`** (module `job_assistant`, consent: `required`): Structure and summarize a scraped job description without hallucination.
- **`job_assistant.resolve_fields`** (module `job_assistant`, consent: `required`): Suggest profile-backed values for application form fields.
- **`job_assistant.parse_resume`** (module `job_assistant`, consent: `required`): Extract a structured professional profile from untrusted resume text.
- **`job_assistant.explain_match`** (module `job_assistant`, consent: `required`): Explain a deterministic job-to-resume match score with evidence.
- **`job_assistant.improve_resume`** (module `job_assistant`, consent: `required`): Suggest grounded, truthful resume edits aligned to a target job.
