"""Download and credit the Wikimedia Commons photos used by the travel catalog."""
import html
import argparse
import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FILES = {
    "araku": "Nature of Araku Valley 01.jpg",
    "borra": "Borra Cave.jpg",
    "munnar": "Munnar - Tea Plantations.jpg",
    "palolem": "Palolem Beach, South Goa.jpg",
    "coringa": "Backwaters in Coringa reserve, Kakinada.jpg",
}
HEADERS = {"User-Agent": "SkyCastTravel/1.0 (educational weather and tourism project)"}


def get(url):
    for attempt in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=HEADERS), timeout=45) as response:
                return response.read()
        except Exception:
            if attempt == 4:
                raise
            time.sleep(3 * (attempt + 1))


def plain(value):
    return html.unescape(re.sub(r"<[^>]*>", "", value or "")).strip()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", choices=FILES)
    args = parser.parse_args()
    selected = {args.only: FILES[args.only]} if args.only else FILES
    params = urllib.parse.urlencode({"action": "query", "titles": "|".join("File:" + title for title in selected.values()),
        "prop": "imageinfo", "iiprop": "url|extmetadata", "iiurlwidth": 1280, "format": "json"})
    pages = json.loads(get("https://commons.wikimedia.org/w/api.php?" + params))["query"]["pages"].values()
    by_title = {page["title"]: page["imageinfo"][0] for page in pages}
    output = ROOT / "frontend/public/destinations"
    output.mkdir(parents=True, exist_ok=True)
    credit_file = ROOT / "backend/data/photo-credits.json"
    credits = json.loads(credit_file.read_text(encoding="utf-8")) if args.only and credit_file.exists() else {}
    for slug, title in selected.items():
        info = by_title["File:" + title]
        metadata = info["extmetadata"]
        license_name = plain(metadata.get("LicenseShortName", {}).get("value"))
        if not any(term in license_name.lower() for term in ("cc by", "public domain", "cc0")):
            raise ValueError(f"Unsupported license for {title}: {license_name}")
        image_url = info.get("thumburl") or info["url"]
        (output / f"{slug}.jpg").write_bytes(get(image_url))
        credits[slug] = {"title": title, "artist": plain(metadata.get("Artist", {}).get("value")),
            "license": license_name, "license_url": plain(metadata.get("LicenseUrl", {}).get("value")),
            "source": info["descriptionurl"]}
        time.sleep(1)
    credit_file.write_text(json.dumps(credits, indent=2, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    main()
