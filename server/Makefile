.PHONY: check format lint type test migrate serve worker openapi doctor modules rag-ingest rag-status

check: lint type test

format:
	uv run ruff format .

lint:
	uv run ruff check .
	uv run ruff format --check .

type:
	uv run mypy

test:
	uv run pytest -q

migrate:
	uv run python -m app.cli migrate --target heads

serve:
	uv run python -m app.cli serve

worker:
	uv run python -m app.worker

openapi:
	uv run python -m app.cli openapi

doctor:
	uv run python -m app.cli doctor

modules:
	uv run python -m app.cli modules

rag-ingest:
	uv run python -m app.cli rag ingest --path ../rag_knowledge

rag-status:
	uv run python -m app.cli rag status