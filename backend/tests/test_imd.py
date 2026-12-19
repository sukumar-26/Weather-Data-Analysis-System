from datetime import datetime, timezone

import httpx
import pytest

from backend.weather_api.imd import india_warnings, normalize_warnings
from backend.weather_api.provider import OpenMeteoClient, WeatherProviderError


def sample():
    return {"Obj_id": "123", "District": "Kakinada", "Date": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
            "UTC": "06:00", "Day_1": "2,4", "Day1_Color": 2, "Day_2": "1", "Day2_Color": 4}


def test_normalize_warning_codes_and_dates():
    result = normalize_warnings({"data": [sample()]})[0]
    assert result["district"] == "Kakinada"
    assert result["days"][0] == {"day": 1, "color": "Orange", "warnings": ["Heavy rain", "Thunderstorm and lightning"]}
    assert result["days"][1]["color"] == "Green"
    assert not result["stale"]
    assert normalize_warnings([{**sample(), "Date": "2000-01-01"}])[0]["stale"]


def test_invalid_warning_response():
    with pytest.raises(WeatherProviderError):
        normalize_warnings({"data": []})


@pytest.mark.asyncio
async def test_imd_key_is_optional_and_sent_only_to_provider(monkeypatch):
    monkeypatch.delenv("IMD_API_KEY", raising=False)
    monkeypatch.setenv("IMD_API_KEY_HEADER", "X-Test-Key")
    monkeypatch.setenv("IMD_API_KEY_PREFIX", "Bearer")

    def handler(request):
        assert request.url.host == "api.imd.gov.in"
        assert request.headers["X-Test-Key"] == "Bearer test-key"
        return httpx.Response(200, json=[sample()])

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
        provider = OpenMeteoClient(http)
        assert await india_warnings(provider) == {"configured": False, "districts": []}
        monkeypatch.setenv("IMD_API_KEY", "test-key")
        result = await india_warnings(provider)
        assert result["configured"]
        assert result["districts"][0]["district"] == "Kakinada"
