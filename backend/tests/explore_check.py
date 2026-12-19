"""Check the live services used by Explore from the repository root."""

import asyncio

import httpx

from backend.main import app


async def main() -> None:
    async with app.router.lifespan_context(app):
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://skycast") as client:
            checks = (
                ("/api/map", {"latitude": 17.68, "longitude": 83.2, "span": 0.5}),
                ("/api/history", {"latitude": 17.68, "longitude": 83.2, "days": 30}),
                ("/api/alerts", {"latitude": 38.9, "longitude": -77.03}),
            )
            failed = False
            for path, params in checks:
                response = await client.get(path, params=params)
                if response.is_success:
                    data = response.json()
                    count = len(data["daily"]["time"]) if path == "/api/history" else len(data)
                    print(f"{path}: OK ({count} records)")
                else:
                    failed = True
                    print(f"{path}: HTTP {response.status_code} {response.text}")
            if failed:
                raise SystemExit(1)


if __name__ == "__main__":
    asyncio.run(main())
