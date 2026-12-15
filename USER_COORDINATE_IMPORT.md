# User-supplied stop coordinate import — final merge

The original coordinate cache (`data/geocoding/osm_stop_cache.json`) already contained 874 user-supplied coordinate records from the earlier workbook. This final merge imports the completed workbook `Bus-Beacon-Remaining-PDF-Stops-Filled.xlsx` into that cache.

- 270 rows were present in `Remaining PDF Stops`.
- All 270 rows contained numeric latitude and longitude values within valid geographic ranges.
- All 270 coordinate rows were imported.
- No invalid rows, duplicate-label conflicts, or coordinate conflicts were found.
- The runtime route catalogue now contains 769 distinct stop records used by the merged route set.
- The full merged route set has coordinate coverage for all 110 routes.

The coordinate values are used exactly as supplied. No geocoding or nearby-stop substitution was performed. Existing valid coordinate records are preserved; a conflicting existing coordinate would be reported rather than silently overwritten. User-supplied coordinates are not described as field-survey verified.

See `COMPLETE_ROUTE_ACTIVATION_REPORT.md`, `data/complete_catalog_validation_report.json`, and `data/route_readiness_report.csv` for the route merge, coordinate audit and route-level statuses.

Road geometry is generated on demand through OSRM and is an approximate road-network path, not a verified WBTC bus route shape. Simulated GPS is not actual vehicle telemetry.
