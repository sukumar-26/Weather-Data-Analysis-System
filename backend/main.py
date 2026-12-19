"""SkyCast FastAPI application and production frontend serving."""

from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated

import httpx
from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from backend.weather_api.provider import OpenMeteoClient, WeatherProviderError
from backend.weather_api.insights import historical_weather, map_samples, official_alerts
from backend.weather_api.places import allow_post, create_pin, delete_pin, list_pins, nearby_place, rename_pin
from backend.weather_api.imd import india_warnings
from backend.weather_api.travel_routes import router as travel_router
from backend.weather_api.travel_places import TravelPlaces


@asynccontextmanager
async def lifespan(application: FastAPI):
    timeout = httpx.Timeout(12.0, connect=4.0)
    async with httpx.AsyncClient(timeout=timeout) as client:
        application.state.open_meteo = OpenMeteoClient(client)
        application.state.travel_places = TravelPlaces(client)
        yield


app = FastAPI(
    title="SkyCast Weather API",
    description="Location search and live, local-time forecasts powered by Open-Meteo.",
    version="2.0.0",
    lifespan=lifespan,
)

FRONTEND_DIST = Path(__file__).resolve().parents[1] / "frontend" / "dist"
app.include_router(travel_router)


def get_weather_client(request: Request) -> OpenMeteoClient:
    return request.app.state.open_meteo


@app.get("/api/health", tags=["health"])
async def health() -> dict[str, str]:
    return {"status": "ok", "service": "skycast"}


@app.get("/api/locations", tags=["weather"])
async def search_locations(
    q: Annotated[str, Query(min_length=2, max_length=100, description="City or postal code")],
    client: Annotated[OpenMeteoClient, Depends(get_weather_client)],
) -> list[dict]:
    try:
        return await client.search_locations(q)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except WeatherProviderError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@app.get("/api/weather", tags=["weather"])
async def current_weather(
    latitude: Annotated[float, Query(ge=-90, le=90)],
    longitude: Annotated[float, Query(ge=-180, le=180)],
    client: Annotated[OpenMeteoClient, Depends(get_weather_client)],
    refresh: bool = False,
) -> dict:
    try:
        return await client.get_forecast(latitude, longitude, refresh=refresh)
    except WeatherProviderError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


Latitude = Annotated[float, Query(ge=-90, le=90)]
Longitude = Annotated[float, Query(ge=-180, le=180)]
WeatherClient = Annotated[OpenMeteoClient, Depends(get_weather_client)]


@app.get("/api/map", tags=["explore"])
async def weather_map(latitude: Latitude, longitude: Longitude, client: WeatherClient, span: Annotated[float, Query(ge=0.05, le=10)] = 1.0):
    try:
        return await map_samples(client, latitude, longitude, span)
    except WeatherProviderError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@app.get("/api/history", tags=["explore"])
async def weather_history(latitude: Latitude, longitude: Longitude, client: WeatherClient, days: Annotated[int, Query()] = 30):
    if days not in (30, 90):
        raise HTTPException(status_code=422, detail="Choose 30 or 90 days.")
    try:
        return await historical_weather(client, latitude, longitude, days)
    except WeatherProviderError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@app.get("/api/alerts", tags=["explore"])
async def weather_alerts(latitude: Latitude, longitude: Longitude, client: WeatherClient):
    try:
        return await official_alerts(client, latitude, longitude)
    except WeatherProviderError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@app.get("/api/india/warnings", tags=["explore"])
async def india_district_warnings(client: WeatherClient):
    try:
        return await india_warnings(client)
    except WeatherProviderError as exc:
        raise HTTPException(status_code=502, detail="The IMD warning service is unavailable. Check the configured credentials and retry.") from exc


class PinRequest(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    name: str | None = Field(default=None, min_length=1, max_length=80)


@app.get("/api/places/nearby", tags=["pins"])
def nearby(latitude: Latitude, longitude: Longitude):
    return nearby_place(latitude, longitude)


@app.get("/api/pins", tags=["pins"])
def shared_pins(q: Annotated[str, Query(max_length=80)] = ""):
    return list_pins(q.strip())


@app.post("/api/pins", status_code=201, tags=["pins"])
def share_pin(pin: PinRequest, request: Request):
    client = request.client.host if request.client else "unknown"
    if not allow_post(client):
        raise HTTPException(status_code=429, detail="Too many pins. Please try again in a minute.")
    place = nearby_place(pin.latitude, pin.longitude)
    name = (pin.name or "").strip() or (place["name"] if place else "Unnamed location")
    if any(ord(character) < 32 for character in name):
        raise HTTPException(status_code=422, detail="Use a single line for the place name.")
    try:
        return create_pin(name, place["country_code"] if place else None, pin.latitude, pin.longitude)
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@app.delete("/api/pins/{pin_id}", tags=["pins"])
def remove_shared_pin(pin_id: str, request: Request):
    token = request.headers.get("X-Pin-Token", "")
    if not token or not delete_pin(pin_id, token):
        raise HTTPException(status_code=404, detail="Pin not found or removal is not authorized.")
    return {"status": "removed"}


class PinNameRequest(BaseModel):
    name: str = Field(min_length=1, max_length=80)


@app.patch("/api/pins/{pin_id}", tags=["pins"])
def update_shared_pin(pin_id: str, pin: PinNameRequest, request: Request):
    name = pin.name.strip()
    if not name or any(ord(character) < 32 for character in name):
        raise HTTPException(status_code=422, detail="Use a single line for the place name.")
    result = rename_pin(pin_id, request.headers.get("X-Pin-Token", ""), name)
    if result is None:
        raise HTTPException(status_code=404, detail="Pin not found or editing is not authorized.")
    return result


if (FRONTEND_DIST / "index.html").is_file():
    assets_path = FRONTEND_DIST / "assets"
    if assets_path.is_dir():
        app.mount("/assets", StaticFiles(directory=assets_path), name="assets")

    @app.get("/", include_in_schema=False)
    async def frontend_index() -> FileResponse:
        return FileResponse(FRONTEND_DIST / "index.html")

    @app.get("/{requested_path:path}", include_in_schema=False)
    async def frontend_routes(requested_path: str) -> FileResponse:
        if requested_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API endpoint not found")
        candidate = (FRONTEND_DIST / requested_path).resolve()
        if candidate.is_relative_to(FRONTEND_DIST.resolve()) and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(FRONTEND_DIST / "index.html")
