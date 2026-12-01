"""Phase 0 and 1: ingest defects, idempotency, typed envelope, batch endpoint and shared bands."""

from __future__ import annotations

import json
import math
from pathlib import Path

import pytest

from app.modules.job_assistant.domain.bands import DEFAULT_BANDS, capture_band
from app.modules.job_assistant.domain.ingest import (
    InvalidConfidence,
    MissingIdempotencyKey,
    payload_hash,
    require_idempotency_key,
    validate_confidence,
)
from tests.support import client, signed_in

BASE = "/api/v1/ja"
REPO_ROOT = Path(__file__).resolve().parents[4]


def _event(**overrides: object) -> dict[str, object]:
    body: dict[str, object] = {
        "idempotencyKey": "ja_applied_session_01_https://acme.test/jobs/1",
        "sessionId": "session_01",
        "eventType": "JOB_VIEWED",
        "state": "VIEWING_JOB",
        "classification": "JOB_DETAILS",
        "job": {
            "jobTitle": "Backend Engineer",
            "companyName": "Acme",
            "originalJobUrl": "https://acme.test/jobs/1",
        },
        "confidence": {"overallScore": 72, "jobIdentityConfidence": 72},
    }
    body.update(overrides)
    return body


# ---- domain rules ---------------------------------------------------------------


def test_missing_idempotency_key_is_rejected_not_replaced_by_a_timestamp() -> None:
    with pytest.raises(MissingIdempotencyKey):
        require_idempotency_key(None)
    with pytest.raises(MissingIdempotencyKey):
        require_idempotency_key("   ")


def test_short_or_spaced_idempotency_key_is_rejected() -> None:
    with pytest.raises(MissingIdempotencyKey):
        require_idempotency_key("abc")
    with pytest.raises(MissingIdempotencyKey):
        require_idempotency_key("has space in key")


def test_payload_hash_is_stable_for_retries_and_changes_with_content() -> None:
    assert payload_hash({"a": 1, "b": 2}) == payload_hash({"b": 2, "a": 1})
    assert payload_hash({"a": 1}) != payload_hash({"a": 2})


def test_confidence_must_be_an_integer_scale_from_0_to_100() -> None:
    validate_confidence({"overallScore": 0, "jobIdentityConfidence": 100})
    with pytest.raises(InvalidConfidence):
        validate_confidence({"overallScore": 150})
    with pytest.raises(InvalidConfidence):
        validate_confidence({"overallScore": 0.5})  # 0 to 1 values are not accepted
    with pytest.raises(InvalidConfidence):
        validate_confidence({"overallScore": True})


def test_capture_band_boundaries() -> None:
    assert capture_band(59) == "LOCAL"
    assert capture_band(60) == "SILENT"
    assert capture_band(69) == "SILENT"
    assert capture_band(70) == "PROMPT"
    assert capture_band(80) == "PROMPT"
    assert capture_band(81) == "ELIGIBLE"
    assert capture_band(math.nan) == "LOCAL"


def test_python_bands_match_the_shared_json_file() -> None:
    shared = json.loads(
        (REPO_ROOT / "src" / "core" / "jobDetection" / "rules" / "bands.json").read_text("utf-8")
    )
    assert shared["silentMin"] == DEFAULT_BANDS.silent_min
    assert shared["promptMin"] == DEFAULT_BANDS.prompt_min
    assert shared["promptMax"] == DEFAULT_BANDS.prompt_max
    assert shared["eligibleMin"] == DEFAULT_BANDS.eligible_min
    assert shared["version"] == DEFAULT_BANDS.version


# ---- endpoints --------------------------------------------------------------------


def test_event_without_idempotency_key_returns_422() -> None:
    body = _event()
    body.pop("idempotencyKey")
    with client({"job_assistant": {"enabled": True}}) as api:
        response = api.post(f"{BASE}/application-events", json=body, headers=signed_in(api))
        assert response.status_code == 422, response.text


def test_unknown_event_key_is_rejected() -> None:
    with client({"job_assistant": {"enabled": True}}) as api:
        response = api.post(
            f"{BASE}/application-events",
            json=_event(unexpectedField="x"),
            headers=signed_in(api),
        )
        assert response.status_code == 422, response.text


def test_out_of_range_confidence_is_rejected() -> None:
    with client({"job_assistant": {"enabled": True}}) as api:
        response = api.post(
            f"{BASE}/application-events",
            json=_event(confidence={"overallScore": 150}),
            headers=signed_in(api),
        )
        assert response.status_code == 422, response.text


def test_same_key_same_payload_is_a_duplicate() -> None:
    with client({"job_assistant": {"enabled": True}}) as api:
        headers = signed_in(api)
        first = api.post(f"{BASE}/application-events", json=_event(), headers=headers)
        assert first.status_code == 200, first.text
        second = api.post(f"{BASE}/application-events", json=_event(), headers=headers)
        assert second.status_code == 200, second.text
        assert second.json()["status"] == "deduplicated"


def test_same_key_different_payload_is_a_conflict() -> None:
    with client({"job_assistant": {"enabled": True}}) as api:
        headers = signed_in(api)
        assert (
            api.post(f"{BASE}/application-events", json=_event(), headers=headers).status_code
            == 200
        )
        changed = _event(job={"jobTitle": "Data Engineer", "companyName": "Acme"})
        response = api.post(f"{BASE}/application-events", json=changed, headers=headers)
        assert response.status_code == 409, response.text


def test_batch_rejects_more_than_twenty_events() -> None:
    events = [_event(idempotencyKey=f"ja_batch_key_{index:04d}") for index in range(21)]
    with client({"job_assistant": {"enabled": True}}) as api:
        response = api.post(
            f"{BASE}/application-events/batch", json={"events": events}, headers=signed_in(api)
        )
        assert response.status_code == 422, response.text


def test_batch_reports_a_bad_event_without_failing_the_others() -> None:
    bad = _event(idempotencyKey=None)
    bad.pop("idempotencyKey")
    good = _event(idempotencyKey="ja_batch_good_0001")
    with client({"job_assistant": {"enabled": True}}) as api:
        response = api.post(
            f"{BASE}/application-events/batch",
            json={"events": [bad, good]},
            headers=signed_in(api),
        )
        assert response.status_code == 200, response.text
        results = response.json()["results"]
        assert results[0]["status"] == "rejected"
        assert results[1]["status"] != "rejected"
