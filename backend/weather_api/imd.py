"""Optional India Meteorological Department district warning integration."""

import os
from datetime import datetime, timezone

from backend.weather_api.provider import OpenMeteoClient, WeatherProviderError

WARNING_CODES = {
    1: "No warning", 2: "Heavy rain", 3: "Heavy snow", 4: "Thunderstorm and lightning",
    5: "Hailstorm", 6: "Dust storm", 7: "Dust raising winds", 8: "Strong surface winds",
    9: "Heat wave", 10: "Hot day", 11: "Warm night", 12: "Cold wave", 13: "Cold day",
    14: "Ground frost", 15: "Fog", 16: "Very heavy rain", 17: "Extremely heavy rain",
}
COLORS = {1: "Red", 2: "Orange", 3: "Yellow", 4: "Green"}


def parse_codes(value) -> list[str]:
    if value is None or value == "":
        return []
    parts = value if isinstance(value, list) else str(value).split(",")
    result = []
    for part in parts:
        try:
            code = int(str(part).strip())
            result.append(WARNING_CODES.get(code, f"IMD code {code}"))
        except ValueError:
            result.append("Unrecognized warning code")
    return result


def normalize_warnings(payload) -> list[dict]:
    if isinstance(payload, dict):
        payload = payload.get("data", payload.get("results", [payload]))
    if not isinstance(payload, list):
        raise WeatherProviderError("IMD returned an unexpected warning response.")
    records = []
    for row in payload:
        if not isinstance(row, dict) or not row.get("District"):
            continue
        days = []
        for day in range(1, 6):
            try:
                color = COLORS.get(int(row.get(f"Day{day}_Color", 0)), "Unknown")
            except (ValueError, TypeError):
                color = "Unknown"
            days.append({"day": day, "color": color, "warnings": parse_codes(row.get(f"Day_{day}"))})
        issue_date = str(row.get("Date") or "")
        issued = None
        for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y"):
            try:
                issued = datetime.strptime(issue_date[:10], fmt).replace(tzinfo=timezone.utc)
                break
            except ValueError:
                continue
        stale = issued is None or (datetime.now(timezone.utc) - issued).total_seconds() > 48 * 3600
        records.append({
            "id": str(row.get("Obj_id") or row.get("OBJ_ID") or row["District"]),
            "district": str(row["District"]), "issue_date": issue_date,
            "issue_time_utc": str(row.get("UTC") or ""), "stale": stale, "days": days,
        })
    if not records:
        raise WeatherProviderError("IMD returned no usable district warnings.")
    return sorted(records, key=lambda item: item["district"].casefold())


async def india_warnings(provider: OpenMeteoClient) -> dict:
    key = os.environ.get("IMD_API_KEY", "").strip()
    if not key:
        return {"configured": False, "districts": []}
    header = os.environ.get("IMD_API_KEY_HEADER", "X-API-Key").strip()
    prefix = os.environ.get("IMD_API_KEY_PREFIX", "").strip()
    payload = await provider._get_json(
        "imd:district-warnings", "https://api.imd.gov.in/api/v1/districtwarning", {},
        ttl_seconds=600, allow_list=True, extra_headers={header: f"{prefix} {key}".strip()},
    )
    return {"configured": True, "districts": normalize_warnings(payload)}
