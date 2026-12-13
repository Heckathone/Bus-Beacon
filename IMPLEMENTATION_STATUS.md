# Bus Beacon route catalog implementation

## Delivered

- All 107 entries from the official WBTC intra-city register are represented in `data/wbtc_routes.json`.
- The existing 55-stop application registry is snapshotted in `data/stops.json`.
- Private routes are structurally separated in `data/private_routes.json` (empty pending verified records).
- New read-only API endpoints expose the register catalog without changing the active journey-search endpoint:
  - `GET /api/catalog/wbtc`
  - `GET /api/catalog/private`
- `GET /api/routes` remains unchanged and still returns the 12 existing map-ready WBTC routes.

## Phase 2B update — draft sequence parser corrected

- Added `scripts/build_stop_review.py` to regenerate route stop-sequence candidates and the aggregated review queue.
- Comma-separated stoppage lists are now segmented into individual candidate labels; list hyphens are also segmented, with `NH-6` and `No.-1` protected as internal hyphens.
- Slash-separated compounds remain intact and are flagged for manual review.
- Consecutive duplicate labels are retained and reported; no automatic deduplication occurs.
- The previous 72 fuzzy-match suggestions are carried forward as suggestions only.
- Current draft output: 107 route sequences, 679 unique labels, 1,680 occurrences including endpoints; 41 slash compounds flagged; 36 consecutive duplicate pairs retained. These are not certified physical-stop counts.

## Not yet delivered

- Visual proofreading of all transcribed stoppage text and candidate segment boundaries against the PDF page images.
- Complete geocoding of stops missing from the current 55-stop registry.
- Reviewed road-following GeoJSON geometry.
- GPS interpolation along road geometry.
- Adding new routes to journey search. This is intentionally gated until stop and geometry verification is complete.
- Private-route import; there were no private route records in the supplied project.

## Validation

Run from the project root:

```bash
python scripts/validate_route_catalog.py
python -m compileall -q backend
```

Frontend build was attempted with `npm run build` but could not run because this working copy lacks installed `vite` and `@types/node` packages. Run `npm ci` in an environment with package-registry access, then `npm run build`.

## Phase 2 — Stop-name verification workflow (draft)

- Added `data/stop_review_queue.json` with normalized published stop labels, spelling variants, route references, occurrence counts, exact-name matches against existing stop names/short names, and non-binding fuzzy suggestions.
- Added `data/route_stop_sequences.json` with draft stop sequences for all 107 WBTC entries, including origin/destination endpoints.
- Added read-only endpoints `GET /api/catalog/stop-review` and `GET /api/catalog/route-stop-sequences`.
- Matching is deliberately conservative: only exact normalized aliases are linked. Fuzzy candidates are suggestions and require manual confirmation.
- No coordinates were generated, no existing stop coordinates were changed, and no register-only route was activated.
- Important limitation: the WBTC transcription itself is still pending visual QA against the rendered official PDF. The current delimiter parser treats hyphens as stop separators; review route sequences before geocoding or activation.


## Phase 2C — canonical route sequence review

- Added `canonicalStopSequence` to all 107 WBTC route sequence records. It preserves the published stoppage order and does not add route origin/destination metadata as duplicate visits.
- Preserved the original `stopSequence` and published transcription for auditability.
- Recorded 36 endpoint overlaps across 30 routes; each is represented once in the canonical sequence. No intermediate repeated visits are automatically removed.
- Kept all 41 slash compounds intact and flagged across 24 routes.
- Flagged Route 33's origin/destination versus printed stoppage-order conflict; source order is preserved.
- Added JSON and CSV route-sequence audit reports.
- All 107 routes remain pending visual PDF QA; no coordinates, geometry, operating status, or route activation has been inferred.


## Frontend integration update — 13 December 2026

- Added catalog response types in `src/types/transit.ts`.
- Added typed read-only API functions for `/api/catalog/wbtc`, `/api/catalog/private`, `/api/catalog/stop-review`, and `/api/catalog/route-stop-sequences` in `src/services/transitApi.ts`.
- Added one retry for catalog fetch failures.
- Added `src/components/RouteDataReview.tsx` with WBTC catalog search, route sequence selection, canonical stop display, endpoint/direction flags, stop review search and match-status filtering.
- Added Route Data navigation in `src/components/Navbar.tsx`.
- Kept the catalog read-only and separate from the existing 12-route journey planner.
- Corrected the initial notification text to include AC-30 and to describe map positions as simulated coordinate interpolation rather than road-following or live GPS.
- Added configurable exact-origin CORS via `BUS_BEACON_CORS_ORIGINS`.

## Additional validation and tests

- `scripts/audit_catalog_data.py` writes `data/validation_report.json` from current checked-in data.
- `backend/tests/test_catalog_api.py` adds five FastAPI endpoint/regression tests.
- Python catalog validation, Python compilation and all five API tests pass.
- TypeScript app and Vite config type checks pass using the available global TypeScript 5.8.3 compiler.
- Production Vite build and Oxlint remain blocked in the Linux audit environment because the supplied `node_modules` archive lacks Linux-native TypeScript/Rolldown/Oxlint bindings. See `TEST_RESULTS.md`.

See `PROJECT_AUDIT.md`, `NEXT_PHASE_PLAN.md`, and `TEST_RESULTS.md` for the current audit and next-phase gates.
