import httpx
import pytest

from backend.weather_api.insights import historical_weather, map_samples, official_alerts
from backend.weather_api.provider import OpenMeteoClient, WeatherProviderError


@pytest.mark.asyncio
async def test_map_returns_nine_geolocated_samples():
    async def handler(request):
        assert len(request.url.params["latitude"].split(",")) == 9
        return httpx.Response(200, json=[{"current": {"temperature_2m": i}} for i in range(9)])

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
        samples = await map_samples(OpenMeteoClient(http), 17.7, 83.2, 0.5)
    assert len(samples) == 9
    assert samples[4]["latitude"] == pytest.approx(17.7)
    assert samples[4]["longitude"] == pytest.approx(83.2)
    assert samples[4]["temperature_2m"] == 4


@pytest.mark.asyncio
async def test_history_requests_complete_days_with_publication_delay():
    async def handler(request):
        assert "start_date" in request.url.params
        assert "end_date" in request.url.params
        return httpx.Response(200, json={"daily": {"time": ["2026-01-01"], "temperature_2m_mean": [12]}, "daily_units": {}})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
        result = await historical_weather(OpenMeteoClient(http), 10, 20, 30)
    from datetime import date
    assert (date.fromisoformat(result["end"]) - date.fromisoformat(result["start"])).days == 29


@pytest.mark.asyncio
async def test_official_alerts_preserve_source_instructions():
    async def handler(request):
        assert request.url.params["point"] == "38.9000,-77.0000"
        return httpx.Response(200, json={"features": [{"id": "alert-1", "properties": {
            "event": "Flood Warning", "severity": "Severe", "instruction": "Follow local guidance",
        }}]})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
        result = await official_alerts(OpenMeteoClient(http), 38.9, -77)
    assert result[0]["event"] == "Flood Warning"
    assert result[0]["instruction"] == "Follow local guidance"


@pytest.mark.asyncio
async def test_map_rejects_incomplete_provider_data():
    async def handler(request):
        return httpx.Response(200, json=[{"current": {}}])

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
        with pytest.raises(WeatherProviderError):
            await map_samples(OpenMeteoClient(http), 0, 0, 1)
