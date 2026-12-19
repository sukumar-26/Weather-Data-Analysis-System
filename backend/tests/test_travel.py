from fastapi.testclient import TestClient

from backend.main import app
from backend.weather_api import travel_store


def test_travel_account_and_private_plans(monkeypatch, tmp_path):
    monkeypatch.setenv("SKYCAST_TRAVEL_DB", str(tmp_path / "travel.sqlite3"))
    monkeypatch.setattr(travel_store, "_attempts", {})
    with TestClient(app) as first, TestClient(app) as second:
        catalog = first.get("/api/destinations")
        assert catalog.status_code == 200
        assert len(catalog.json()) == 5
        assert catalog.json()[0]["credit"]["source"].startswith("https://commons.wikimedia.org/")
        assert first.get("/api/auth/me").json() is None
        assert first.get("/api/trips").status_code == 401
        credentials = {"email": "traveller@example.com", "password": "a long test password"}
        assert first.post("/api/auth/register", json={**credentials, "name": "Traveller"},
                          headers={"Origin": "https://untrusted.example"}).status_code == 403
        registered = first.post("/api/auth/register", json={**credentials, "name": "Traveller"})
        assert registered.status_code == 201
        assert "HttpOnly" in registered.headers["set-cookie"]
        assert "SameSite=strict" in registered.headers["set-cookie"]
        assert first.get("/api/auth/me").json()["email"] == credentials["email"]
        assert second.post("/api/auth/register", json={**credentials, "name": "Duplicate"}).status_code == 409
        assert first.put("/api/profile", json={"name": "Explorer", "interests": ["Hills"]}).status_code == 200
        assert first.put("/api/profile", json={"name": "Explorer", "interests": ["Unknown"]}).status_code == 422
        assert first.put("/api/favorites/araku").json() == ["araku"]
        trip = {"title": "Hill trip", "start_date": "2027-01-10", "end_date": "2027-01-12",
                "destinations": ["araku", "borra"], "notes": "Bring a jacket"}
        assert first.post("/api/trips", json={**trip, "end_date": "2027-01-01"}).status_code == 422
        created = first.post("/api/trips", json=trip)
        assert created.status_code == 201
        trip_id = created.json()["id"]
        assert first.put("/api/trips/" + trip_id, json={**trip, "title": "Updated"}).json()["title"] == "Updated"
        assert second.post("/api/auth/register", json={"email": "other@example.com", "password": "another long password", "name": "Other"}).status_code == 201
        assert second.get("/api/trips").json() == []
        assert second.get("/api/favorites").json() == []
        assert second.put("/api/trips/" + trip_id, json=trip).status_code == 404
        assert second.delete("/api/trips/" + trip_id).status_code == 404
        assert first.delete("/api/trips/" + trip_id).status_code == 200
        assert first.delete("/api/favorites/araku").json() == []
        assert first.post("/api/auth/logout").status_code == 200
        assert first.get("/api/auth/me").json() is None
        assert first.post("/api/auth/login", json={**credentials, "password": "incorrect password"}).status_code == 401
        assert first.post("/api/auth/login", json=credentials).status_code == 200
    with travel_store.database() as db:
        stored = db.execute("SELECT password_hash FROM users WHERE email=?", (credentials["email"],)).fetchone()[0]
        assert credentials["password"] not in stored
