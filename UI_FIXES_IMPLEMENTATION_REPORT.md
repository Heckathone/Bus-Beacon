# Bus Beacon — UI Fixes & Polish Report

## Implemented

- Reworked the journey route selector into a compact responsive row: route badge on the left, route name/direction in the middle, and a compact golden-yellow Track route action on the right.
- Corrected route/vehicle identity handling. Selecting a vehicle now resolves its owning journey route by matching the vehicle ID against `route.buses`; it no longer assigns a vehicle ID to `journeyRouteId`.
- Journey mode now scopes the visible bus list to the currently selected route. Selecting a route selects its first assigned vehicle when one exists; routes without an assigned vehicle can still display their journey segment.
- Added an account dropdown with display name, account username, role, outside-click dismissal, Escape dismissal, and a confirmed sign-out action.
- Sign-out reuses the existing `busbeacon_token` session storage contract, clears the current session token and passenger UI selection state, and returns to the existing AccessPortal login screen. It does not delete the account or user data.
- Rebuilt the notifications drawer in the existing light passenger-interface visual language, with individual read controls, mark-all-read, clear-all confirmation, responsive sizing, backdrop dismissal, and Escape dismissal.
- Persisted notification read/unread state in local storage, with a safe in-memory fallback when browser storage is unavailable.
- Clarified the simulated GPS notification copy so it does not imply verified WBTC live telemetry.

## Files changed

- `src/App.tsx`
- `src/components/NotificationPanel.tsx`
- `src/components/AccessPortal.tsx`
- `src/index.css`
- `UI_FIXES_IMPLEMENTATION_REPORT.md` (this report)

## Verification

- Backend tests: **30 passed** (`python -m pytest -q backend/tests`).
- Frontend TypeScript/TSX syntax transpilation: **25 source files parsed; 0 syntax errors**.
- Frontend production build: **not verified**. `npm ci --no-audit --no-fund` timed out; the supplied environment did not have the Vite and React type dependencies needed to run `tsc -b && vite build`.
- Browser interaction tests and screenshots: **not run**; no browser test harness was available in this environment.
- Original route data and backend files were not edited by this UI task.

## Notes

The passenger profile API currently returns username, role and display name, but does not return an email address. The profile dropdown therefore displays the account username instead of inventing an email address. Vehicle positions continue to be identified as simulated unless verified live telemetry is connected.
