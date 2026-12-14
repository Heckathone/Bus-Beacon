# Bus Beacon — Source Audit and Repair Report

**Audit date:** 14 December 2026  
**Scope:** Uploaded `bus_beacon_project` archive and current Maptoolkit Community documentation.

## Executive summary

The existing project was retained. The Maptoolkit integration configuration and loading sequence were corrected, WebSocket reconnect handling now preserves the last backend frame and labels it as stale, unsupported live/on-time claims were replaced with simulated-data wording, and backend CORS origins can be configured through an environment variable.

The backend checks and route-catalog validation passed. A complete frontend build, lint run, and browser/WebGL map test could not be completed because npm dependency installation did not finish in this environment. The frontend is therefore **not certified as build-passing** in this report.

## Findings and changes

| Area | Finding | Action / status |
|---|---|---|
| Maptoolkit URL | Existing code used `styles.maptoolkit.net` and a style slug not listed in current official docs. | Changed to `https://styles.maptoolkit.org/dark.json` by default; supported style slugs are validated. |
| Maptoolkit authentication | Existing code blocked map startup unless `VITE_MAPTOOLKIT_API_KEY` was set. | Removed the API-key requirement; the current Community Vector Tiles documentation says no key is required. |
| Leaflet adapter loading | Existing code statically imported a named `maplibreGL` export. Current Maptoolkit Leaflet instructions describe a UMD adapter that must be dynamically imported after assigning the MapLibre module to `window.maplibregl`. | Changed to the documented loading order, with retry and teardown guards for asynchronous loading. |
| Attribution | Existing fallback attribution handling used a custom matcher and did not use the exact current Maptoolkit copyright destination. | Passes the required clickable Maptoolkit and OpenStreetMap copyright links to the Leaflet adapter; retains the official Leaflet logo control. Increased attribution text from 8px to 10px. |
| WebSocket reconnect | `App.tsx` discarded `backendBuses` on reconnect/offline, losing the last known backend positions. | Retains the last frame and marks it as stale until a new frame arrives. The connection badge differentiates current, stale, and local-simulation states. |
| Transit status wording | UI used unsupported labels such as “On time” and “Network operating normally” even though the backend is simulated and route operation status is unverified. | Replaced these with “Simulated”/“Simulated service data” wording. Also clarified the stop-sequence preview is not verified road geometry. |
| Backend CORS | Allowed origins were hardcoded to four local Vite URLs. | Added `BUS_BEACON_CORS_ORIGINS`; local defaults are preserved. |
| Setup documentation | README was still the default Vite template. | Replaced with Bus Beacon architecture, Windows setup commands, environment settings, checks, and known limitations. |

## Files modified

- `.env.example`
- `README.md`
- `AUDIT_REPORT.md`
- `backend/main.py`
- `src/App.tsx`
- `src/components/BusResults.tsx`
- `src/components/Footer.tsx`
- `src/components/JourneyProgress.tsx`
- `src/components/LiveMapSection.tsx`
- `src/components/Navbar.tsx`
- `src/components/map/MapStatusOverlay.tsx`
- `src/components/map/maptoolkitBasemap.ts`
- `src/config/maptoolkit.ts`
- `src/index.css`

No dependency was added or removed. `package.json` and `package-lock.json` were not changed.

## Backend verification

Executed successfully:

- Python bytecode compilation: `python -m compileall -q backend`
- Route catalog validator: `python scripts/validate_route_catalog.py`
- FastAPI TestClient checks for `/api/health`, `/api/stops`, `/api/routes`, `/api/catalog/wbtc`, `/api/catalog/private`, `/api/catalog/stop-review`, `/api/catalog/route-stop-sequences`, and `/api/buses`.
- Invalid and identical stop IDs correctly returned HTTP 400.
- Simulation pause, resume, and reset endpoints.
- WebSocket initial GPS frame, valid subscription update, invalid subscription response, and disconnect cleanup.

The route catalog validator reported 107 WBTC entries, 55 existing stops, canonical sequence checks, and no inferred coordinates or route activation.

## Frontend verification

**Not passed / not completed:**

- `npm ci` timed out while installing packages.
- `npm ci --offline` failed because the cached `zustand@5.1.0` package was unavailable.
- `npm run build` could not start TypeScript checking because the incomplete `node_modules` tree lacked `vite/client` and `@types/node`.
- `npm run lint` could not run because `oxlint` was not installed in the incomplete dependency tree.
- No browser session was available to verify WebGL rendering, actual style requests, mobile layout, marker interaction, or logo/copyright visibility after drag/resize.

These are environment/dependency-installation blockers, not evidence that the final frontend build passes. Run `npm ci`, `npm run build`, and `npm run lint` on a machine with npm registry access before treating the frontend as release-ready.

## Remaining issues and constraints

1. **Road-following route geometry is not present.** `data/geometry/README.md` explicitly says reviewed road-following GeoJSON has not been generated. The current map draws lines by connecting stop coordinates. The UI now labels this as a stop-sequence preview, not verified road geometry. I did not invent curved paths or claim road accuracy. To finish this correctly, the project needs reviewed stop identities/order and verified road-following GeoJSON for each route.
2. **GPS is simulated.** The FastAPI `SimulatedGpsEngine` advances buses along stop sequences. No real GPS or GTFS-Realtime provider is configured.
3. **Operating status, occupancy, and real arrival accuracy are not verified.** Do not interpret simulation estimates or UI statuses as an operator feed.
4. **No database is configured.** The backend uses in-memory simulation state and repository datasets.
5. **Map runtime verification remains outstanding.** The style URL and attribution implementation follow current official documentation, but browser/WebGL testing still needs to be done after dependencies install.

## Official Maptoolkit references checked

- Vector styles and documented dark URL: https://docs.maptoolkit.org/map-styles/
- Leaflet adapter setup: https://docs.maptoolkit.org/platform-libraries/leaflet/
- Attribution requirements: https://docs.maptoolkit.org/attribution/
- Community terms: https://www.maptoolkit.org/tos
