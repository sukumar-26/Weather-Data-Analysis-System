"""Run from the repository root with python -m backend.tests.live_check."""

import asyncio

import httpx

from backend.main import app


async def main() -> None:
    async with app.router.lifespan_context(app):
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://skycast") as client:
            for path in ("/api/health", "/", "/api/locations?q=London", "/api/weather?latitude=51.51&longitude=-0.13"):
                response = await client.get(path)
                response.raise_for_status()
                if path.startswith("/api/weather"):
                    forecast = response.json()
                    print(f"Forecast: {forecast['timezone']}, {len(forecast['hourly']['time'])} hours, {len(forecast['daily']['time'])} days")
                elif path.startswith("/api/locations"):
                    print(f"Location search: {len(response.json())} results")
                else:
                    print(f"{path}: HTTP {response.status_code}")


if __name__ == "__main__":
    asyncio.run(main())
