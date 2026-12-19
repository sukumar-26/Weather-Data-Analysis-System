from fastapi.testclient import TestClient
import pytest

from backend.main import FRONTEND_DIST, app, get_weather_client


def test_health_route():
    with TestClient(app) as client:
        response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "skycast"}


def test_built_website_is_served_by_the_api():
    if not (FRONTEND_DIST / "index.html").is_file():
        pytest.skip("Build the frontend to check production page serving.")
    with TestClient(app) as client:
        response = client.get("/")
    assert response.status_code == 200
    assert "SkyCast" in response.text
    assert "/assets/index-" in response.text


def test_weather_route_rejects_coordinates_outside_the_earth():
    with TestClient(app) as client:
        response = client.get("/api/weather", params={"latitude": 120, "longitude": 0})
    assert response.status_code == 422


def test_weather_route_returns_provider_forecast(monkeypatch):
    class FakeProvider:
        async def get_forecast(self, latitude, longitude, refresh=False):
            return {
                "current": {"time": "2026-12-19T12:00"}, "current_units": {},
                "hourly": {"time": ["2026-12-19T12:00"], "temperature_2m": [9]}, "hourly_units": {},
                "daily": {"time": ["2026-12-19"], "weather_code": [1]}, "daily_units": {},
                "timezone": "Asia/Kolkata",
            }

    monkeypatch.setitem(app.dependency_overrides, get_weather_client, lambda: FakeProvider())
    with TestClient(app) as client:
        response = client.get("/api/weather", params={"latitude": 17.7, "longitude": 83.2})
    assert response.status_code == 200
    assert response.json()["timezone"] == "Asia/Kolkata"
