# Bus Beacon — current implementation status

## Complete WBTC route activation

- All 107 original WBTC register entries are represented in the merged runtime catalogue.
- The 74-route supplied PDF is applied as 71 updates to existing register routes plus 3 separate route variants.
- All 36 register routes absent from the PDF retain their original stop-label sequences; automated comparison confirms 36/36 unchanged sequences.
- All 270 coordinates from `Bus-Beacon-Remaining-PDF-Stops-Filled.xlsx` were imported into the existing coordinate cache. No conflicts or invalid rows were found.
- The merged runtime contains 110 unique route records and 769 stop records. All 110 routes have coordinate-backed stop sequences and are available to journey search.
- Existing route IDs are preserved where they existed. The original 12 demo bus accounts remain; new route records do not automatically receive driver accounts.

## Passenger and GPS integration

- `/api/routes`, `/api/stops`, station search, station-to-route lookup, journey options, journey segments and the tracking WebSocket use the expanded coordinate-backed runtime catalogue.
- Journey segment extraction supports reverse travel and repeated stops in circular sequences.
- Road geometry is requested on demand from OSRM. No straight-line fallback is represented as official route geometry.
- Vehicle positions remain simulated, not live WBTC telemetry.

## Verification and remaining limitations

- `python -m pytest backend -q`: 30 passed.
- `python -m compileall -q backend scripts`: passed.
- Original register transcription visual QA remains pending; route 33's source direction discrepancy remains flagged in the source audit.
- OSRM could not be reached from this execution environment due to DNS/network resolution failure. Geometry API and GPS behavior were tested with deterministic test fixtures, not live upstream routing.
- Frontend production build is blocked because `npm ci` timed out and the environment could not resolve package hosts. The subsequent build attempt reported missing `vite/client` and Node type definitions. Run `npm ci`, `npm run build`, and `npm run lint` on a machine with npm registry access.

See `COMPLETE_ROUTE_ACTIVATION_REPORT.md` and the JSON/CSV validation reports for details.
