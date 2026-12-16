# Bus Beacon — Requested UI and Fleet Database Changes

## Implemented

- Removed the floating white selected-bus notification card from the live map. Map markers, route drawing, location controls, basemap status and map interactions remain in place.
- Changed the Next Arrival slider endpoint labels to use the selected journey's pickup (`sourceStop`) and destination (`destinationStop`) station names. The middle bus marker and progress calculation remain unchanged.
- Simplified the driver portal to assigned bus/route identity and two journey controls: **Start Journey** and **End Journey**. Start is disabled while a journey is active; End is disabled unless a journey is active. Existing server-side trip state validation and audit logging are retained. Completed journeys allow a new journey to be started.
- Added a persistent `fleet_buses` SQLite table covering every bus in the route catalogue. Each bus receives a unique `BB-VEH-######` vehicle ID. IDs are retained across application restarts and catalogue refreshes.
- Exposed the complete bus inventory through the admin-only `/api/admin/buses` endpoint and displayed vehicle IDs for every registered bus in the admin fleet directory. Driver accounts remain separate and are not automatically created for every bus.
- Included a migration/seed pass during `init_auth_store()` so existing installations populate the fleet inventory without deleting users, driver assignments or trip history.

## Files changed

- `src/components/LiveMapSection.tsx`
- `src/App.tsx`
- `src/components/AccessPortal.tsx`
- `src/components/access-portal.css`
- `backend/auth_store.py`
- `backend/main.py`
- `backend/tests/test_auth_portals.py`
- `backend/bus_beacon_auth.sqlite3` (working-copy database populated with fleet IDs)

## Verification

- Backend tests: **34 passed** (`python -m pytest backend/tests backend/test_route_geometry.py -q`).
- Working-copy SQLite inventory: **110 buses**, **110 unique vehicle IDs**.
- Persistence test: vehicle IDs remain unchanged after repeated database initialization.
- Frontend production build: **not verified**. `npm ci` could not complete because package registry access timed out; `tsc -b` consequently reports missing `vite/client` and Node type definitions. No successful production build is claimed.
- Browser screenshot/manual UI interaction test: not performed in this environment.

The original source ZIP was not modified; this delivery is a separately extracted and repackaged working copy.
