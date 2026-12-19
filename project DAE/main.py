"""Print a compact summary of the project's sample weather data."""

from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data" / "weather.csv"
if not DATA.is_file():
    DATA = Path(__file__).resolve().parent / "weather.csv"

frame = pd.read_csv(DATA)
frame["Date"] = pd.to_datetime(frame["Date"], errors="coerce")
frame = frame.dropna(subset=["Date"]).drop_duplicates()
today = pd.Timestamp.now().normalize()
future_records = int((frame["Date"] > today).sum())
frame = frame[frame["Date"] <= today]

if frame.empty:
    print("No sample weather records dated today or earlier.")
    raise SystemExit(0)

print(f"SkyCast historical sample — {len(frame):,} records through today")
if future_records:
    print(f"Excluded {future_records:,} future-dated sample records from historical statistics.")
print(f"Date range: {frame['Date'].min():%Y-%m-%d} to {frame['Date'].max():%Y-%m-%d}")
print(f"Locations: {frame['Location'].nunique()}")
print(f"Average temperature: {frame['Temperature'].mean():.1f} °C")
print(f"High / low: {frame['Temperature'].max():.1f} / {frame['Temperature'].min():.1f} °C")
print(f"Average humidity: {frame['Humidity'].mean():.1f}%")
print(f"Average wind: {frame['WindSpeed'].mean():.1f} km/h")
print(f"Total precipitation: {frame['Precipitation'].sum():.1f} mm")
print("\nWeather conditions:")
print(frame["Weather"].value_counts().to_string())
