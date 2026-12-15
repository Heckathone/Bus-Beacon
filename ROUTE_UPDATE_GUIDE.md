# Bus Beacon — PDF route updates and live journey activation

## How the route sources are applied

`BUS_ROUTES_BACKEND_READY.pdf` is treated as an **update sheet**, not a replacement for the existing 107-route WBTC register.

- All 74 route sequences in the PDF are applied to the matching register routes.
- 71 PDF routes match an existing register entry (including route-label variants such as `D-17` / `D17`, `AC-30S` / `AC-30S (IT Spl.)`, and `34B` / `S-34B`).
- Three route variants present in the PDF are retained as additional sequence entries: `D5/1`, `EB-12 Variant 2`, and `S-32A via Howrah Side`. `EB-12 Variant 1` updates the existing `EB-12` entry.
- The 36 register routes not listed in the PDF are left unchanged.
- The original register transcription remains available. The WBTC catalogue endpoint exposes PDF update details as an overlay rather than silently overwriting the original source record.

The merged sequence catalogue therefore contains 110 entries: 107 original register entries plus three additional variants.

## Enable the PDF routes in live journey planning

The PDF contains ordered stop names, not coordinates. Journey planning needs coordinates for every stop to request a road-network path and simulate a vehicle along it. The included geocoder uses OpenStreetMap Nominatim-compatible search, saves each result locally, and can resume after interruption.

From the repository root:

Windows PowerShell:

```powershell
py scripts\geocode_pdf_routes.py --dry-run
py scripts\geocode_pdf_routes.py
```

macOS/Linux:

```bash
python3 scripts/geocode_pdf_routes.py --dry-run
python3 scripts/geocode_pdf_routes.py
```

The script:

- Reuses existing project coordinates when a stop label matches an existing stop name or short name.
- Geocodes remaining unique stop labels one at a time, with at least a 1.1-second interval, a descriptive User-Agent, and a Kolkata-metro bounding box.
- Saves the cache to `data/geocoding/osm_stop_cache.json` after each lookup.
- Writes coordinate-backed routes to `backend/data/pdf_routes_geocoded.json`.
- Activates a route only when every stop in that route has a coordinate. Unresolved routes are listed in `pendingRoutes`; no placeholder coordinates are invented.
- Merges the PDF routes into the active route list while preserving existing route IDs where a route is being updated. Routes absent from the PDF remain in the active list unchanged.

Then restart the FastAPI backend. The existing endpoints `/api/routes`, `/api/stops`, `/api/journey/options`, `/api/journey/segment`, `/api/buses`, and `/ws/tracking` use the merged active catalogue automatically.

## Important accuracy labels

- Stop order: supplied PDF.
- New stop coordinates: approximate OpenStreetMap name geocodes; not field-verified.
- Road geometry: OSRM road-network approximation; not a verified WBTC bus-service path.
- Vehicle position: simulated GPS, not live bus telemetry.

The geocoder may take several minutes because it deliberately respects the public Nominatim request interval. Review `GET /api/catalog/pdf-routes/status` for route activation and unresolved-stop counts after it finishes.
