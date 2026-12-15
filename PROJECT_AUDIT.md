# Bus Beacon — Project Audit

> **Historical snapshot:** This audit documents the project before the final complete-route activation. Its statements that only 12 routes were active, coordinates were incomplete, and the full catalogue was not journey-searchable have been superseded by `COMPLETE_ROUTE_ACTIVATION_REPORT.md` and `IMPLEMENTATION_STATUS.md`. The current runtime contains 110 journey-ready routes. The original transcription visual-QA and live OSRM limitations remain.

Audit basis: the supplied repository archive, inspected on 13 December 2026. This audit distinguishes checked-in implementation from claims that require external or visual evidence.

## Executive summary

The existing React application and FastAPI simulation backend are present. The backend exposes the four source-backed catalog resources, but the original frontend did not consume them. This update adds typed frontend access and a read-only Route Data Review workspace without adding catalog routes to the active journey planner.

The data validator and API regression tests pass in the available Python environment. The TypeScript application and Vite production bundle could not both be built with the archive's platform-specific dependency binaries in this Linux execution environment. A standalone TypeScript check using the available global TypeScript 5.8.3 compiler passes.

## Project inventory

| Area | Files / contents | Observed implementation |
|---|---|---|
| Frontend entry | `src/main.tsx`, `src/App.tsx` | React application; planner, results, map, timeline, alerts, notifications |
| Frontend UI | `src/components/*.tsx` | Navbar, hero, bus results, Leaflet map, timeline, alerts, notifications, footer |
| Frontend data | `src/data/kolkataTransit.ts` | 12 existing map-ready routes and local stop data |
| Frontend types | `src/types/transit.ts` | Existing journey types; catalog types added in this update |
| Frontend API | `src/services/transitApi.ts` | Stops, bus query, simulation controls and WebSocket; four catalog fetchers added |
| Backend API | `backend/main.py` | FastAPI health, stops, active routes, simulation, WebSocket and four catalog endpoints |
| Backend route data | `backend/data/kolkata_routes.py` | Existing active routes and 55 stop records |
| Backend GPS | `backend/gps_engine.py` | Simulated positions interpolated between configured stop coordinates |
| Catalog reader | `backend/data/route_catalog.py` | Read-only JSON catalog loading |
| Data | `data/*.json`, CSV, `data/geometry/` | 107-route WBTC register, 55-stop snapshot, draft review queue and canonical sequences; no reviewed geometry supplied |
| Scripts | `scripts/*.py` | Sequence generation, review application and catalog validation; data audit report generator added |
| Tests | `backend/tests/test_catalog_api.py` | Five API regression tests added |
| Documentation | Root and `data/` Markdown files | Existing status notes updated; this audit, next-phase plan and test report added |

## Feature audit

| Feature | Backend status | Frontend status | Data status | Test status | Problems found | Required action |
|---|---|---|---|---|---|---|
| Existing journey planner | COMPLETE | COMPLETE | COMPLETE for existing app dataset | PARTIAL | No browser automation available | Preserve and run browser regression in a normal dev environment |
| Existing 12 active routes | COMPLETE | COMPLETE | COMPLETE as existing app records | PASS | Must remain separate from unverified catalog | Keep active route contract unchanged |
| Stops endpoint | COMPLETE | COMPLETE | COMPLETE (55 records) | PASS | Coordinate correctness/provenance needs independent review | Preserve; review source evidence before relying on precision |
| Simulated GPS | COMPLETE | COMPLETE | PARTIAL | PASS for API contract | Straight interpolation between stop coordinates is not road-following GPS and is not real vehicle telemetry | Keep explicitly labelled simulated; do not calculate operational ETA from it |
| WBTC catalog endpoint | COMPLETE | COMPLETE (integrated in this update) | COMPLETE as transcription | PASS | All entries still require PDF visual QA | Compare against official PDF before approving |
| Private catalog endpoint | COMPLETE | COMPLETE (integrated in this update) | COMPLETE but empty | PASS | No private source records supplied | Research separately; do not fabricate records |
| Stop review endpoint | COMPLETE | COMPLETE (integrated in this update) | COMPLETE as draft queue | PASS | Draft segmentation and suggestions are not confirmed stop identities | Manual verification and evidence capture |
| Route sequence endpoint | COMPLETE | COMPLETE (integrated in this update) | COMPLETE as draft/canonical candidate records | PASS | Visual QA pending; Route 33 direction conflict | Preserve source order and review against PDF |
| Route review interface | BACKEND ONLY before update | COMPLETE for read-only review after update | COMPLETE for displayed fields | Typecheck PASS; browser test BLOCKED | No write/approval workflow | Add evidence-backed workflow only after data QA design |
| Coordinate verification | PARTIAL | MISSING | PARTIAL | NEEDS MANUAL VERIFICATION | Existing 55 coordinates are present; 107 catalog routes do not establish new coordinates | Verify each stop identity and source before geocoding |
| Road-following geometry | MISSING | MISSING | MISSING | BLOCKED | No reviewed geometry supplied | Wait for verified ordered stop coordinates |
| Real vehicle GPS ingestion | MISSING | MISSING | MISSING | BLOCKED | No provider/feed credentials or source supplied | Identify actual provider/GTFS-RT source first |
| Operational ETA | MISSING | MISSING | MISSING | BLOCKED | Existing ETA is simulation-derived | Requires real geometry, vehicle feed and calibrated model |
| Route approval/audit workflow | PARTIAL | PARTIAL | PARTIAL | BLOCKED | Current catalog endpoints are read-only; no reviewer identity, evidence store or approval API | Design backend-enforced audit and approval model before writes |

## Frontend integration findings

Before this update, the frontend did not contain any use of `canonicalStopSequence`, `canonicalSequenceReviewStatus`, `directionReview`, `endpointOverlapReview`, `reviewFlags`, `/api/catalog/stop-review`, or `/api/catalog/route-stop-sequences`.

This update adds:

- Catalog response interfaces in `src/types/transit.ts`.
- `fetchWbtcCatalog`, `fetchPrivateCatalog`, `fetchStopReviewQueue`, and `fetchRouteStopSequences` in `src/services/transitApi.ts`.
- A single retry for failed catalog requests.
- `src/components/RouteDataReview.tsx` with catalog search, sequence selection and stop-match filtering.
- Navbar navigation to the review workspace.

The review workspace displays published transcription separately from canonical draft sequence and explicitly marks routes as pending visual QA / not approved for activation. The 12-route journey planner remains sourced from the existing `kolkataTransit.ts` data.

## Data integrity findings

Recalculated from checked-in JSON:

- 107 WBTC entries and 107 unique route numbers.
- 55 existing stops.
- 0 private route records.
- 679 unique draft stop labels.
- 1,680 draft occurrences including route endpoints.
- 1,466 canonical sequence entries.
- 36 endpoint-overlap occurrences across 30 routes.
- 41 slash-compound labels.
- 1 direction conflict: Route 33.
- 107 routes remain pending visual PDF QA.

The 41 slash compounds remain intact. Route 33's published sequence begins at Paikpara and ends at Chetla while register origin/destination metadata says Chetla to Paikpara; the printed sequence has not been reversed. No coordinates, geometry, live operation status, fare or route activation were inferred.

## Reliability and security observations

- Catalog endpoints are read-only and currently do not require authentication. That is acceptable for public source data, but any future mutation or approval endpoints must enforce backend authorization and audit history.
- CORS previously allowed only localhost origins. `BUS_BEACON_CORS_ORIGINS` is now supported for explicit deployment origins; configure exact scheme/host/port origins in deployment settings.
- Frontend API base URL defaults to localhost. A deployed frontend must set `VITE_API_BASE_URL` and, if needed, `VITE_WS_BASE_URL`.
- WebSocket reconnection is automatic. There is no bounded backoff or explicit retry ceiling.
- The backend simulation task is process-local and runs per application worker; do not scale multiple workers and assume shared simulation state.
- GPS positions are simulated by straight coordinate interpolation between known stops, not actual road geometry or live vehicle positions.
- No secret values were found in `.env.example`; deployment secrets and production configuration were not available for audit.

## Outstanding manual verification

1. Visually compare every WBTC register entry against the six-page official PDF.
2. Confirm stop-label segmentation and route direction, especially Route 33 and slash compounds.
3. Verify stop identities and coordinate sources; do not treat exact-name matching as physical-stop proof.
4. Review existing 55 stop coordinate provenance and accuracy.
5. Obtain authoritative private operator route data before adding records.
6. Obtain a real vehicle data source before implementing live tracking or operational ETA.
