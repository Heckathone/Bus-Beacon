# Passenger panel cleanup and arrival sound

- Removed the passenger-side Service status / Simulated service data card.
- Removed the passenger-side Recent activity section and its Activity navigation shortcut.
- Added a compact sound toggle to the Next arrival card.
- When the existing single-fire destination-approaching alert is triggered, the app plays a short two-tone Web Audio chime if sound is enabled.
- Sound preference is stored in `localStorage` under `busbeacon_arrival_sound` (`on` / `off`).
- The notification banner and in-app notification remain available when sound is muted or unsupported.

Browser audio policies may suspend audio until the user explicitly enables it with the sound control. This is a local notification tone; it does not represent an official WBTC alert feed.

## Verification

- Backend test suite: 32 passed.
- Frontend production build: not verified. `npm ci --no-audit --no-fund` exceeded the available execution time, so TypeScript/Vite build could not be run.
- Static checks confirmed both requested sections and the Activity navigation shortcut are removed, and the arrival sound toggle, persisted preference, and alert-triggered tone are present.
