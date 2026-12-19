"""Private accounts and travel plans stored in a local SQLite database."""
import hashlib
import json
import os
import secrets
import sqlite3
import time
import uuid
from collections import deque
from contextlib import contextmanager
from pathlib import Path
from threading import Lock

from backend.weather_api.destinations import BY_ID, CATEGORIES

DEFAULT_DB = Path(__file__).resolve().parents[2] / "var" / "travel.sqlite3"
ITERATIONS = 600_000
SESSION_SECONDS = 7 * 24 * 3600
_attempts = {}
_lock = Lock()


@contextmanager
def database():
    path = Path(os.environ.get("SKYCAST_TRAVEL_DB", str(DEFAULT_DB)))
    path.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(path, timeout=10)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys = ON")
    try:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
          password_hash TEXT NOT NULL, interests TEXT NOT NULL DEFAULT '[]'
        );
        CREATE TABLE IF NOT EXISTS sessions (
          token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          expires INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS favorites (
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, destination TEXT NOT NULL,
          PRIMARY KEY(user_id, destination)
        );
        CREATE TABLE IF NOT EXISTS trips (
          id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          title TEXT NOT NULL, start_date TEXT NOT NULL, end_date TEXT NOT NULL,
          destinations TEXT NOT NULL, notes TEXT NOT NULL
        );
        """)
        with db:
            yield db
    finally:
        db.close()


def password_hash(password, salt=None):
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), ITERATIONS).hex()
    return salt + "$" + digest


def verify_password(password, stored):
    try:
        salt, _ = stored.split("$", 1)
        return secrets.compare_digest(password_hash(password, salt), stored)
    except ValueError:
        return False


def token_hash(token):
    return hashlib.sha256(token.encode()).hexdigest()


def allow_auth_attempt(client):
    now = time.monotonic()
    with _lock:
        if len(_attempts) > 10000:
            for key in list(_attempts):
                if not _attempts[key] or now - _attempts[key][-1] > 60:
                    del _attempts[key]
        times = _attempts.setdefault(client, deque())
        while times and now - times[0] > 60:
            times.popleft()
        if len(times) >= 10:
            return False
        times.append(now)
        return True


def public_user(row):
    return {"id": row["id"], "name": row["name"], "email": row["email"],
            "interests": json.loads(row["interests"])}


def register(email, name, password):
    digest = password_hash(password)
    user_id = str(uuid.uuid4())
    try:
        with database() as db:
            db.execute("INSERT INTO users(id,email,name,password_hash) VALUES (?,?,?,?)", (user_id, email, name, digest))
            return public_user(db.execute("SELECT * FROM users WHERE id=?", (user_id,)).fetchone())
    except sqlite3.IntegrityError:
        return None


def authenticate(email, password):
    with database() as db:
        row = db.execute("SELECT * FROM users WHERE email=?", (email,)).fetchone()
    stored = row["password_hash"] if row else "00000000000000000000000000000000$" + "0" * 64
    valid = verify_password(password, stored)
    return public_user(row) if row and valid else None


def create_session(user_id):
    token = secrets.token_urlsafe(32)
    with database() as db:
        db.execute("DELETE FROM sessions WHERE expires <= ?", (int(time.time()),))
        db.execute("INSERT INTO sessions VALUES (?,?,?)", (token_hash(token), user_id, int(time.time()) + SESSION_SECONDS))
    return token


def session_user(token):
    if not token or len(token) > 100:
        return None
    with database() as db:
        row = db.execute("""SELECT users.* FROM users JOIN sessions ON users.id=sessions.user_id
            WHERE sessions.token_hash=? AND sessions.expires>?""", (token_hash(token), int(time.time()))).fetchone()
        return public_user(row) if row else None


def end_session(token):
    with database() as db:
        db.execute("DELETE FROM sessions WHERE token_hash=?", (token_hash(token),))


def update_profile(user_id, name, interests):
    if not set(interests) <= CATEGORIES:
        raise ValueError("Choose valid travel interests.")
    with database() as db:
        db.execute("UPDATE users SET name=?, interests=? WHERE id=?", (name, json.dumps(interests), user_id))
        return public_user(db.execute("SELECT * FROM users WHERE id=?", (user_id,)).fetchone())


def favorites(user_id):
    with database() as db:
        return [row[0] for row in db.execute("SELECT destination FROM favorites WHERE user_id=?", (user_id,))]


def set_favorite(user_id, destination, enabled):
    if destination not in BY_ID:
        raise ValueError("Unknown destination.")
    with database() as db:
        if enabled:
            db.execute("INSERT OR IGNORE INTO favorites VALUES (?,?)", (user_id, destination))
        else:
            db.execute("DELETE FROM favorites WHERE user_id=? AND destination=?", (user_id, destination))
    return favorites(user_id)


def trip_row(row):
    return {"id": row["id"], "title": row["title"], "start_date": row["start_date"],
            "end_date": row["end_date"], "destinations": json.loads(row["destinations"]), "notes": row["notes"]}


def trips(user_id):
    with database() as db:
        return [trip_row(row) for row in db.execute("SELECT * FROM trips WHERE user_id=? ORDER BY start_date", (user_id,))]


def save_trip(user_id, data, trip_id=None):
    if not data["destinations"] or any(place not in BY_ID for place in data["destinations"]):
        raise ValueError("Choose at least one listed destination.")
    if data["end_date"] < data["start_date"]:
        raise ValueError("End date must be on or after the start date.")
    values = (data['title'], str(data['start_date']), str(data['end_date']),
              json.dumps(list(dict.fromkeys(data['destinations']))), data['notes'])
    with database() as db:
        if trip_id:
            result = db.execute("UPDATE trips SET title=?, start_date=?, end_date=?, destinations=?, notes=? WHERE id=? AND user_id=?", (*values, trip_id, user_id))
            if not result.rowcount:
                return None
        else:
            trip_id = str(uuid.uuid4())
            db.execute("INSERT INTO trips VALUES (?,?,?,?,?,?,?)", (trip_id, user_id, *values))
        return trip_row(db.execute("SELECT * FROM trips WHERE id=? AND user_id=?", (trip_id, user_id)).fetchone())


def delete_trip(user_id, trip_id):
    with database() as db:
        return db.execute("DELETE FROM trips WHERE id=? AND user_id=?", (trip_id, user_id)).rowcount > 0
