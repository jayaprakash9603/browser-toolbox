from __future__ import annotations

from tests.support import client, signed_in

STATUS = "/api/v1/rag/status"


def test_is_dormant_until_enabled() -> None:
    with client() as api:
        headers = signed_in(api)
        assert api.get(STATUS, headers=headers).status_code == 404


def test_indexes_and_searches_with_user_scope() -> None:
    with client({"rag": {"enabled": True}}) as api:
        headers = signed_in(api)
        indexed = api.post(
            "/api/v1/rag/index",
            json={
                "source_id": "builtin.notes",
                "document_id": "doc-1",
                "chunks": ["One Panel helps test responsive layouts."],
            },
            headers=headers,
        )
        assert indexed.status_code == 200, indexed.text
        assert indexed.json()["indexed_chunks"] == 1
        status = api.get("/api/v1/rag/status", headers=headers)
        assert status.status_code == 200, status.text
        assert status.json()[0]["chunks_pending_embed"] == 0
        search = api.post(
            "/api/v1/rag/search",
            json={"query": "responsive layouts", "limit": 3},
            headers=headers,
        )
        assert search.status_code == 200, search.text
        hits = search.json()["hits"]
        assert hits
        assert hits[0]["document_id"] == "doc-1"
