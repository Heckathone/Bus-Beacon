# Bus Beacon road-route geometry

## What changed

The selected and muted route overlays no longer join stop coordinates with straight
Leaflet polylines. The frontend requests `GET /api/routes/{route_id}/geometry`;
the FastAPI service sends the route's existing ordered `stopIds` to OSRM's Route
service and returns the full GeoJSON LineString. OSRM returns coordinates in
`[longitude, latitude]` order; the backend validates them and also returns a
Leaflet-friendly `[latitude, longitude]` array. Adjacent duplicate points are removed.

The existing Maptoolkit dark basemap, Leaflet map instance, markers, stop popups,
selection callbacks and WebSocket bus-position updates are kept separate from
route geometry. Route requests are cached in the backend (default 24 hours) and
deduplicated in the frontend while a request is pending. GPS ticks do not trigger
route requests or recreate route lines.

The backend GPS engine loads the same route geometry before publishing a vehicle.
It advances a persistent distance-along-route state with gradual acceleration,
controlled traffic slowdowns and station dwell times. REST and WebSocket responses
serialize that same state. The frontend interpolates markers only between those
backend fixes. If road geometry cannot be loaded, the route is not emitted as a
moving GPS vehicle.

The map-ready route records do not include verified fleet sizes or vehicle IDs.
The simulator maintains one synthetic vehicle per mapped route rather than
inventing additional buses on a route.

## Important accuracy limitation

The current project has no GTFS `shapes.txt` or reviewed route GeoJSON. Its route
catalog contains ordered stop IDs, not the actual paths taken by WBTC buses.
Therefore the implementation uses the public OSRM `driving` profile as a
**road-network approximation**. It follows mapped, routable roads through the
ordered stop waypoints, but it is not proof of the actual WBTC bus path and may
choose roads that buses cannot use. The UI labels this explicitly. Do not present
it as a verified bus-service shape.

For verified operator routes, import agency-supplied GTFS `shapes.txt` and bind
each trip's `shape_id` to its ordered shape points. That source should take
precedence over the OSRM approximation. For a production routing deployment,
configure a self-hosted OSRM graph or another provider with a supported bus
profile and appropriate access restrictions. The public OSRM demo endpoint has
no availability guarantee and may rate-limit requests; it is suitable for
development/testing, not a production service-level commitment.

## Configuration

Backend environment variables (read by FastAPI):

- `OSRM_BASE_URL` — defaults to `https://router.project-osrm.org`
- `OSRM_PROFILE` — defaults to `driving`
- `OSRM_TIMEOUT_SECONDS` — defaults to `12`
- `ROUTE_CACHE_TTL_SECONDS` — defaults to `86400` (24 hours)

Copy `.env.example` to `.env` as a reference. The backend process must receive
these variables from its shell or deployment environment; Vite does not load
backend variables automatically. Do not prefix backend settings with `VITE_`.

## API

`GET /api/routes/{route_id}/geometry`

Success response includes `geometry` (GeoJSON LineString), `coordinates`
(Leaflet `[lat, lng]` array), distance/duration estimates from the routing
engine, source/profile metadata, and `isActualBusServiceGeometry: false`.
Unknown route IDs return 404. Invalid/missing stops or no connected route return
a 4xx response; upstream failures/timeouts return 502. There is deliberately no
straight-line fallback when road routing fails.

## Windows setup

From the extracted project directory:

```powershell
# Frontend
npm ci
Copy-Item .env.example .env
# Edit .env and set VITE_MAPTOOLKIT_API_KEY to your own Maptoolkit key.
npm run build
npm run dev

# Backend (in a second PowerShell window)
py -m venv .venv
.venv\\Scripts\\Activate.ps1
py -m pip install -r backend\\requirements.txt
# Set backend routing variables in this shell if needed:
$env:OSRM_BASE_URL = "https://router.project-osrm.org"
$env:OSRM_PROFILE = "driving"
$env:OSRM_TIMEOUT_SECONDS = "12"
$env:ROUTE_CACHE_TTL_SECONDS = "86400"
cd backend
py -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

## Tests and known limitations

Run from the project root:

```powershell
py -m compileall -q backend
py -m unittest discover -s backend -p "test_*.py"
py scripts\\validate_route_catalog.py
npm ci
npm run build
```

The current GPS engine remains the project's existing simulated GPS engine;
this change does not turn simulated positions into live vehicle telemetry or
snap actual GPS reports to the route. Actual GPS and planned route geometry
remain separate.
