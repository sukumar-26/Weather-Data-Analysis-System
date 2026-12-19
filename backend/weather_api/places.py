"""Local place lookup and persistent shared map pins."""

import csv
import gzip
import hashlib
import math
import os
import secrets
import sqlite3
import time
import uuid
from collections import deque
from contextlib import contextmanager
from functools import lru_cache
from pathlib import Path
from threading import Lock

INDEX = Path(__file__).resolve().parents[1] / "data" / "places.csv.gz"
DEFAULT_DB = Path(__file__).resolve().parents[2] / "var" / "pins.sqlite3"
_requests: dict[str, deque] = {}
_rate_lock = Lock()


@lru_cache(maxsize=1)
def load_places() -> list[tuple[str, str, float, float, str, str, str]]:
    with gzip.open(INDEX, "rt", encoding="utf-8", newline="") as source:
        return [(row["id"], row["name"], float(row["latitude"]), float(row["longitude"]), row["country_code"],
                 row.get("region", ""), row.get("district", ""))
                for row in csv.DictReader(source)]


def distance_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    a = math.sin(math.radians(lat2 - lat1) / 2) ** 2
    a += math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(math.radians(lon2 - lon1) / 2) ** 2
    return 6371 * 2 * math.asin(min(1, math.sqrt(a)))


def nearby_place(latitude: float, longitude: float) -> dict | None:
    best = None
    best_distance = 25.0
    for place in load_places():
        _, name, lat, lon, country, region, district = place
        if abs(lat - latitude) > 0.3:
            continue
        distance = distance_km(latitude, longitude, lat, lon)
        if distance < best_distance:
            best_distance = distance
            best = {"name": name, "country_code": country, "region": region or None,
                    "district": district or None, "distance_km": round(distance, 2)}
    return best


@contextmanager
def connect():
    path = Path(os.environ.get("SKYCAST_PIN_DB", str(DEFAULT_DB)))
    path.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(path, timeout=10)
    connection.row_factory = sqlite3.Row
    try:
        connection.execute("""CREATE TABLE IF NOT EXISTS pins (
            id TEXT PRIMARY KEY, name TEXT NOT NULL, country_code TEXT,
            latitude REAL NOT NULL, longitude REAL NOT NULL, created_at INTEGER NOT NULL,
            token_hash TEXT NOT NULL
        )""")
        with connection:
            yield connection
    finally:
        connection.close()


def allow_post(client: str) -> bool:
    now = time.monotonic()
    with _rate_lock:
        if len(_requests) > 10000:
            for key in list(_requests):
                if not _requests[key] or now - _requests[key][-1] > 60:
                    del _requests[key]
        times = _requests.setdefault(client, deque())
        while times and now - times[0] > 60:
            times.popleft()
        if len(times) >= 10:
            return False
        times.append(now)
        return True


def public_pin(row: sqlite3.Row) -> dict:
    return {key: row[key] for key in ("id", "name", "country_code", "latitude", "longitude", "created_at")}


def list_pins(query: str = "") -> list[dict]:
    with connect() as connection:
        return [public_pin(row) for row in connection.execute(
            "SELECT * FROM pins WHERE instr(lower(name), lower(?)) > 0 ORDER BY created_at DESC, id DESC LIMIT 200", (query,)
        )]


def create_pin(name: str, country_code: str | None, latitude: float, longitude: float) -> dict:
    token = secrets.token_urlsafe(32)
    pin_id = str(uuid.uuid4())
    with connect() as connection:
        if connection.execute("SELECT COUNT(*) FROM pins").fetchone()[0] >= 5000:
            raise ValueError("The shared pin limit has been reached.")
        connection.execute("INSERT INTO pins VALUES (?, ?, ?, ?, ?, ?, ?)", (
            pin_id, name, country_code, latitude, longitude, int(time.time()),
            hashlib.sha256(token.encode()).hexdigest(),
        ))
        row = connection.execute("SELECT * FROM pins WHERE id = ?", (pin_id,)).fetchone()
        return {**public_pin(row), "delete_token": token}


def delete_pin(pin_id: str, token: str) -> bool:
    digest = hashlib.sha256(token.encode()).hexdigest()
    with connect() as connection:
        row = connection.execute("SELECT token_hash FROM pins WHERE id = ?", (pin_id,)).fetchone()
        if not row or not secrets.compare_digest(row["token_hash"], digest):
            return False
        connection.execute("DELETE FROM pins WHERE id = ?", (pin_id,))
        return True


def rename_pin(pin_id: str, token: str, name: str) -> dict | None:
    digest = hashlib.sha256(token.encode()).hexdigest()
    with connect() as connection:
        row = connection.execute("SELECT token_hash FROM pins WHERE id = ?", (pin_id,)).fetchone()
        if not row or not secrets.compare_digest(row["token_hash"], digest):
            return None
        connection.execute("UPDATE pins SET name = ? WHERE id = ?", (name, pin_id))
        return public_pin(connection.execute("SELECT * FROM pins WHERE id = ?", (pin_id,)).fetchone())
