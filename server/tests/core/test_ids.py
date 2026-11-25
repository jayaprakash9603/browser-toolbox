from __future__ import annotations

import uuid

import pytest

from app.core.ids import new_id, uuid7


def test_uuid7_has_version_variant_and_time_order() -> None:
    earlier = uuid7(1_700_000_000_000)
    later = uuid7(1_700_000_000_001)

    assert earlier.version == 7
    assert earlier.variant == uuid.RFC_4122
    assert str(earlier) < str(later)
    assert len(new_id()) == 36


def test_uuid7_rejects_out_of_range_timestamps() -> None:
    with pytest.raises(ValueError, match="out of range"):
        uuid7(-1)
