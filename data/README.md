# Bus Beacon transit data

## Source records and review artifacts

- `wbtc_routes.json`: 107 original WBTC route-register entries; the source transcription remains pending visual proofreading.
- `stops.json`: original snapshot of 55 coordinate-backed application stops; this is not the complete runtime stop list.
- `pdf_route_sequences.json`: 74 route sequences from the supplied cleaned PDF.
- `route_stop_sequences.json`: original 107-register route sequences with the supplied PDF overlaid at runtime; 36 routes absent from the PDF retain their original stop-label sequences.
- `private_routes.json`: separate private-operator catalog; currently empty.
- `route_audit.json`, `stop_review_queue.json` / `.csv`, `route_sequence_review_audit.json` / `.csv`: source transcription and stop identity review artifacts. Slash compounds and Route 33 direction conflict remain flagged.
- `geocoding/osm_stop_cache.json`: existing coordinate cache merged with the 270 remaining user-supplied workbook coordinates.
- `complete_catalog_validation_report.json`: final route and coordinate import audit.
- `route_readiness_report.csv`: route-by-route readiness, coordinate coverage, sequence QA and geometry status.
- `geometry/`: reserved for reviewed road-following GeoJSON; OSRM geometry is currently generated on demand and is not operator-verified.

## Runtime activation

The generated runtime catalogue is `backend/data/complete_route_catalog.json`. It contains 110 route records: 107 original register entries with 71 PDF updates applied, plus 3 separate PDF variants. The 36 register routes not updated by the PDF retain their original stop sequences. All 110 routes currently have complete coordinate coverage and are available to passenger journey search. The runtime stop catalogue contains 769 records.

The 270 remaining coordinate rows were imported from `Bus-Beacon-Remaining-PDF-Stops-Filled.xlsx`. Coordinates are used as supplied; this process does not geocode or infer coordinates. User-supplied coordinates are not described as field-survey verified.

`GET /api/catalog/complete` exposes the full merged route catalogue. `GET /api/catalog/pdf-routes/status` exposes activation counts. `GET /api/routes` and passenger journey endpoints use the coordinate-backed route set.

## Rebuilding and validation

Run `python scripts/activate_complete_catalog.py --workbook Bus-Beacon-Remaining-PDF-Stops-Filled.xlsx` from the project root to rebuild the runtime catalogue in a development environment with `openpyxl` installed. Run `python scripts/validate_route_catalog.py` to validate source route-sequence integrity; that script does not perform the runtime coordinate import.

**Remaining limitations:** original WBTC transcription visual QA remains pending; OSRM road geometry is approximate and generated on demand; simulated GPS is not live vehicle telemetry.
