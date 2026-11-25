from __future__ import annotations

from tests.support import client, signed_in

BASE = "/api/v1/discovery"


def test_is_dormant_until_enabled() -> None:
    with client() as api:
        headers = signed_in(api)
        assert api.get(f"{BASE}/sources", headers=headers).status_code == 404
        plan = api.app.state.module_plan  # type: ignore[attr-defined]
        assert "discovery" in {info.id for info in plan.dormant}


def test_saved_search_refresh_and_watchlist() -> None:
    with client({"discovery": {"enabled": True}}) as api:
        headers = signed_in(api)
        sources = api.get(f"{BASE}/sources", headers=headers)
        assert sources.status_code == 200
        assert "remotive" in sources.json()["sources"]

        created = api.post(
            f"{BASE}/saved-searches",
            json={"name": "Remote Python", "source": "remotive", "query": "python"},
            headers=headers,
        )
        assert created.status_code == 201, created.text
        saved_id = created.json()["id"]

        refreshed = api.post(f"{BASE}/saved-searches/{saved_id}/refresh", headers=headers)
        assert refreshed.status_code == 200, refreshed.text
        listings = refreshed.json()
        assert len(listings) == 1
        assert listings[0]["dedupe_hash"]
        listing_id = listings[0]["id"]

        watch = api.post(f"{BASE}/watchlist", json={"listing_id": listing_id}, headers=headers)
        assert watch.status_code == 201, watch.text
        assert watch.json()["watchlisted"] is True

        listed = api.get(f"{BASE}/watchlist", headers=headers)
        assert listed.status_code == 200
        assert len(listed.json()) == 1


def test_listing_dedupe_on_repeat_refresh() -> None:
    with client({"discovery": {"enabled": True}}) as api:
        headers = signed_in(api)
        created = api.post(
            f"{BASE}/saved-searches",
            json={"name": "Board", "source": "greenhouse_rss", "query": "acme"},
            headers=headers,
        )
        saved_id = created.json()["id"]
        first = api.post(f"{BASE}/saved-searches/{saved_id}/refresh", headers=headers).json()
        second = api.post(f"{BASE}/saved-searches/{saved_id}/refresh", headers=headers).json()
        assert first[0]["dedupe_hash"] == second[0]["dedupe_hash"]
        assert first[0]["id"] == second[0]["id"]
        all_listings = api.get(f"{BASE}/listings", headers=headers).json()
        assert len(all_listings) == 1
