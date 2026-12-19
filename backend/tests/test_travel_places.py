import httpx
import pytest
from fastapi.testclient import TestClient

from backend.main import app
from backend.weather_api.travel_places import TravelPlaces, PlaceServiceError, category, distance, entity_coordinate


def test_categories_and_distance():
    assert category("Fort Aguada", "Fort in Goa") == "Heritage"
    assert category("Railway station temple stop", "") is None
    assert category("Kakinada district", "District in India") is None
    assert category("Coringa Wildlife Sanctuary", "Wildlife sanctuary") == "Nature"
    assert distance(17, 82, 17, 82) == 0
    assert 110 < distance(0, 0, 1, 0) < 112


@pytest.mark.asyncio
async def test_nearby_filters_ranks_and_caches():
    calls = []

    def handler(request):
        calls.append(request)
        if "wikidata.org" in request.url.host:
            return httpx.Response(200, json={"entities": {"Q1": {"claims": {"P625": [
                {"mainsnak": {"datavalue": {"value": {"latitude": 17.01, "longitude": 82, "globe": "http://www.wikidata.org/entity/Q2"}}}}
            ]}}}})
        assert request.url.params["gsrsearch"] == "nearcoord:25km,17,82"
        pages = {
            "1": {"pageid": 1, "title": "Old Fort", "index": 2, "pageprops": {"wikibase_item": "Q1"}, "pageviews": {"a": 10}},
            "2": {"pageid": 2, "title": "Beach", "index": 3, "coordinates": [{"lat": 17.02, "lon": 82}], "pageviews": {"a": 50}},
            "3": {"pageid": 3, "title": "Far Museum", "index": 1, "coordinates": [{"lat": 20, "lon": 82}]},
            "4": {"pageid": 4, "title": "Railway station", "index": 4, "coordinates": [{"lat": 17, "lon": 82}]},
        }
        return httpx.Response(200, json={"query": {"pages": pages}})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        service = TravelPlaces(client)
        result = await service.nearby(17, 82, 25)
        assert [p["name"] for p in result] == ["Beach", "Old Fort"]
        assert result[1]["latitude"] == 17.01
        assert await service.nearby(17, 82, 25) == result
        assert len(calls) == 2


@pytest.mark.asyncio
async def test_upstream_failure_is_reported():
    async with httpx.AsyncClient(transport=httpx.MockTransport(lambda _: httpx.Response(503))) as client:
        with pytest.raises(PlaceServiceError, match="temporarily unavailable"):
            await TravelPlaces(client).nearby(17, 82, 25)


def test_place_api_validates_coordinates():
    with TestClient(app) as client:
        assert client.get("/api/travel/nearby?latitude=91&longitude=82").status_code == 422
        assert client.get("/api/travel/nearby?latitude=17&longitude=82&radius=51").status_code == 422
        assert client.get("/api/travel/search?q=x").status_code == 422


def test_saved_places_and_live_failure_fallback():
    with TestClient(app) as client:
        service = app.state.travel_places
        async def unavailable(*args):
            raise PlaceServiceError("Place service unavailable")
        service.nearby = unavailable
        search = client.get("/api/travel/search?q=Kakinada")
        assert search.status_code == 200
        assert search.json()[0]["name"] == "Kakinada"
        response = client.get("/api/travel/nearby?latitude=16.96036&longitude=82.23809&radius=25")
        assert response.status_code == 200
        assert response.json()["source"] == "saved"
        assert any(p["name"] == "Coringa Wildlife Sanctuary" for p in response.json()["places"])
        assert all(p["distance_km"] <= 25 and p["snapshot_date"] for p in response.json()["places"])
        refreshed = client.get("/api/travel/nearby?latitude=16.96036&longitude=82.23809&radius=25&refresh=true")
        assert refreshed.status_code == 200
        assert refreshed.json()["source"] == "saved"
        assert client.get("/api/travel/nearby?latitude=-45&longitude=0&refresh=true").status_code == 502
