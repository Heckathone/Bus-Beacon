# Admin Fleet Command Map

The administrator portal now includes a Fleet Command Map.

## Features
- Admin-authenticated fleet-position endpoint: `GET /api/admin/fleet/positions`.
- Maptoolkit vector basemap with Leaflet overlays.
- Bus markers for every vehicle whose route has a successfully loaded road geometry.
- Background route-geometry warm-up so the initial admin request is not blocked while the full route network loads.
- Fleet position refresh every 3 seconds.
- Route filter, bus search, selected-bus details, selected road-route highlighting, and fit-fleet control.
- Clear simulated-GPS labeling; this is not verified WBTC live GPS telemetry.
- Failed road-geometry requests do not create fake bus positions and are throttled for five minutes before retry.

## Validation
- Backend Python compilation: passed.
- Backend test suite: 30 passed.
- Frontend production build: not verified in this environment because npm dependencies could not be fully installed (registry access timed out; offline cache was missing `zustand`). Run `npm ci` and `npm run build` locally.
