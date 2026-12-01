"""Phase 2: staged capture. Progress is monotonic, stage events never change status, and the
field inventory keeps definitions only (canary values never survive)."""

from __future__ import annotations

import random

from app.modules.job_assistant.domain.field_inventory import sanitize_field_inventory
from app.modules.job_assistant.domain.progress import STAGE_EVENT_TYPES, StageProgress, advance
from tests.support import client, signed_in

BASE = "/api/v1/ja"
CANARY = "CANARY-PW-123"


def test_progress_never_moves_backwards_for_any_event_order() -> None:
    rng = random.Random(20261201)  # noqa: S311 - deterministic test data, not security
    for _ in range(200):
        state = StageProgress()
        for _step in range(30):
            stage = rng.randint(0, 12)
            seq = rng.randint(0, 500) if rng.random() > 0.1 else None
            nxt = advance(state, stage, seq)
            assert nxt.highest_stage >= state.highest_stage
            assert nxt.last_seq >= state.last_seq
            state = nxt


def test_out_of_order_sequence_does_not_regress_last_seq() -> None:
    state = advance(StageProgress(), 2, 10)
    state = advance(state, 2, 4)  # late, older sequence
    assert state.last_seq == 10
    assert state.highest_stage == 2


def test_late_stage_event_after_a_later_stage_keeps_the_later_stage() -> None:
    state = advance(StageProgress(), 5, 9)
    state = advance(state, 1, 10)
    assert state.highest_stage == 5


def test_stage_event_types_are_separate_from_status_event_types() -> None:
    assert "SUBMISSION_ATTEMPTED" not in STAGE_EVENT_TYPES
    assert "CONFIRMATION_DETECTED" not in STAGE_EVENT_TYPES
    assert "APPLICATION_SUBMITTED" not in STAGE_EVENT_TYPES


def test_field_inventory_never_keeps_a_canary_value() -> None:
    entries = [
        {
            "key": "first_name",
            "label": "First name",
            "fieldType": "text",
            "category": "name",
            "required": True,
            "populated": True,
            "value": CANARY,
        },
        {
            "key": "password",
            "label": "Password",
            "fieldType": "password",
            "category": "credential",
            "required": True,
            "populated": True,
            "value": CANARY,
        },
        {
            "key": "gender",
            "label": "Gender",
            "fieldType": "select",
            "category": "demographic",
            "required": False,
            "populated": True,
            "value": CANARY,
        },
        {
            "key": "eeoc_race",
            "label": "Race/Ethnicity",
            "fieldType": "select",
            "category": "text",
            "required": False,
            "populated": True,
            "value": CANARY,
        },
        {
            "key": "resume",
            "label": "Resume",
            "fieldType": "file",
            "category": "resume",
            "required": True,
            "populated": True,
            "fileName": "cv.pdf",
        },
    ]
    kept, dropped = sanitize_field_inventory(entries)
    flat = repr(kept)
    assert CANARY not in flat
    assert "cv.pdf" not in flat
    assert [entry["key"] for entry in kept] == ["first_name"]
    assert dropped == 4


def test_field_inventory_drops_unknown_and_wrong_typed_keys() -> None:
    kept, _ = sanitize_field_inventory(
        [{"key": "city", "label": "City", "required": "yes", "optionCount": True, "secret": "x"}]
    )
    assert kept == [{"key": "city", "label": "City"}]


def test_stage_event_is_recorded_without_creating_or_changing_an_application() -> None:
    body = {
        "idempotencyKey": "ja_stage_session_01_step_0001",
        "sessionId": "session_stage_01",
        "eventType": "STAGE_STARTED",
        "stageIndex": 2,
        "seq": 7,
        "state": "FORM_IN_PROGRESS",
        "classification": "JOB_APPLICATION_FORM",
        "fieldMetadata": [
            {
                "key": "email",
                "label": "Email",
                "fieldType": "email",
                "category": "contact",
                "required": True,
                "populated": True,
                "value": CANARY,
            },
        ],
    }
    with client({"job_assistant": {"enabled": True}}) as api:
        headers = signed_in(api)
        response = api.post(f"{BASE}/application-events", json=body, headers=headers)
        assert response.status_code == 200, response.text
        result = response.json()
        assert result["status"] == "stage_recorded"
        assert result["application_id"] is None
        assert result["highest_stage"] == 2
        assert CANARY not in response.text
