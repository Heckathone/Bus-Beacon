# Bus Beacon — WBTC route data audit and implementation status

## Official source

West Bengal Transport Corporation (WBTC), **WBTC Intra City Routes** (6-page PDF):
https://wbtconline.in/assets/pdf/INTRA_CITY_RTS_Latest-small.pdf

The register contains 107 numbered entries and provides route number, originating point, terminating point and stoppage text. It does not provide geocoordinates, road geometry, current service-operation status, fares or live GPS positions.

## Confirmed project inventory

- Existing frontend WBTC route records: 12.
- Existing backend WBTC route records: 12.
- Existing stop registry: 55 stops.
- Private-route records in the supplied project: 0.
- Official WBTC register entries transcribed into the new catalog: 107.
- Additional register entries not currently active in the journey/map dataset: 95.

The existing 12 route numbers are: AC-1, AC-2, AC-4, AC-5, AC-12, AC-12D, AC-39, AC-40, E-1, E-4, S-2 and AC-30. All 12 are present in the official register catalog.

## Work implemented in this step

- Added `data/wbtc_routes.json` containing all 107 register entries, source URL and page references, raw-ish stoppage transcription, and explicit verification/activation statuses.
- Added `data/stops.json` as a snapshot of the existing 55-stop registry, retaining its current coordinate provenance and verification flags.
- Added `data/private_routes.json` as a separate, intentionally empty private-operator catalog.
- Added `data/route_audit.json` with machine-readable inventory and verification status.
- Added `backend/data/route_catalog.py` to read the shared catalog files.
- Added read-only API endpoints `/api/catalog/wbtc` and `/api/catalog/private`.
- Preserved `/api/routes` as the existing 12-route journey/map-ready dataset to avoid exposing routes with incomplete stop coordinates as if they were ready.
- Added `scripts/validate_route_catalog.py` to check register entry count, unique route numbers, source metadata, stop registry integrity, existing route coverage and private catalog separation.

## Verification status and caveats

The 107 entries are an initial transcription from the official PDF's extracted text. They still require visual QA against the rendered PDF pages; punctuation and spacing may be normalized. All entries are marked `transcribed_pending_visual_qa` and `operatingStatus: unverified`.

The 95 additional register entries are catalogued but not activated in journey search or the map. Their stops must first be reconciled against the existing registry, geocoded, and reviewed. A PDF route listing is not proof that a route is currently operating.

Road-following geometry has not yet been generated. `data/geometry/` is reserved for reviewed GeoJSON output. Geometry generation is blocked until stop coordinates and route stop order are reviewed. No straight-line route is being mislabeled as road geometry.

## Phase 2B — conservative sequence segmentation draft

The first stop-sequence parser was found to leave comma-separated lists as one large label (for example, route 15). It has been replaced with `scripts/build_stop_review.py`.

- Commas and route-list hyphens are split into candidate sequence items; they are not treated as proof that each item is a distinct physical bus stop.
- Slash-separated compounds such as `Kaikhali/Haldiram` and `Rabindra Sadan/PTS` are retained as single labels and flagged for manual review rather than split or auto-matched.
- Internal hyphens in `NH-6` and `No.-1` are protected from delimiter splitting.
- Origin and destination remain explicit endpoint records. Consecutive duplicates are retained and separately flagged rather than silently removed.
- The previous 72 fuzzy-match suggestions are preserved as manual-review-only candidates in `data/stop_match_review_overrides.json`; none are auto-linked.
- The regenerated draft currently contains 679 unique labels and 1,680 occurrences including endpoints; 41 slash compounds are flagged and 36 consecutive duplicate pairs are retained for review. These counts are parser outputs, not verified counts of physical stops.
- Every sequence remains `draft_pending_visual_pdf_qa`; no coordinates, road geometry, or route activation were added.

Run `python scripts/build_stop_review.py` to regenerate the queue and sequences, followed by `python scripts/validate_route_catalog.py`.

## Private routes

Private routes have their own `data/private_routes.json`. The original project had no private-route records to migrate. The catalog remains empty until verified private operator routes are provided or sourced.

## Next implementation steps

1. Visually QA all six PDF pages and resolve uncertain transcription.
2. Normalize stop names into canonical stop IDs while retaining source labels.
3. Geocode missing stops and manually review ambiguous locations.
4. Generate road-following geometry from ordered stops using a road network, then review it.
5. Gradually enable routes in journey search only when their required data is ready.
6. Extend GPS simulation to move along reviewed road geometry while retaining the current simulation mode and API compatibility.
7. Add verified private routes independently.


## 13 December 2026 — recalculated data audit and frontend integration

The checked-in data was recalculated with `scripts/audit_catalog_data.py`. Current results: 107 unique WBTC route entries; 55 existing stops; 0 private routes; 679 draft labels; 1,680 occurrences including endpoints; 1,466 canonical sequence entries; 30 endpoint-overlap routes with 36 overlap occurrences; 41 slash compounds; one direction conflict (Route 33); and all 107 routes still pending visual PDF QA. Machine-readable output is in `data/validation_report.json`.

The four catalog endpoints were not consumed by the original frontend. This has now been addressed with typed API functions and a read-only Route Data Review workspace. The original 12 active routes remain the only route set used by the existing journey planner.

The map simulation interpolates between configured stop coordinates. This is not road-following route geometry and is not live vehicle GPS. No catalog route has been activated, and no operational ETA is claimed.

See `PROJECT_AUDIT.md` for feature-by-feature findings and `TEST_RESULTS.md` for executed checks and environment limitations.
