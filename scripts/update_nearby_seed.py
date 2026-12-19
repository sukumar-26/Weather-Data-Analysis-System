"""Refresh the attributed offline attraction snapshot from public Wikimedia APIs."""
import asyncio
import json
from datetime import datetime, timezone
from pathlib import Path

import httpx

from backend.weather_api.travel_places import PlaceServiceError, TravelPlaces

CENTERS = [
    ("Visakhapatnam", 17.6801, 83.2016), ("Kakinada", 16.96036, 82.23809),
    ("Goa", 15.49, 73.82), ("Hyderabad", 17.385, 78.4867),
    ("Bengaluru", 12.9716, 77.5946), ("Mumbai", 19.076, 72.8777),
    ("New Delhi", 28.6139, 77.209), ("Chennai", 13.0827, 80.2707),
]
TARGET = Path(__file__).resolve().parents[1] / "backend" / "data" / "nearby-seed.json"


async def main():
    places = {}
    async with httpx.AsyncClient() as client:
        service = TravelPlaces(client)
        for name, lat, lon in CENTERS:
            try:
                results = await service.nearby(lat, lon, 50)
            except PlaceServiceError as exc:
                print(name, exc, flush=True)
                continue
            for place in results:
                places[place["id"]] = {key: value for key, value in place.items() if key != "distance_km"}
            print(name, len(results), flush=True)
    if not places:
        raise SystemExit("No places returned. Existing snapshot was preserved.")
    TARGET.write_text(json.dumps({"updated": datetime.now(timezone.utc).date().isoformat(), "centers": CENTERS,
                                  "places": list(places.values())}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("Saved", len(places), "places to", TARGET)


if __name__ == "__main__":
    asyncio.run(main())
