# SkyCast — Weather Intelligence Dashboard

SkyCast is a responsive, interactive weather analytics application. Explore weather history by location, date range, and conditions, then inspect clear, interactive charts and export the filtered records.

## What it does

- Filters observations by location, date, and weather condition.
- Displays the latest observation, average temperature, humidity, rainfall, and wind speed.
- Converts temperatures between Celsius and Fahrenheit.
- Visualizes temperature, rainfall, humidity, and wind patterns with Plotly.
- Previews and downloads filtered records as CSV.
- Handles empty filters and malformed or missing datasets with helpful messages.

## Run locally

Requires Python 3.10 or newer.

```bash
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
python -m pip install -r requirements.txt
streamlit run app.py
```

Open the local address printed by Streamlit. The dashboard reads `data/weather.csv`. If that file is absent, it can also read `project DAE/weather.csv`. To use another dataset, replace `data/weather.csv` with a CSV containing these columns: `Date`, `Temperature`, `Humidity`, `WindSpeed`, `Precipitation`, `Weather`, and `Location`. Dates should be parseable, temperatures are initially interpreted as Celsius, wind speeds as km/h, rainfall as mm, and humidity as percent. `Pressure`, `UV_Index`, and `Visibility` are optional.

## Project structure

```text
app.py                 Streamlit application
data/weather.csv       Sample weather dataset
project DAE/            Original project scripts and source dataset
requirements.txt       Application dependencies
```

## Built with

Python · Streamlit · Pandas · Plotly

## Dataset note

The included CSV is sample project data. Verify its source and measurement methodology before describing its values as official or live weather observations. This application analyzes historical records; it does not provide a live forecast.

## Resume description

> Built SkyCast, an interactive weather analytics dashboard with Streamlit, Pandas, and Plotly, enabling location and date filtering, Celsius/Fahrenheit conversion, multi metric trend visualization, resilient CSV validation, and one click data export.
