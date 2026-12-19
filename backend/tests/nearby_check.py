"""Live place discovery check. Run with python -m backend.tests.nearby_check."""
import asyncio

import httpx

from backend.weather_api.travel_places import TravelPlaces


async def main():
    async with httpx.AsyncClient() as client:
        service = TravelPlaces(client)
        for name, lat, lon in [
            ("Kakinada", 16.96036, 82.23809),
            ("Visakhapatnam", 17.6801, 83.2016),
            ("Goa", 15.49, 73.82),
        ]:
            places = await service.nearby(lat, lon, 25)
            print(name, len(places), [place["name"] for place in places[:4]], flush=True)
            assert places, f"No attractions returned near {name}"
            assert all(place["distance_km"] <= 25 for place in places)
        matches = await service.search("Kakinada")
        print("Search:", [place["name"] for place in matches[:4]], flush=True)
        assert matches


if __name__ == "__main__":
    asyncio.run(main())
