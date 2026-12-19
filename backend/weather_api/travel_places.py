"""Nearby travel discovery using Wikipedia search and Wikidata coordinates."""
import asyncio
import json
import math
import re
import time
from collections import OrderedDict
from functools import lru_cache
from pathlib import Path
from urllib.parse import quote

import httpx

WIKI = "https://en.wikipedia.org/w/api.php"
WIKIDATA = "https://www.wikidata.org/w/api.php"
HEADERS = {"User-Agent": "SkyCastTravel/2.0 (https://github.com/sukumar-26/Weather-Data-Analysis-System)"}

# Match descriptions and names using whole words. Broad non-tourism uses are excluded.
TYPES = [
    ("Beach", r"beach|seashore"),
    ("Heritage", r"temple|church|mosque|fort|fortress|palace|monument|memorial|statue|basilica|cathedral|archaeological|historic site|ruins|mausoleum|shrine|stupa|tomb"),
    ("Museum", r"museum|gallery|art gallery"),
    ("Nature", r"waterfall|falls|sanctuary|national park|wildlife park|garden|gardens|hill|hills|lake|island|cave|caves|forest|viewpoint|botanical park|zoo|nature reserve|nature park"),
    ("Attraction", r"tourist attraction|tourist destination|landmark|heritage site|tourism attraction"),
]
EXCLUDE = re.compile(r"\b(railway|railroad|station|university|college|school|hospital|airport|industrial|technology park|constituency|municipality|politician|cricket|football|bus stop|resort|hotel)\b", re.I)


def category(title, description):
    text = (title + " " + (description or "")).lower()
    if EXCLUDE.search(text) or re.search(r"\b(district|mandal|taluka)\s*$", title, re.I):
        return None
    for name, pattern in TYPES:
        if re.search(r"\b(?:" + pattern + r")\b", text, re.I):
            return name
    return None


def distance(lat1, lon1, lat2, lon2):
    a = math.sin(math.radians(lat2-lat1)/2)**2 + math.cos(math.radians(lat1))*math.cos(math.radians(lat2))*math.sin(math.radians(lon2-lon1)/2)**2
    return 12742 * math.asin(min(1, math.sqrt(a)))


def wiki_coordinate(page):
    for coord in page.get("coordinates", []):
        if coord.get("globe", "earth") == "earth" and "lat" in coord and "lon" in coord:
            return coord["lat"], coord["lon"]
    return None


def entity_coordinate(entity):
    claims = entity.get("claims", {}).get("P625", [])
    for claim in sorted(claims, key=lambda c: c.get("rank") != "preferred"):
        if claim.get("rank") == "deprecated":
            continue
        value = claim.get("mainsnak", {}).get("datavalue", {}).get("value", {})
        if isinstance(value, dict) and value.get("globe", "").endswith("/Q2") and "latitude" in value and "longitude" in value:
            return value["latitude"], value["longitude"]
    return None


class PlaceServiceError(RuntimeError):
    pass


@lru_cache(maxsize=1)
def saved_places():
    path = Path(__file__).resolve().parents[1] / "data" / "nearby-seed.json"
    if not path.exists():
        return {"centers": [], "places": []}
    return json.loads(path.read_text(encoding="utf-8"))


class TravelPlaces:
    def __init__(self, client: httpx.AsyncClient):
        self.client = client
        self.cache = OrderedDict()
        self.pending = {}
        self.limit = asyncio.Semaphore(3)

    def snapshot_nearby(self, lat, lon, radius, fallback=False):
        snapshot = saved_places()
        if not fallback and not any(distance(lat, lon, c[1], c[2]) < 0.5 for c in snapshot["centers"]):
            return None
        results = []
        for place in snapshot["places"]:
            km = distance(lat, lon, place["latitude"], place["longitude"])
            if km <= radius:
                results.append({**place, "distance_km": round(km, 2), "snapshot_date": snapshot.get("updated")})
        results.sort(key=lambda p: (-(p["views_7d"] or 0), p["rank"], p["distance_km"]))
        return results[:30] if results else None

    def snapshot_search(self, query):
        snapshot = saved_places()
        query = query.strip().casefold()
        for name, lat, lon in snapshot["centers"]:
            if query == name.casefold():
                return [{"id": "city-" + name, "name": name, "description": "Saved city location",
                         "category": "Location", "latitude": lat, "longitude": lon, "views_7d": None,
                         "url": "https://en.wikipedia.org/wiki/" + quote(name.replace(" ", "_")),
                         "rank": 0, "snapshot_date": snapshot.get("updated")}]
        matches = [p for p in snapshot["places"] if query in p["name"].casefold()]
        return [{**p, "snapshot_date": snapshot.get("updated")} for p in matches[:15]] or None

    async def _get(self, url, params):
        try:
            async with self.limit:
                response = await self.client.get(url, params=params, headers=HEADERS, timeout=20)
                response.raise_for_status()
                data = response.json()
            if "error" in data:
                raise PlaceServiceError("The place service could not complete this search.")
            return data
        except (httpx.HTTPError, ValueError) as exc:
            raise PlaceServiceError("The place service is temporarily unavailable. Please retry.") from exc

    async def _cached(self, key, operation):
        now = time.monotonic()
        if key in self.cache:
            expires, value = self.cache[key]
            if expires > now:
                self.cache.move_to_end(key)
                return value
            del self.cache[key]
        if key not in self.pending:
            async def run():
                try:
                    value = await operation()
                    self.cache[key] = (time.monotonic() + 1800, value)
                    while len(self.cache) > 256:
                        self.cache.popitem(last=False)
                    return value
                finally:
                    self.pending.pop(key, None)
            self.pending[key] = asyncio.create_task(run())
        return await asyncio.shield(self.pending[key])

    async def _pages(self, search, nearby):
        params = {"action": "query", "generator": "search", "gsrsearch": search,
                  "gsrlimit": 100 if nearby else 30, "prop": "coordinates|description|pageviews|info|pageprops",
                  "ppprop": "wikibase_item", "pvipdays": 7, "inprop": "url", "format": "json"}
        if nearby:
            params["gsrsort"] = "incoming_links_desc"
        data = await self._get(WIKI, params)
        pages = sorted(data.get("query", {}).get("pages", {}).values(), key=lambda p: p.get("index", 9999))
        candidates = []
        for page in pages:
            title = page.get("title", "")
            description = page.get("description") or ""
            kind = category(title, description)
            if nearby and not kind:
                continue
            if not title or not page.get("pageid"):
                continue
            candidates.append((page, kind or "Location"))
            if len(candidates) >= 50:
                break
        ids = list(dict.fromkeys(page.get("pageprops", {}).get("wikibase_item") for page, _ in candidates
                                 if not wiki_coordinate(page) and page.get("pageprops", {}).get("wikibase_item")))
        entities = {}
        if ids:
            result = await self._get(WIKIDATA, {"action": "wbgetentities", "ids": "|".join(ids), "props": "claims", "format": "json"})
            entities = result.get("entities", {})
        output = []
        for page, kind in candidates:
            qid = page.get("pageprops", {}).get("wikibase_item", "")
            coord = wiki_coordinate(page) or entity_coordinate(entities.get(qid, {}))
            if not coord:
                continue
            views = [v for v in (page.get("pageviews") or {}).values() if isinstance(v, int)]
            output.append({"id": str(page["pageid"]), "name": page["title"], "description": page.get("description") or "",
                "category": kind, "latitude": coord[0], "longitude": coord[1], "views_7d": sum(views) if views else None,
                "url": "https://en.wikipedia.org/?curid=" + str(page["pageid"]), "rank": page.get("index", 9999)})
        return output

    async def nearby(self, lat, lon, radius):
        lat, lon = round(lat, 3), round(lon, 3)
        async def operation():
            pages = await self._pages(f"nearcoord:{radius}km,{lat},{lon}", True)
            result = []
            for page in pages:
                km = distance(lat, lon, page["latitude"], page["longitude"])
                if km <= radius:
                    result.append({**page, "distance_km": round(km, 2)})
            result.sort(key=lambda p: (-(p["views_7d"] or 0), p["rank"], p["distance_km"]))
            return result[:30]
        return await self._cached(("near", lat, lon, radius), operation)

    async def search(self, query):
        query = query.strip()
        async def operation():
            pages = await self._pages(query, False)
            return pages[:15]
        return await self._cached(("search", query.casefold()), operation)
