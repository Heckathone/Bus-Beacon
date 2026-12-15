# Bus Beacon — Complete Route Activation Report

Generated from the copied project and the supplied coordinate workbook.

## Route merge

| Metric | Result |
|---|---:|
| Original WBTC register entries | 107 |
| Routes in supplied PDF update | 74 |
| Existing register routes updated from PDF | 71 |
| Existing register routes absent from PDF | 36 |
| Additional PDF route variants | 3 |
| Total merged route records | 110 |
| Journey-ready routes (complete stop coordinates) | 110 |
| Incomplete-coordinate routes | 0 |

The 36 routes absent from the PDF were compared against the original route-sequence file: **36 of 36 unchanged sequences are identical at the stop-label sequence level**. PDF updates cover 71 existing register entries; three additional variants are kept as separate route records.

## Coordinate import

| Metric | Result |
|---|---:|
| Rows in `Remaining PDF Stops` | 270 |
| Valid coordinate rows imported | 270 |
| Invalid/missing coordinate rows | 0 |
| Conflicting coordinate records | 0 |
| Duplicate workbook labels with conflicting values | 0 |
| Unique stop records in runtime catalogue | 769 |

Coordinates were read directly from the supplied workbook. No geocoding or coordinate inference was performed by this import. Existing valid cache values were not silently overwritten when a conflict was detected.

## Route readiness and limitations

All 110 merged routes have coordinate-backed stop sequences and are exposed through the runtime route/station/journey APIs. `GET /api/routes` returns journey-ready routes; `GET /api/catalog/complete` returns the merged catalogue and route status data.

- Road geometry is generated on demand through the configured OSRM service; it was **not precomputed for all 110 routes** in this run.
- The OSRM connectivity probe could not resolve the external host in this environment. Geometry behavior was tested with deterministic test fixtures, not a live OSRM response.
- Route sequence visual QA against the rendered official WBTC register remains pending for the original register transcription. PDF-derived sequences are sourced from the supplied PDF but also remain flagged for visual QA.
- Simulated vehicle positions are not live WBTC GPS telemetry.
- Route GPS/geometry is an approximation of road routing, not verified official bus-path geometry.
- S-30A contains route descriptor text (`Ultadanga - Salt Lake - Ultadanga` and `Circuitous Service`) rather than physical boarding stops; those descriptors remain in route metadata and are not assigned fabricated coordinates.

## Tests

- Backend pytest suite (`python -m pytest backend -q`): 30 tests passed.
- Frontend production build: not completed because dependency installation timed out; a subsequent build attempt failed because `vite/client` and Node type packages were unavailable.
- Live OSRM probe: unavailable due DNS/network resolution failure.

See `data/complete_catalog_validation_report.json` and `data/route_readiness_report.csv` for machine-readable route-level details.
