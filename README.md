# Bus Beacon

Bus Beacon is a React + TypeScript + Vite transit dashboard backed by FastAPI. It currently uses the project's Kolkata stop/route dataset and **simulated GPS telemetry**. It is not connected to a verified live bus GPS feed.

## Requirements

- Node.js 22 or newer and npm
- Python 3.10 or newer
- A modern browser with WebGL enabled for the Maptoolkit vector basemap

## Run on Windows

Open two PowerShell terminals in the extracted `bus_beacon_project` folder.

### 1. Backend

```powershell
cd backend
py -3 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

If PowerShell blocks activation, use `\.venv\Scripts\python.exe -m pip install -r requirements.txt` and `\.venv\Scripts\python.exe -m uvicorn main:app --reload --host 127.0.0.1 --port 8000` instead.

Backend health check: <http://127.0.0.1:8000/api/health>

### 2. Frontend

In a second terminal, from the project root:

```powershell
npm ci
Copy-Item .env.example .env
npm run dev
```

Open the Vite URL printed in the terminal (normally <http://localhost:5173>).

### 3. Optional environment settings

Copy `.env.example` to `.env` and set values only when you need to override local defaults:

- `VITE_API_BASE_URL`: FastAPI HTTP origin; defaults to `http://127.0.0.1:8000`.
- `VITE_WS_BASE_URL`: FastAPI WebSocket origin; defaults to the HTTP origin with `ws`/`wss`.
- `VITE_MAPTOOLKIT_STYLE`: one of `summer`, `winter`, `street`, `light`, `dark`, `cycling`, or `hiking`; defaults to `dark`.
- `BUS_BEACON_CORS_ORIGINS`: comma-separated allowed frontend origins for the backend. Defaults to localhost ports 5173 and 5174. Set it in the backend PowerShell terminal before starting Uvicorn, for example: `$env:BUS_BEACON_CORS_ORIGINS = "http://localhost:5173"`.

Maptoolkit's Community Vector Tiles style URLs currently require **no API key**. The map uses `https://styles.maptoolkit.org/dark.json` by default. Keep the Maptoolkit logo and copyright links visible on the map.

## Checks

```powershell
# Frontend
npm run build
npm run lint

# Backend (from project root)
py -3 -m compileall backend
cd backend
py -3 -m unittest test_route_geometry tests.test_catalog_api tests.test_gps_engine
cd ..
py -3 scripts\validate_route_catalog.py
```

## Current data and limitations

- The backend's GPS provider is simulated. A production live service requires a real GPS/GTFS-Realtime provider.
- Simulated vehicle positions move by distance along the same OSRM road geometry requested by the map. Speed changes gradually, stop dwells are modeled, and station status distinguishes approaching, arriving, at station, just departed, passed, and not reachable.
- The backend needs access to the configured OSRM service to initialize a route's simulated vehicle. Routes without routable geometry are omitted from live GPS results; the app does not draw straight-line substitutes or run a separate browser GPS simulation.
- The map-ready catalog contains route records but no verified fleet size or individual vehicle IDs. The simulator therefore provides one synthetic vehicle state per mapped route; it does not invent extra same-route vehicles.
- The current `data/geometry/` directory does not contain reviewed operator-supplied route shapes. OSRM's public `driving` profile is a road-network approximation, not a verified WBTC bus path, and may select roads buses cannot use.
- Route-register records and draft stop sequences are deliberately kept separate from the smaller map-ready route dataset until stop identity, sequence and coordinates are reviewed.
- The route catalogue and GPS simulation remain repository-backed/in-memory; the role-based account and trip records use a local SQLite database.

## Complete WBTC route catalogue

The complete merged catalogue is exposed through `GET /api/catalog/complete`, with activation counts at `GET /api/catalog/pdf-routes/status`. Passenger route and stop endpoints now use the complete coordinate-backed dataset. See `COMPLETE_ROUTE_ACTIVATION_REPORT.md`, `data/complete_catalog_validation_report.json`, and `data/route_readiness_report.csv` for the import and route-level audit.

To rebuild the merged data from the supplied workbook in a development environment, install `backend/requirements-dev.txt` and run from the project root:

```powershell
py -3 scripts\activate_complete_catalog.py --workbook .\Bus-Beacon-Remaining-PDF-Stops-Filled.xlsx
```

## Architecture

- `src/`: React dashboard, Leaflet map, MapLibre vector basemap adapter, markers, UI and transit API client.
- `backend/`: FastAPI REST/WebSocket service and simulated GPS engine.
- `data/`: source-backed route catalogs, review queues and audit records.

## Pickup-to-destination journey planning

Select a destination with Smart Station Search, then choose a pickup stop from the routes serving that destination. The Journey Planner requests direction-aware route options and draws only the chosen pickup-to-destination section of the route's existing OSRM road geometry. Intermediate stops, road distance and estimated duration are shown with eligible approaching buses. Clearing the pickup returns to station-wide route and bus discovery.

- `GET /api/journey/options?pickup_id={stopId}&destination_id={stopId}` returns routes and buses that can currently reach the pickup in the correct direction.
- `GET /api/journey/segment?route_id={routeId}&pickup_id={stopId}&destination_id={stopId}` returns a clipped road polyline and ordered stops. Reverse-direction journeys are returned in pickup-to-destination order.
- The clipped endpoints are projected onto the existing polyline, including positions between its vertices; the source route geometry is not modified, and no straight-line substitute is drawn.

## Passenger, Driver and Admin demo access

The app now opens with a role-based sign-in screen. For local demonstrations, set
`BUS_BEACON_DEMO_MODE=true` in the backend environment (this is the local default).
The backend seeds passenger and administrator demo accounts. The original 12 demo bus accounts are retained for the existing demo fleet; newly added route records do not automatically receive driver accounts. Additional drivers must be explicitly provisioned and assigned to a bus.

- Passenger: `passenger_demo` / `Passenger@123`
- Admin: `admin_demo` / `Admin@123`
- Existing driver demo credentials, if provisioned in the supplied database, are shown in the Driver tab's **Show demo access credentials** panel.

The local SQLite auth store is created at `backend/bus_beacon_auth.sqlite3` by default.
Set `BUS_BEACON_AUTH_DB` to move it to persistent storage. Before deployment, set
`BUS_BEACON_DEMO_MODE=false` and provide a long random `BUS_BEACON_SECRET`; never expose
demo credentials on a public deployment. User passwords are PBKDF2-SHA256 hashed, and
API access tokens are HMAC-signed and checked against active database accounts.

Driver trip controls record start, pause, resume and end transitions against the driver's
assigned bus. The existing simulated GPS engine remains the source of live map movement;
trip controls do not claim to provide physical-device GPS telemetry.
