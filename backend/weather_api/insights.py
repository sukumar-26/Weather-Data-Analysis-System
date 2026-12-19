"""Weather map samples, historical data and official US alerts."""

from datetime import datetime, timedelta, timezone
from typing import Any

from backend.weather_api.provider import OpenMeteoClient, WeatherProviderError


async def map_samples(provider: OpenMeteoClient, latitude: float, longitude: float, span: float) -> list[dict[str, Any]]:
    # A small grid of model points keeps requests bounded as the map moves.
    points = [
        (max(-85, min(85, latitude + dy * span)), ((longitude + dx * span + 180) % 360) - 180)
        for dy in (-1, 0, 1) for dx in (-1, 0, 1)
    ]
    payload = await provider._get_json(
        f"map:{latitude:.2f}:{longitude:.2f}:{span:.2f}",
        "https://api.open-meteo.com/v1/forecast",
        {
            "latitude": ",".join(f"{lat:.3f}" for lat, _ in points),
            "longitude": ",".join(f"{lon:.3f}" for _, lon in points),
            "current": "temperature_2m,precipitation,wind_speed_10m,weather_code",
            "timezone": "UTC",
        },
        ttl_seconds=900,
        allow_list=True,
    )
    rows = payload if isinstance(payload, list) else [payload]
    if len(rows) != len(points) or any(not isinstance(row, dict) or not isinstance(row.get("current"), dict) for row in rows):
        raise WeatherProviderError("The map service returned incomplete weather samples.")
    return [
        {"latitude": lat, "longitude": lon, **row["current"]}
        for (lat, lon), row in zip(points, rows)
    ]


async def historical_weather(provider: OpenMeteoClient, latitude: float, longitude: float, days: int) -> dict[str, Any]:
    # Reanalysis has a publication delay. Use complete days ending five days ago.
    end = datetime.now(timezone.utc).date() - timedelta(days=5)
    start = end - timedelta(days=days - 1)
    result = await provider._get_json(
        f"history:{latitude:.3f}:{longitude:.3f}:{start}:{end}",
        "https://archive-api.open-meteo.com/v1/archive",
        {
            "latitude": latitude, "longitude": longitude,
            "start_date": start.isoformat(), "end_date": end.isoformat(),
            "daily": "temperature_2m_mean,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max",
            "timezone": "auto",
        },
        ttl_seconds=86400,
    )
    daily = result.get("daily")
    if not isinstance(daily, dict) or not isinstance(daily.get("time"), list) or not daily["time"]:
        raise WeatherProviderError("Historical weather data is currently unavailable.")
    return {"daily": daily, "units": result.get("daily_units", {}), "timezone": result.get("timezone"), "start": str(start), "end": str(end)}


async def official_alerts(provider: OpenMeteoClient, latitude: float, longitude: float) -> list[dict[str, Any]]:
    result = await provider._get_json(
        f"alerts:{latitude:.3f}:{longitude:.3f}",
        "https://api.weather.gov/alerts/active",
        {"point": f"{latitude:.4f},{longitude:.4f}"},
        ttl_seconds=120,
    )
    features = result.get("features")
    if not isinstance(features, list):
        raise WeatherProviderError("The official alert service returned an unexpected response.")
    alerts = []
    for feature in features:
        if not isinstance(feature, dict):
            continue
        properties = feature.get("properties") or {}
        alerts.append({
            "id": feature.get("id"), "event": properties.get("event"),
            "severity": properties.get("severity"), "headline": properties.get("headline"),
            "description": properties.get("description"), "instruction": properties.get("instruction"),
            "expires": properties.get("expires"), "url": feature.get("id"),
        })
    return alerts
