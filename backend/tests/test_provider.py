import httpx
import pytest

from backend.weather_api.provider import OpenMeteoClient, WeatherProviderError


def forecast_payload():
    hours = [f"2026-12-19T{i:02}:00" for i in range(24)]
    days = [f"2026-12-{19 + i:02}" for i in range(7)]
    return {
        "current": {"time": hours[0]}, "current_units": {},
        "hourly": {"time": hours, "temperature_2m": [10] * 24}, "hourly_units": {},
        "daily": {"time": days, "weather_code": [0] * 7}, "daily_units": {},
        "latitude": 51.5, "longitude": -0.1, "timezone": "Europe/London",
    }


@pytest.mark.asyncio
async def test_search_normalizes_geocoding_results():
    async def handler(request):
        assert request.url.params["name"] == "London"
        return httpx.Response(200, json={"results": [{"id": 1, "name": "London", "latitude": 51.5, "longitude": -0.1, "country": "United Kingdom"}]})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
        result = await OpenMeteoClient(http).search_locations(" London ")
    assert result == [{"id": 1, "name": "London", "admin1": None, "admin2": None, "country": "United Kingdom", "country_code": None, "latitude": 51.5, "longitude": -0.1, "timezone": None, "population": None}]


@pytest.mark.asyncio
async def test_forecast_validates_timeline_and_caches_response():
    calls = 0

    async def handler(request):
        nonlocal calls
        calls += 1
        return httpx.Response(200, json=forecast_payload())

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
        provider = OpenMeteoClient(http)
        first = await provider.get_forecast(51.5, -0.1)
        second = await provider.get_forecast(51.5, -0.1)
    assert first["timezone"] == "Europe/London"
    assert second == first
    assert calls == 1


@pytest.mark.asyncio
async def test_refresh_replaces_cached_forecast():
    calls = 0

    async def handler(request):
        nonlocal calls
        calls += 1
        payload = forecast_payload()
        payload["current"]["revision"] = calls
        return httpx.Response(200, json=payload)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
        provider = OpenMeteoClient(http)
        await provider.get_forecast(51.5, -0.1)
        refreshed = await provider.get_forecast(51.5, -0.1, refresh=True)
        cached = await provider.get_forecast(51.5, -0.1)
    assert refreshed["current"]["revision"] == 2
    assert cached == refreshed
    assert calls == 2


@pytest.mark.asyncio
async def test_incomplete_timeline_is_rejected():
    payload = forecast_payload()
    payload["hourly"]["temperature_2m"] = [10]

    async def handler(request):
        return httpx.Response(200, json=payload)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
        with pytest.raises(WeatherProviderError, match="incomplete forecast timeline"):
            await OpenMeteoClient(http).get_forecast(51.5, -0.1)


@pytest.mark.asyncio
async def test_upstream_failure_has_friendly_error():
    async def handler(request):
        return httpx.Response(503)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
        with pytest.raises(WeatherProviderError, match="temporarily unavailable"):
            await OpenMeteoClient(http).search_locations("London")
