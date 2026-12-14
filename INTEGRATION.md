# Bus-Beacon Patch Instructions

1. Extract this zip directly into `D:/Bus-Beacon-main/` (overwrite `src/services/maptoolkitLayer.ts` when prompted).
2. Ensure `maplibre-gl` is installed:
   ```bash
   npm install maplibre-gl
   ```
3. In your map/polyline component where `L.polyline(...)` draws the route from `stops`, call `fetchRoadRouteLatLngs(stops)`:
   ```ts
   import { fetchRoadRouteLatLngs } from '../services/roadRouting';

   const roadCoordinates = await fetchRoadRouteLatLngs(stops, controller.signal);
   L.polyline(roadCoordinates, {
     color: '#eab308',
     weight: 5,
     opacity: 0.9,
     lineJoin: 'round',
   }).addTo(map);
   ```
