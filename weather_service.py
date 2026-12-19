"""Small, validated client for Open-Meteo location search and forecast APIs."""

from __future__ import annotations

import requests


GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search"
FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
HEADERS = {"User-Agent": "SkyCastWeather/1.0 (personal educational project)"}


class WeatherServiceError(RuntimeError):
    """A readable error returned when weather data cannot be fetched safely."""


def _get_json(url: str, params: dict, *, label: str) -> dict:
    try:
        response = requests.get(url, params=params, headers=HEADERS, timeout=(4, 15))
        response.raise_for_status()
        payload = response.json()
    except requests.Timeout as exc:
        raise WeatherServiceError(f"{label} took too long to respond. Please try again.") from exc
    except requests.RequestException as exc:
        raise WeatherServiceError(f"{label} is temporarily unavailable. Check your connection and try again.") from exc
    except ValueError as exc:
        raise WeatherServiceError(f"{label} returned an invalid response. Please try again shortly.") from exc

    if not isinstance(payload, dict):
        raise WeatherServiceError(f"{label} returned an unexpected response.")
    if error := payload.get("error_message") or payload.get("reason"):
        raise WeatherServiceError(str(error))
    return payload


def search_locations(query: str) -> list[dict]:
    """Find up to eight matching cities; each result includes real map coordinates."""
    term = query.strip()
    if len(term) < 2:
        raise WeatherServiceError("Enter at least two characters to search for a city.")
    payload = _get_json(
        GEOCODING_URL,
        {"name": term, "count": 8, "language": "en", "format": "json"},
        label="Location search",
    )
    results = payload.get("results", [])
    if not isinstance(results, list):
        raise WeatherServiceError("Location search returned an unexpected response.")
    return [
        place for place in results
        if isinstance(place, dict)
        and isinstance(place.get("latitude"), (int, float))
        and isinstance(place.get("longitude"), (int, float))
    ]


def get_forecast(latitude: float, longitude: float) -> dict:
    """Fetch local current conditions, the coming hours and seven daily forecasts."""
    payload = _get_json(
        FORECAST_URL,
        {
            "latitude": latitude,
            "longitude": longitude,
            "current": ",".join((
                "temperature_2m", "relative_humidity_2m", "apparent_temperature",
                "is_day", "precipitation", "weather_code", "wind_speed_10m", "wind_direction_10m",
            )),
            "hourly": ",".join(("temperature_2m", "precipitation_probability", "weather_code")),
            "daily": ",".join((
                "weather_code", "temperature_2m_max", "temperature_2m_min", "sunrise", "sunset",
                "uv_index_max", "precipitation_probability_max", "precipitation_sum",
            )),
            "forecast_days": 7,
            "timezone": "auto",
            "temperature_unit": "celsius",
            "wind_speed_unit": "kmh",
            "precipitation_unit": "mm",
        },
        label="Weather forecast",
    )
    for section in ("current", "hourly", "daily", "current_units", "daily_units"):
        if not isinstance(payload.get(section), dict):
            raise WeatherServiceError("The weather provider returned an incomplete forecast. Please try again.")
    return payload


WMO_CODES = {
    0: ("Clear sky", "☀️"),
    1: ("Mainly clear", "🌤️"),
    2: ("Partly cloudy", "⛅"),
    3: ("Overcast", "☁️"),
    45: ("Fog", "🌫️"),
    48: ("Rime fog", "🌫️"),
    51: ("Light drizzle", "🌦️"),
    53: ("Drizzle", "🌦️"),
    55: ("Heavy drizzle", "🌧️"),
    56: ("Freezing drizzle", "🌧️"),
    57: ("Heavy freezing drizzle", "🌧️"),
    61: ("Light rain", "🌦️"),
    63: ("Rain", "🌧️"),
    65: ("Heavy rain", "🌧️"),
    66: ("Freezing rain", "🌧️"),
    67: ("Heavy freezing rain", "🌧️"),
    71: ("Light snow", "🌨️"),
    73: ("Snow", "🌨️"),
    75: ("Heavy snow", "❄️"),
    77: ("Snow grains", "🌨️"),
    80: ("Light rain showers", "🌦️"),
    81: ("Rain showers", "🌧️"),
    82: ("Heavy rain showers", "🌧️"),
    85: ("Snow showers", "🌨️"),
    86: ("Heavy snow showers", "❄️"),
    95: ("Thunderstorm", "⛈️"),
    96: ("Thunderstorm with hail", "⛈️"),
    99: ("Severe thunderstorm with hail", "⛈️"),
}


def describe_weather(code: int, is_day: bool = True) -> tuple[str, str]:
    """Translate a World Meteorological Organization weather code to a label/icon."""
    try:
        result = WMO_CODES.get(int(code))
    except (TypeError, ValueError):
        result = None
    if result is not None:
        if int(code) in (0, 1) and not is_day:
            return ("Clear night", "🌙") if int(code) == 0 else ("Mainly clear", "🌙")
        return result
    return "Conditions unavailable", "🌡️"
