"""Refresh the compact GeoNames city index used for nearby place labels."""

import csv
import gzip
import io
from pathlib import Path
from urllib.request import Request, urlopen
from zipfile import ZipFile

SOURCE = "https://download.geonames.org/export/dump/cities5000.zip"
OUTPUT = Path(__file__).resolve().parents[1] / "backend" / "data" / "places.csv.gz"


def main() -> None:
    request = Request(SOURCE, headers={"User-Agent": "SkyCast/2.0 (weather project city index)"})
    with urlopen(request, timeout=60) as response:
        archive = response.read()
    with ZipFile(io.BytesIO(archive)) as zipped:
        rows = csv.reader(io.StringIO(zipped.read("cities5000.txt").decode("utf-8")), delimiter="\t")
        places = [(row[0], row[2] or row[1], row[4], row[5], row[8]) for row in rows if len(row) >= 15]
    if len(places) < 1000:
        raise ValueError("The downloaded GeoNames index looks incomplete.")
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    with OUTPUT.open("wb") as raw, gzip.GzipFile(fileobj=raw, mode="wb", mtime=0) as compressed:
        with io.TextIOWrapper(compressed, encoding="utf-8", newline="") as output:
            writer = csv.writer(output)
            writer.writerow(("id", "name", "latitude", "longitude", "country_code"))
            writer.writerows(places)
    print(f"Saved {len(places)} places to {OUTPUT}")


if __name__ == "__main__":
    main()
