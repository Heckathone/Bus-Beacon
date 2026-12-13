# Bus Beacon

Kolkata public-bus journey discovery prototype with a React + TypeScript frontend and FastAPI backend.

The application currently combines:
- A journey planner using the original 12 map-ready application routes.
- A Leaflet map and timeline/notification experience.
- A clearly labelled simulated GPS mode.
- A source-backed WBTC register catalog with draft stop-review and canonical sequence data.
- A read-only Route Data Review workspace for catalog verification.

**Important data boundary:** the 107 WBTC register entries are transcribed records, not proof of current operation. They remain pending visual QA against the official PDF. They are not automatically added to the active journey planner. The register does not supply coordinates, road geometry, live GPS, fares or service status.

## Requirements

- Node.js compatible with the Vite version in `package.json`.
- Python 3.11+ recommended.
- PowerShell on Windows (commands below).

## Run locally

### 1. Backend

From the repository root:

```powershell
py -m venv backend\.venv
.\backend\.venv\Scripts\Activate.ps1
py -m pip install -r backend\requirements.txt
cd backend
py -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

The API is available at `http://127.0.0.1:8000`. Interactive API docs: `http://127.0.0.1:8000/docs`.

### 2. Frontend

Open a second PowerShell terminal at the repository root:

```powershell
npm ci
$env:VITE_API_BASE_URL="http://127.0.0.1:8000"
$env:VITE_WS_BASE_URL="ws://127.0.0.1:8000"
npm run dev
```

Open the Vite URL shown in the terminal (normally `http://localhost:5173`).

The frontend defaults to the local API base URL if `VITE_API_BASE_URL` is not set. For deployment, configure both frontend API/WebSocket URLs and the backend CORS allowlist.

## Configuration

Frontend build-time variables:

```dotenv
VITE_API_BASE_URL=http://127.0.0.1:8000
VITE_WS_BASE_URL=ws://127.0.0.1:8000
```

Backend CORS configuration is an explicit comma-separated list of origins (scheme + host + optional port; no path):

```powershell
$env:BUS_BEACON_CORS_ORIGINS="https://your-frontend.example,http://localhost:5173"
```

Do not use a wildcard origin with credentialed CORS. The backend retains local development origins when this variable is unset.

## API overview

- `GET /api/health`
- `GET /api/stops`
- `GET /api/routes` — original 12 active/map-ready application routes
- `GET /api/buses?source={stopId}&destination={stopId}`
- `POST /api/simulation/pause`
- `POST /api/simulation/resume`
- `POST /api/simulation/reset`
- `WS /ws/tracking`
- `GET /api/catalog/wbtc`
- `GET /api/catalog/private`
- `GET /api/catalog/stop-review`
- `GET /api/catalog/route-stop-sequences`

The catalog endpoints are read-only. The frontend Route Data Review workspace consumes all four catalog endpoints.

## Data validation and tests

From the repository root:

```powershell
py scripts\validate_route_catalog.py
py scripts\audit_catalog_data.py
py -m compileall -q backend
```

Install test dependencies and run the API regression suite:

```powershell
py -m pip install -r backend\requirements-dev.txt
cd backend
py -m unittest discover -s tests -v
cd ..
```

Frontend checks:

```powershell
npm ci
npm run build
npm run lint
```

See `PROJECT_AUDIT.md`, `TEST_RESULTS.md`, and `NEXT_PHASE_PLAN.md` for audit findings, current limitations and gated next steps.

## GPS and verification limitations

The current GPS engine is a demo simulation. It interpolates positions between configured stop coordinates and does not follow road geometry. It is not live vehicle telemetry and must not be presented as operational bus tracking or used for production ETA.

Before adding catalog routes to journey search:
1. Visually verify the source transcription.
2. Confirm stop identities.
3. Verify coordinates with trustworthy evidence.
4. Generate and review road-following geometry.
5. Record an auditable approval.

Do not infer operation status, fares, coordinates, geometry or vehicle locations from the WBTC register.
