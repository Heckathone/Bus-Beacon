# Maptoolkit Integration Guide — Bus Beacon

## Overview

Maptoolkit (`https://www.maptoolkit.org/`, documentation at `https://docs.maptoolkit.org/`) is integrated as the primary dark cartographic base layer for Bus Beacon while keeping all route geometry, stop registries, simulated/live GPS telemetry, and dashboard UI inside Bus Beacon's existing Leaflet + React + FastAPI architecture.

## Modified & Added Files

- `package.json`: Added `maplibre-gl` and `@maplibre/maplibre-gl-leaflet` while preserving all existing dependencies.
- `.env.example`: Added `VITE_MAPTOOLKIT_API_KEY`, `VITE_MAPTOOLKIT_STYLE_URL`, and `VITE_MAPTOOLKIT_MODE`.
- `src/services/maptoolkitLayer.ts`: Pluggable Maptoolkit base-layer adapter supporting Maptoolkit dark vector styles (`@maplibre/maplibre-gl-leaflet`) and raster tile templates (`L.tileLayer`), explicit configuration/network failure callbacks, and clean listener disposal.
- `src/components/LiveMapSection.tsx`: Replaced CARTO raster tiles with Maptoolkit, added golden-yellow circular bus markers (`#f4c84a`), muted secondary routes + golden selected route, stop selection & search highlighting, user geolocation control, fit-route control, Maptoolkit loading/error banner with retry, and clickable Maptoolkit logo + OpenStreetMap attribution.
- `src/App.tsx`: Synchronized `matchedBuses`, `selectedBusId`, and `searchQuery` with `LiveMapSection`.
- `src/index.css`: Added styling for golden-yellow circular bus markers, stop pins, Maptoolkit error/loading states, and compliant attribution links.

## Environment Configuration

Copy `.env.example` to `.env` and populate your Maptoolkit credentials from `https://docs.maptoolkit.org/`:

```env
VITE_API_BASE_URL=http://127.0.0.1:8000
VITE_WS_BASE_URL=ws://127.0.0.1:8000
VITE_MAPTOOLKIT_API_KEY=your_maptoolkit_api_key
VITE_MAPTOOLKIT_STYLE_URL=your_official_maptoolkit_dark_style_url
VITE_MAPTOOLKIT_MODE=vector
```

## Failure Handling & Licensing

- No unofficial fallback map tiles are loaded if Maptoolkit credentials are missing or unreachable; instead, an explicit Maptoolkit status banner with a **Retry** button is displayed while keeping route overlays, markers, and the right-hand transit dashboard operational.
- Maptoolkit branding (`24x24` vector mark + link to `https://www.maptoolkit.org/`) and OpenStreetMap attribution (`https://www.openstreetmap.org/copyright`) remain visible at all times.
