"""Refresh the compact GeoNames city index used for nearby place labels."""

import csv
import gzip
import io
from pathlib import Path
from urllib.request import Request, urlopen
from zipfile import ZipFile

BASE = "https://download.geonames.org/export/dump/"
OUTPUT = Path(__file__).resolve().parents[1] / "backend" / "data" / "places.csv.gz"


def download(filename: str) -> bytes:
    request = Request(BASE + filename, headers={"User-Agent": "SkyCast/2.0 (weather project city index)"})
    with urlopen(request, timeout=90) as response:
        return response.read()


def admin_names(filename: str) -> dict[str, str]:
    rows = csv.reader(io.StringIO(download(filename).decode("utf-8")), delimiter="\t")
    return {row[0]: row[1] for row in rows if len(row) >= 2}


def main() -> None:
    archive = download("cities1000.zip")
    admin1 = admin_names("admin1CodesASCII.txt")
    admin2 = admin_names("admin2Codes.txt")
    with ZipFile(io.BytesIO(archive)) as zipped:
        rows = csv.reader(io.StringIO(zipped.read("cities1000.txt").decode("utf-8")), delimiter="\t")
        places = []
        for row in rows:
            if len(row) < 15:
                continue
            region = ".".join((row[8], row[10]))
            district = ".".join((region, row[11]))
            places.append((row[0], row[2] or row[1], row[4], row[5], row[8],
                           admin1.get(region, ""), admin2.get(district, "")))
    if len(places) < 1000:
        raise ValueError("The downloaded GeoNames index looks incomplete.")
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    with OUTPUT.open("wb") as raw, gzip.GzipFile(fileobj=raw, mode="wb", mtime=0) as compressed:
        with io.TextIOWrapper(compressed, encoding="utf-8", newline="") as output:
            writer = csv.writer(output)
            writer.writerow(("id", "name", "latitude", "longitude", "country_code", "region", "district"))
            writer.writerows(places)
    print(f"Saved {len(places)} places to {OUTPUT}")


if __name__ == "__main__":
    main()
