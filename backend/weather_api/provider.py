"""Timeout-protected, briefly cached Open-Meteo API client."""

from __future__ import annotations

import asyncio
import os
import time
from typing import Any

import httpx


GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search"
FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
HEADERS = {"User-Agent": "SkyCast/2.0 (open source weather website)"}


class WeatherProviderError(RuntimeError):
    """Raised when the upstream forecast provider is unavailable or malformed."""


class OpenMeteoClient:
    """Async Open-Meteo client with short in-process TTL caching."""

    def __init__(self, client: httpx.AsyncClient) -> None:
        self._client = client
        self._cache: dict[str, tuple[float, Any]] = {}
        self._cache_lock = asyncio.Lock()

    async def _get_json(
        self,
        key: str,
        url: str,
        params: dict[str, str | float | int],
        ttl_seconds: int,
        use_cache: bool = True,
        allow_list: bool = False,
        extra_headers: dict[str, str] | None = None,
    ) -> Any:
        now = time.monotonic()
        cached = self._cache.get(key)
        if use_cache and cached and cached[0] > now:
            return cached[1]

        async with self._cache_lock:
            now = time.monotonic()
            cached = self._cache.get(key)
            if use_cache and cached and cached[0] > now:
                return cached[1]

            try:
                headers = HEADERS
                if url.startswith("https://api.weather.gov/"):
                    contact = os.environ.get("NWS_CONTACT", "")
                    headers = {"User-Agent": f"SkyCast/2.0 ({contact or 'weather dashboard'})", "Accept": "application/geo+json"}
                if extra_headers:
                    headers = {**headers, **extra_headers}
                response = await self._client.get(url, params=params, headers=headers)
                response.raise_for_status()
                payload = response.json()
            except (httpx.TimeoutException, httpx.RequestError) as exc:
                raise WeatherProviderError(
                    "The weather service is not responding. Check your internet connection and retry."
                ) from exc
            except httpx.HTTPStatusError as exc:
                raise WeatherProviderError(
                    "The weather service is temporarily unavailable. Please retry in a moment."
                ) from exc
            except ValueError as exc:
                raise WeatherProviderError(
                    "The weather service returned an invalid response. Please retry in a moment."
                ) from exc

            if not isinstance(payload, dict) and not (allow_list and isinstance(payload, list)):
                raise WeatherProviderError("The weather service returned an unexpected response.")
            if isinstance(payload, dict) and payload.get("error"):
                reason = payload.get("reason")
                raise WeatherProviderError(str(reason or "The weather provider rejected this request."))

            if len(self._cache) >= 512 and key not in self._cache:
                self._cache.pop(next(iter(self._cache)))
            self._cache[key] = (time.monotonic() + ttl_seconds, payload)
            return payload

    async def search_locations(self, query: str) -> list[dict[str, Any]]:
        place_name = query.strip()
        if len(place_name) < 2:
            raise ValueError("Type at least two characters to search for a place.")

        payload = await self._get_json(
            f"geocoding:{place_name.casefold()}",
            GEOCODING_URL,
            {"name": place_name, "count": 8, "language": "en", "format": "json"},
            ttl_seconds=86_400,
        )
        results = payload.get("results") or []
        if not isinstance(results, list):
            raise WeatherProviderError("The location service returned an unexpected response.")
        locations = []
        for result in results:
            if not isinstance(result, dict):
                continue
            try:
                locations.append({
                    "id": result.get("id"),
                    "name": str(result["name"]),
                    "admin1": result.get("admin1"),
                    "admin2": result.get("admin2"),
                    "country": result.get("country"),
                    "country_code": result.get("country_code"),
                    "latitude": float(result["latitude"]),
                    "longitude": float(result["longitude"]),
                    "timezone": result.get("timezone"),
                    "population": result.get("population"),
                })
            except (KeyError, TypeError, ValueError):
                continue
        return locations

    async def get_forecast(self, latitude: float, longitude: float, refresh: bool = False) -> dict[str, Any]:
        lat_key, lon_key = round(latitude, 4), round(longitude, 4)
        params = {
            "latitude": latitude,
            "longitude": longitude,
            "current": ",".join((
                "temperature_2m", "relative_humidity_2m", "apparent_temperature", "is_day",
                "precipitation", "weather_code", "wind_speed_10m", "wind_direction_10m",
                "pressure_msl", "cloud_cover",
            )),
            "hourly": ",".join((
                "temperature_2m", "apparent_temperature", "precipitation_probability",
                "weather_code", "precipitation", "wind_speed_10m", "relative_humidity_2m",
                "visibility", "uv_index",
            )),
            "daily": ",".join((
                "weather_code", "temperature_2m_max", "temperature_2m_min", "sunrise", "sunset",
                "uv_index_max", "precipitation_probability_max", "precipitation_sum",
                "wind_speed_10m_max",
            )),
            "forecast_days": 7,
            "timezone": "auto",
            "temperature_unit": "celsius",
            "wind_speed_unit": "kmh",
            "precipitation_unit": "mm",
        }
        payload = await self._get_json(
            f"forecast:{lat_key}:{lon_key}", FORECAST_URL, params, ttl_seconds=900,
            use_cache=not refresh,
        )
        required_sections = ("current", "current_units", "hourly", "hourly_units", "daily", "daily_units")
        if any(not isinstance(payload.get(section), dict) for section in required_sections):
            raise WeatherProviderError("The weather service returned an incomplete forecast.")

        for section in ("hourly", "daily"):
            values = payload[section]
            timeline = values.get("time")
            if not isinstance(timeline, list) or not timeline:
                raise WeatherProviderError("The weather service returned an empty forecast timeline.")
            if any(not isinstance(series, list) or len(series) != len(timeline) for series in values.values()):
                raise WeatherProviderError("The weather service returned an incomplete forecast timeline.")
        return payload
