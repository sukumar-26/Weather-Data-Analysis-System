"""Travel catalog, account and private trip API routes."""
import json
import os
import re
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from pydantic import BaseModel, Field

from backend.weather_api import travel_store as store
from backend.weather_api.destinations import BY_ID, DESTINATIONS
from backend.weather_api.travel_places import PlaceServiceError

router = APIRouter(prefix="/api", tags=["travel"])
COOKIE = "skycast_session"
CREDITS = Path(__file__).resolve().parents[1] / "data" / "photo-credits.json"


def check_origin(request: Request, response: Response):
    response.headers["Cache-Control"] = "no-store"
    if request.method in ("GET", "HEAD", "OPTIONS"):
        return
    origin = request.headers.get("origin")
    if request.headers.get("sec-fetch-site") == "cross-site":
        raise HTTPException(403, "Cross-site requests are not allowed.")
    if origin:
        expected = os.environ.get("SKYCAST_PUBLIC_ORIGIN", "").rstrip("/")
        parsed = urlsplit(origin)
        same = parsed.scheme == request.url.scheme and parsed.netloc == request.url.netloc
        dev = origin in ("http://127.0.0.1:5173", "http://localhost:5173")
        if not same and origin != expected and not dev:
            raise HTTPException(403, "Unrecognized request origin.")


router.dependencies.append(Depends(check_origin))


@router.get("/travel/nearby")
async def nearby_travel_places(request: Request, latitude: float = Query(ge=-90, le=90),
                               longitude: float = Query(ge=-180, le=180), radius: int = Query(default=25, ge=1, le=50),
                               refresh: bool = False):
    service = request.app.state.travel_places
    saved = None if refresh else service.snapshot_nearby(latitude, longitude, radius)
    if saved:
        return {"places": saved, "source": "saved", "radius_km": radius}
    try:
        return {"places": await service.nearby(latitude, longitude, radius),
                "source": "Wikipedia and Wikidata", "radius_km": radius}
    except PlaceServiceError as exc:
        saved = service.snapshot_nearby(latitude, longitude, radius, fallback=True)
        if saved:
            return {"places": saved, "source": "saved", "radius_km": radius}
        raise HTTPException(502, str(exc)) from exc


@router.get("/travel/search")
async def search_travel_places(request: Request, q: str = Query(min_length=2, max_length=80)):
    service = request.app.state.travel_places
    saved = service.snapshot_search(q)
    if saved:
        return saved
    try:
        return await service.search(q)
    except PlaceServiceError as exc:
        raise HTTPException(502, str(exc)) from exc


def current_user(request: Request):
    return store.session_user(request.cookies.get(COOKIE, ""))


def require_user(request: Request):
    user = current_user(request)
    if not user:
        raise HTTPException(401, "Please sign in to continue.")
    return user


def set_session(response: Response, user):
    response.set_cookie(COOKIE, store.create_session(user["id"]), max_age=store.SESSION_SECONDS,
        httponly=True, secure=os.environ.get("SKYCAST_SECURE_COOKIES") == "1", samesite="strict", path="/")
    return user


def limit_auth(request: Request):
    client = request.client.host if request.client else "unknown"
    if not store.allow_auth_attempt(client):
        raise HTTPException(429, "Too many attempts. Please try again in a minute.")


class Credentials(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(min_length=10, max_length=128)


class Registration(Credentials):
    name: str = Field(min_length=1, max_length=60)


def clean_email(email):
    email = email.strip().lower()
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
        raise HTTPException(422, "Enter a valid email address.")
    return email


def clean_name(name):
    name = name.strip()
    if not name or any(ord(c) < 32 for c in name):
        raise HTTPException(422, "Enter a valid name.")
    return name


@router.get("/destinations")
def destinations():
    credits = json.loads(CREDITS.read_text(encoding="utf-8"))
    return [{**place, "image": "/destinations/" + place["id"] + ".jpg", "credit": credits[place["id"]]} for place in DESTINATIONS]


@router.get("/auth/me")
def me(request: Request, response: Response):
    response.headers["Cache-Control"] = "no-store"
    return current_user(request)


@router.post("/auth/register", status_code=201)
def register(body: Registration, request: Request, response: Response):
    limit_auth(request)
    user = store.register(clean_email(body.email), clean_name(body.name), body.password)
    if not user:
        raise HTTPException(409, "An account with this email already exists.")
    response.headers["Cache-Control"] = "no-store"
    return set_session(response, user)


@router.post("/auth/login")
def login(body: Credentials, request: Request, response: Response):
    limit_auth(request)
    user = store.authenticate(clean_email(body.email), body.password)
    if not user:
        raise HTTPException(401, "Email or password is incorrect.")
    old = request.cookies.get(COOKIE)
    if old:
        store.end_session(old)
    response.headers["Cache-Control"] = "no-store"
    return set_session(response, user)


@router.post("/auth/logout")
def logout(request: Request, response: Response):
    token = request.cookies.get(COOKIE)
    if token:
        store.end_session(token)
    response.delete_cookie(COOKIE, path="/", samesite="strict")
    return {"status": "signed out"}


class Profile(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    interests: list[str] = Field(max_length=4)


@router.put("/profile")
def profile(body: Profile, user=Depends(require_user)):
    try:
        return store.update_profile(user["id"], clean_name(body.name), list(dict.fromkeys(body.interests)))
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@router.get("/favorites")
def favorites(user=Depends(require_user)):
    return store.favorites(user["id"])


@router.put("/favorites/{place_id}")
def add_favorite(place_id: str, user=Depends(require_user)):
    try:
        return store.set_favorite(user["id"], place_id, True)
    except ValueError as exc:
        raise HTTPException(404, str(exc)) from exc


@router.delete("/favorites/{place_id}")
def remove_favorite(place_id: str, user=Depends(require_user)):
    try:
        return store.set_favorite(user["id"], place_id, False)
    except ValueError as exc:
        raise HTTPException(404, str(exc)) from exc


class Trip(BaseModel):
    title: str = Field(min_length=1, max_length=100)
    start_date: date
    end_date: date
    destinations: list[str] = Field(min_length=1, max_length=len(BY_ID))
    notes: str = Field(default="", max_length=1000)


@router.get("/trips")
def trips(user=Depends(require_user)):
    return store.trips(user["id"])


def write_trip(body, user, trip_id=None):
    data = body.model_dump()
    data["title"] = clean_name(body.title)
    try:
        result = store.save_trip(user["id"], data, trip_id)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    if result is None:
        raise HTTPException(404, "Trip not found.")
    return result


@router.post("/trips", status_code=201)
def create_trip(body: Trip, user=Depends(require_user)):
    return write_trip(body, user)


@router.put("/trips/{trip_id}")
def edit_trip(trip_id: str, body: Trip, user=Depends(require_user)):
    return write_trip(body, user, trip_id)


@router.delete("/trips/{trip_id}")
def delete_trip(trip_id: str, user=Depends(require_user)):
    if not store.delete_trip(user["id"], trip_id):
        raise HTTPException(404, "Trip not found.")
    return {"status": "removed"}
