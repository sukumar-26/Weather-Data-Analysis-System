# SkyCast Weather

SkyCast is a responsive weather website with a React and TypeScript interface and a FastAPI service. Search for a city to see current conditions, the next 24 hours, a seven-day forecast, and useful details such as humidity, visibility, pressure, UV index, sunrise, and sunset.

## Features

- Search worldwide places with keyboard-accessible results.
- Current, hourly, and seven-day forecasts use each location's local timezone.
- Switch between Celsius and Fahrenheit, and between km/h and mph.
- Responsive layouts for desktop, tablet, and mobile screens.
- Brief server-side response caching, safe upstream error handling, and a manual refresh.
- Open-Meteo forecasts and geocoding; attribution is shown in the website footer.

## Run on Windows

From the project folder, run the launcher in PowerShell

```powershell
powershell -ExecutionPolicy Bypass -File .\start.ps1
```

The launcher installs the Python dependencies, installs the website packages when needed, builds the website, and opens it in your browser. It selects the next available port if 8000 is occupied. Keep the terminal open while using the site and press Ctrl+C to stop it. Python 3.10+ and Node.js 20.19+ or 22.12+ must be installed.

Use `-NoBrowser` to skip opening the browser or `-Port 8080` to start searching at another port.

## Run in development mode

Requirements: Python 3.10 or newer and Node.js 20.19+ or 22.12+.

1. Install the API dependencies and start the service from the repository root:

   ```powershell
   py -m venv .venv
   .\.venv\Scripts\Activate.ps1
   python -m pip install -r backend\requirements.txt
   python -m uvicorn backend.main:app --reload --host 127.0.0.1 --port 8000
   ```

2. In a second terminal, install and start the website:

   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

3. Open <http://127.0.0.1:5173>. The website forwards `/api` requests to the local service. API documentation is at <http://127.0.0.1:8000/docs>.

To build the website for production, run `npm run build` in `frontend`. The FastAPI service will then serve the built files from `frontend/dist` as well as the API.

## Checks

```powershell
# frontend, from frontend/
npm test
npm run build

# backend, from the repository root after installing dev dependencies
python -m pip install -r backend\dev-requirements.txt
python -m pytest backend\tests
```

The automated tests use mocked weather responses and do not require a live provider connection.

To check the built website and live weather service together, run `python -m backend.tests.live_check` from the repository root after building the frontend. This check requires internet access.

## Data source and limitations

Forecasts and location search are provided by [Open-Meteo](https://open-meteo.com/). Weather data is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); attribution is included in the app. Forecasts are model estimates and may differ from local sensor readings. An internet connection is needed for live forecasts.

## Resume summary

Built SkyCast, a full-stack, responsive weather application with React, TypeScript, FastAPI, and live Open-Meteo data. Implemented worldwide location search, timezone-aware forecast charts, unit conversion, API caching and error handling, accessibility, and responsive design.
