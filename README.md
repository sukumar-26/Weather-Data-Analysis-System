# SkyCast Travel Atlas & Weather

SkyCast is a responsive travel and weather website with a React and TypeScript interface and a FastAPI service. The public landing page introduces the travel atlas. Sign in or create an account to explore destinations, save favorites and plan trips. The weather dashboard is also available without an account through **Weather**.

## Travel atlas

- Search for a city or landmark, or select a point on the interactive map to find nearby attractions. Choose a radius from 5 to 50 km, filter by type, and select a result for its guide and local weather.
- Nearby discovery uses English Wikipedia search and Wikidata coordinates. Results are ranked by recent Wikipedia article views when available, then search relevance and distance. Article views indicate online interest and do not measure visitor numbers.
- A dated, attributed snapshot of 110 places around eight Indian cities provides quick results and a limited fallback when the public services are unavailable. Use **Refresh live** to request current results. Refresh the snapshot with `python -m scripts.update_nearby_seed`.
- Browse five curated Indian destinations with locally stored, credited Wikimedia Commons photos and tourism sources.
- Filter by category, search by name or state, and explore the interactive map.
- View live conditions and seven-day forecasts for each destination. The dashboard ranks places using current forecast thresholds and profile interests.
- Save favorites, create and edit dated multi-destination trips, and update travel interests in a private account.
- Open the full weather dashboard at a destination's coordinates.

Accounts and trips are stored in `var/travel.sqlite3`. Set `SKYCAST_TRAVEL_DB` to change the path. Passwords are salted and hashed with PBKDF2, and sessions use HTTP-only cookies and server-side expiry. For HTTPS hosting set `SKYCAST_SECURE_COOKIES=1` and `SKYCAST_PUBLIC_ORIGIN` to the exact public origin, for example `https://your-domain.example`. Mount a persistent writable volume at `/app/var` in Docker. Use HTTPS for any public deployment.

The featured guide catalog covers five places in India. Nearby discovery depends on Wikipedia coverage, English descriptions and available coordinates, so some attractions are missing. Saved results cover a limited area and can become outdated. Check local access, weather and official warnings before travel. Favorites and trip plans currently support the featured guides. Accounts do not yet include email verification or password recovery. SQLite and in-memory rate limits suit a single instance. A multi-instance deployment needs shared storage and coordinated rate limiting.

Place information comes from [Wikipedia](https://en.wikipedia.org/) and [Wikidata](https://www.wikidata.org/), with source links on each result. Wikipedia content is available under [CC BY-SA](https://en.wikipedia.org/wiki/Wikipedia:Copyrights) and Wikidata structured data under [CC0](https://www.wikidata.org/wiki/Wikidata:Licensing). Maps use OpenStreetMap tiles with attribution.

Photo credits and licenses appear on each card and in the destination guide. The originals and licensing details are listed in `backend/data/photo-credits.json`. Run `python scripts/update_tourism_photos.py` to refresh the credited images from Wikimedia Commons.

## Features

- Search worldwide places with keyboard-accessible results.
- Current, hourly, and seven-day forecasts use each location's local timezone.
- Switch between Celsius and Fahrenheit, and between km/h and mph.
- Responsive layouts for desktop, tablet, and mobile screens.
- Brief server-side response caching, safe upstream error handling, and a manual refresh.
- Open-Meteo forecasts and geocoding; attribution is shown in the website footer.
- Explore a map of sampled temperature, precipitation and wind. Pan or zoom to refresh the samples, then select a point for its forecast.
- View forecast risk indicators and suggestions for clothing, travel and outdoor plans.
- Compare daily temperatures and total precipitation over 30 or 90 days using historical model data.
- View official National Weather Service alerts for US cities. Elsewhere, the alerts panel provides forecast indicators and directs users to their local weather authority.

## Explore tools

Choose **Explore** in the navigation. The map uses Leaflet and OpenStreetMap tiles, with attribution on the map. Its markers show model values at individual points. The rain layer shows the provider's current precipitation interval in millimetres. The map loads tiles directly from OpenStreetMap.

Click the map or select its center to see the nearest indexed city, latitude and longitude with compass directions, and the bearing from the current forecast location. Drag the pin to adjust it. The city lookup uses a local, compact extract of [GeoNames](https://www.geonames.org/export/) city data under CC BY. It identifies the nearest indexed city within 25 km, so a pin may lie outside that city's boundaries. Enter a more precise name when appropriate.

Choose **Share pin** to publish the displayed name and exact coordinates to the server. Other visitors to the same server can see shared names on the map and in the list. Search shared places by name. The browser that published a pin can rename or remove it while it retains its editing token. Pins are stored in `var/pins.sqlite3` by default. Set `SKYCAST_PIN_DB` to use another writable path. Shared pins are anonymous and public, so avoid entering private information.

Use **Save place** to keep a location in this browser, or **Use my location** to request device location permission. Saved places remain on the device. The **Compare cities** tool shows up to three forecasts side by side. Browser notifications are optional forecast reminders for the selected location. They require permission and an open page, and are separate from official warnings.

## India district warnings

The optional IMD integration uses the [official district warning API](https://api.imd.gov.in/public/api_reference.html). Obtain an API key from IMD and configure it on the server before starting SkyCast. In PowerShell, set `$env:IMD_API_KEY` to your key. The default header is `X-API-Key`. If IMD specifies a different header or prefix, set `$env:IMD_API_KEY_HEADER` and `$env:IMD_API_KEY_PREFIX` accordingly. For example, use `Authorization` and `Bearer` only if your issued credentials require them. Never commit the key. Docker deployments can pass these environment variables with `-e` or use their hosting provider's secret settings.

Without a key, the Alerts tab links to IMD and explains the unavailable state. District matching is approximate when using a map pin. Select the correct district manually when needed. Live IMD access must be verified with your issued credentials.

Forecast indicators use simple thresholds for heat, wind, rain, thunderstorms and UV. They are planning guidance. Official US alerts come from the National Weather Service and depend on its coverage and availability. The history view uses Open-Meteo's archive and ends five days before the current UTC date to allow for publication delays. Values are estimates from weather models.

## Deploy with Docker

Build and run the container from the repository root

```powershell
docker build -t skycast .
docker run --rm -p 8000:8000 -e NWS_CONTACT="your-contact-email" skycast
```

Open <http://127.0.0.1:8000>. Hosting platforms can set the `PORT` environment variable. Set `NWS_CONTACT` to a real contact email for the National Weather Service request identifier. Configure HTTPS at your hosting provider.

Mount a persistent writable volume at `/app/var` to retain shared pins across container replacements. A single server instance can use SQLite. Multiple instances need a shared database and coordinated rate limiting.

Before public deployment, review [Open-Meteo usage terms](https://open-meteo.com/en/terms), [OpenStreetMap tile usage policy](https://operations.osmfoundation.org/policies/tiles/), and [National Weather Service API guidance](https://www.weather.gov/documentation/services-web-api). Public tile servers have usage limits and no service guarantee. Choose a suitable tile provider for high traffic.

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

Run `python -m backend.tests.explore_check` to check the live map, history and US alert services.

With the site running, run `npm run check:explore` from `frontend` to check the Explore controls in Microsoft Edge. Set `SKYCAST_BROWSER_PATH` to use another installed Chromium browser or `SKYCAST_URL` to check a different server address.

Run `npm run check:travel` against an isolated server to check registration, favorites, trips, profile, map, mobile layout and login. This check creates a test account in the server's travel database. Set `SKYCAST_TRAVEL_DB` to a separate test database before starting that server.

For the full browser walkthrough, start a separate server with isolated `SKYCAST_TRAVEL_DB` and `SKYCAST_PIN_DB` paths. From `frontend`, set `SKYCAST_URL` to that server and `SKYCAST_CHECK_ISOLATED=1`, then run `npm run check:site`. It creates test accounts and a temporary shared pin, and uses simulated browser location and notification permissions. Live weather and US alerts require internet access.

Set `SKYCAST_CHECK_SHARING=1` for the browser check to create and remove a test pin and verify it in a second browser session. Use an isolated test server and database for this check.

Run `python -m backend.tests.nearby_check` to verify live attraction discovery. With the same isolated server settings, run `npm run check:nearby` from `frontend` to check location search, map selection, radius, weather navigation and mobile layout.

## Data source and limitations

Forecasts and location search are provided by [Open-Meteo](https://open-meteo.com/). Weather data is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); attribution is included in the app. Forecasts are model estimates and may differ from local sensor readings. An internet connection is needed for live forecasts.

## Current limitations

- Forecast accuracy varies with location, terrain, weather model and forecast horizon.
- Map markers show sampled model values. They do not provide continuous radar imagery.
- Official alerts are available for US locations through the National Weather Service and for Indian districts when IMD credentials are configured. Other locations show forecast risk indicators.
- Browser reminders require an open page and permission. They use forecast thresholds and cannot replace emergency alerts.
- Recommendations use fixed forecast thresholds and are general planning guidance.
- Historical data comes from model estimates and ends five days before the current UTC date to allow for publication delays.
- Live features require internet access. Public hosting and higher traffic require reviewing provider terms and tile usage limits.

City names are displayed without accent marks on Latin letters for readability. The original provider name is retained and shown on hover where supported. Other writing systems are preserved.

## Resume summary

Built SkyCast, a full-stack, responsive weather application with React, TypeScript, FastAPI, and live Open-Meteo data. Implemented worldwide location search, timezone-aware forecast charts, unit conversion, API caching and error handling, accessibility, and responsive design.
