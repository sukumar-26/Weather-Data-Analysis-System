from fastapi.testclient import TestClient

from backend.main import app
from backend.weather_api.places import distance_km, nearby_place


def test_kakinada_is_identified_from_local_index():
    place = nearby_place(16.96036, 82.23809)
    assert place is not None
    assert place["name"] == "Kakinada"
    assert place["country_code"] == "IN"
    assert place["distance_km"] < 1
    assert nearby_place(0, 0) is None


def test_distance_crosses_the_date_line():
    assert distance_km(0, 179.9, 0, -179.9) < 23


def test_shared_pin_lifecycle(monkeypatch, tmp_path):
    monkeypatch.setenv("SKYCAST_PIN_DB", str(tmp_path / "pins.sqlite3"))
    with TestClient(app) as client:
        created = client.post("/api/pins", json={"latitude": 16.96036, "longitude": 82.23809})
        assert created.status_code == 201
        pin = created.json()
        assert pin["name"] == "Kakinada"
        public = client.get("/api/pins").json()
        assert public[0]["id"] == pin["id"]
        assert "delete_token" not in public[0]
        assert client.patch(f"/api/pins/{pin['id']}", json={"name": "New name"}, headers={"X-Pin-Token": "wrong"}).status_code == 404
        updated = client.patch(f"/api/pins/{pin['id']}", json={"name": "New name"}, headers={"X-Pin-Token": pin["delete_token"]})
        assert updated.status_code == 200
        assert updated.json()["name"] == "New name"
        assert client.get("/api/pins", params={"q": "new name"}).json()[0]["id"] == pin["id"]
        assert client.get("/api/pins", params={"q": "missing"}).json() == []
        assert client.delete(f"/api/pins/{pin['id']}", headers={"X-Pin-Token": "wrong"}).status_code == 404
        assert client.delete(f"/api/pins/{pin['id']}", headers={"X-Pin-Token": pin["delete_token"]}).status_code == 200
        assert client.get("/api/pins").json() == []


def test_invalid_coordinates_are_rejected():
    with TestClient(app) as client:
        assert client.post("/api/pins", json={"latitude": 91, "longitude": 0}).status_code == 422
        assert client.get("/api/places/nearby", params={"latitude": 0, "longitude": 181}).status_code == 422
