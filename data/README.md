# Bus Beacon transit data

- `wbtc_routes.json`: 107 route-register entries transcribed from the official WBTC PDF; still pending visual proofread.
- `stops.json`: snapshot of the existing 55 coordinate-backed application stops.
- `private_routes.json`: separate private-operator catalog; currently empty.
- `route_audit.json`: initial project inventory.
- `route_stop_sequences.json`: draft sequences including route endpoints. Commas and list hyphens are candidate delimiters; slash compounds are retained and flagged for manual review. Every sequence still requires PDF visual QA.
- `stop_review_queue.json` / `.csv`: aggregated labels, route references, exact-name matches, and unresolved review work. Coordinates remain unassessed.
- `stop_match_review_overrides.json`: prior 72 fuzzy-match suggestions preserved as manual-review-only candidates; none are auto-linked.
- `geometry/`: reserved for reviewed road-following GeoJSON. No new geometry is currently supplied.

Run `python scripts/build_stop_review.py` after editing the route transcription or review overrides, then run `python scripts/validate_route_catalog.py`.

**Safety gate:** no route is activated by this dataset. Do not geocode or generate geometry until stop identity and ordered stop sequence are reviewed.


### Route sequence review outputs

- `route_stop_sequences.json` retains the original parser output and adds `canonicalStopSequence`, `endpointOverlapReview`, `directionReview`, and `reviewFlags`.
- `route_sequence_review_audit.json` and `.csv` summarize review flags by route.
- Canonical sequences preserve published stoppage order. Route origin/destination columns remain separate metadata.
- Slash compounds remain unsplit; all routes remain pending visual PDF QA.


## Frontend review and current validation

The frontend reads all four catalog endpoints through typed functions in `src/services/transitApi.ts`. The Route Data Review workspace is read-only and does not activate routes or modify stop identities.

Run `py scripts/audit_catalog_data.py` to recalculate the current data counts and write `data/validation_report.json`. Run `py scripts/validate_route_catalog.py` to execute the catalog integrity assertions. Current output and test limitations are documented in `TEST_RESULTS.md`.

All 107 WBTC entries remain pending visual PDF QA. The route catalog is not the active journey-search dataset.
