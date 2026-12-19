# SkyCast — Weather, where you are

SkyCast is a location-aware weather app with real forecast data and a separate historical data explorer. Search for a city or postcode to see modeled current conditions, the next 24 hours, and a seven-day outlook in that location's local time.

## Features

- Search locations globally by city or postcode.
- View forecast-provider current conditions, apparent temperature, humidity, precipitation, wind direction, and UV index.
- Explore hourly temperatures and precipitation probabilities, then compare daily highs, lows, rainfall, sunrise, and sunset for seven days.
- Switch between Celsius and Fahrenheit, and between kilometres per hour and miles per hour.
- See clear labels and icons for standard World Meteorological Organization weather codes.
- Browse a distinct historical analysis based on the project's included CSV and export filtered records.
- Cache successful location searches for one day and forecasts for 15 minutes; provide readable error messages if the service is unavailable.

## Start on Windows

Requires Python 3.10 or newer and an internet connection for location search and live forecast data.

```powershell
py -3 -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe -m streamlit run app.py
```

To run without activating the virtual environment, call Python from the environment directly:

```powershell
.\.venv\Scripts\python.exe -m streamlit run app.py
```

Keep that PowerShell window open while using the app at `http://localhost:8502`. Press `Ctrl+C` in the window when you want to stop it. The app is configured to listen only on this computer. The previous default port (8501) was unavailable on this computer, so SkyCast uses 8502.

On macOS/Linux, replace the setup commands with `python3 -m venv .venv` and `source .venv/bin/activate`.

## Weather data and attribution

Search and forecasts use the [Open-Meteo Geocoding API](https://open-meteo.com/en/docs/geocoding-api) and [Weather Forecast API](https://open-meteo.com/en/docs). The APIs need no key for their free non-commercial tier. Requests time out and return helpful errors; live data is cached briefly to keep repeat visits responsive. Open-Meteo weather data is provided under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and requires attribution, shown in the app. Review [Open-Meteo's current usage terms](https://open-meteo.com/en/pricing) before commercial use.

Forecast values are weather-model estimates, not a reading from a street-level sensor or an official warning service. The app presents the provider's returned observation time and location timezone; forecasts and availability can vary by place and model.

## Historical analysis

The separate historical view reads `data/weather.csv`; if unavailable, it checks the original `project DAE/weather.csv`. It automatically excludes future-dated rows, so sample values are never presented as observed history before their date. To supply another file, provide `Date`, `Temperature`, `Humidity`, `WindSpeed`, `Precipitation`, `Weather`, and `Location` columns. Dates must be parseable. Temperature values are treated as Celsius, wind as km/h, rainfall as mm, and humidity as percent. Other columns are displayed when present. The included CSV is sample project data; it is not represented as verified official observations or used to generate a live forecast.

## Project structure

```text
app.py                 Streamlit interface: live forecast and history
weather_service.py     Validated geocoding and forecast API client
data/weather.csv       Sample dataset for historical analysis
requirements.txt       Python application dependencies
```

## Tech stack

Python · Streamlit · Pandas · Plotly · Open-Meteo

## Resume description

> Built SkyCast, a location-aware weather application with a cached, timeout-protected forecast API client, global place search, WMO condition decoding, and local-time hourly and seven-day views; developed a separate filterable historical analysis and CSV export workflow with Streamlit, Pandas, and Plotly.
