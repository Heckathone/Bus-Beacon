# Bus Beacon — road geometry implementation report

## Source inspection findings

- The existing map already uses Leaflet plus `@maplibre/maplibre-gl-leaflet` and a Maptoolkit dark vector style. The base-map provider and attribution code were retained.
- Selected and alternative route lines were previously produced by `routeCoords(stopIds)`, which simply looked up stop lat/lon values and passed them directly to `L.polyline`. This created straight chords between stops.
- The supplied project contains ordered stop IDs and stop coordinates for 12 map-ready routes, but no GTFS `shapes.txt` and no reviewed route-shape GeoJSON. The 107-entry WBTC catalog is a route-register transcription and its stop sequences are explicitly marked pending visual QA; those entries are not used as if they were verified map routes.
- The backend GPS engine is a simulated GPS provider. This change preserves it and does not relabel simulated positions as live telemetry.

## Implemented

- Added `backend/route_geometry.py` and `GET /api/routes/{route_id}/geometry`.
- The backend sends the route's ordered mapped stop coordinates to OSRM's Route service, requests full GeoJSON geometry, validates returned coordinates, removes adjacent duplicate geometry points, and returns both GeoJSON `[lon, lat]` and Leaflet `[lat, lon]` coordinate formats.
- Added a 24-hour in-memory route cache and per-route in-flight request locks. GPS WebSocket frames do not trigger route geometry requests.
- Updated selected and muted route rendering to use the backend road geometry. If routing fails, the line is not replaced with a straight-line fallback; an error toast is shown for the selected route.
- Preserved bus markers, stop markers, selection callbacks, WebSocket tracking, Maptoolkit base layer, and the existing right-hand panel. Added a visible note that the line is an OSRM driving-profile road approximation.
- Added backend routing configuration to `.env.example`, `ROUTE_GEOMETRY.md`, API unit tests, and Windows setup instructions.

## Routing source and accuracy

**Engine:** OSRM Route API, using OpenStreetMap road-network data and the `driving` profile by default.

**Classification:** Road-network approximation only. This is not a bus-specific profile and does not prove that a WBTC bus actually follows that path. It may use roads or access rules that differ from bus operations. A verified GTFS `shapes.txt` feed or operator-published shape geometry should replace the approximation when available. Production deployments should use a managed/self-hosted routing service with appropriate vehicle restrictions and an availability commitment. The public OSRM demo endpoint has no production SLA and may rate-limit.

## Files changed or added

- `backend/route_geometry.py` — new OSRM routing, validation, caching and response metadata.
- `backend/main.py` — new route-geometry API endpoint.
- `backend/test_route_geometry.py` — mocked upstream geometry and validation tests.
- `src/services/transitApi.ts` — typed geometry API client, request de-duplication and frontend cache.
- `src/components/LiveMapSection.tsx` — road geometry for selected and muted route overlays; no straight-line line fallback.
- `src/components/map/map.css` — approximation disclosure styling.
- `.env.example` — backend routing environment examples.
- `README.md` — project setup and road-geometry summary.
- `ROUTE_GEOMETRY.md` — routing details, accuracy caveats, configuration and setup.

## Dependencies

No new frontend or Python package dependencies were added. The implementation uses Python's standard-library `urllib`, `asyncio`, and JSON modules.

## Tests actually executed

- `python -m compileall -q backend` — PASS.
- `python -m unittest discover -s backend -p "test_*.py" -v` — PASS (2 tests).
- `python scripts/validate_route_catalog.py` — PASS.
- FastAPI import/startup and health endpoint via `TestClient` — PASS.
- Route geometry endpoint contract via mocked OSRM response — PASS.
- Frontend `npm run build` — NOT PASS / BLOCKED: `tsc` reports missing `vite/client` and `node` type definitions. `npm ci` was attempted twice but timed out in this environment; `node_modules` remained incomplete.
- Live OSRM request for the supplied AC-5 stop sequence — NOT VERIFIED: outbound request from this execution environment failed. The route API integration is implemented, but a successful external Kolkata geometry response and visual road-by-road comparison could not be confirmed here.
- Browser visual checks, real Maptoolkit-key loading, WebSocket browser regression and production deployment — NOT PERFORMED.

## Remaining setup and verification

1. Provide a valid, domain-restricted `VITE_MAPTOOLKIT_API_KEY` in the frontend `.env`.
2. Ensure the backend can reach the configured OSRM endpoint.
3. Run `npm ci` and `npm run build` on a machine with package-registry access.
4. Test the AC-5 geometry endpoint and visually compare it with current Kolkata roads.
5. Replace approximation geometry with operator-verified GTFS shapes when available.
