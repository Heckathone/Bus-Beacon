export interface LatLngPoint {
  lat: number;
  lng: number;
}

interface OsrmRouteResponse {
  code: string;
  routes?: Array<{
    geometry?: {
      coordinates: [number, number][]; // GeoJSON order: [lng, lat]
    };
  }>;
}

const routeGeometryCache = new Map<string, [number, number][]>();

function buildCacheKey(stops: LatLngPoint[]): string {
  return stops.map((s) => `${s.lat.toFixed(5)},${s.lng.toFixed(5)}`).join(';');
}

/**
 * Fetches road-following [lat, lng] coordinates connecting ordered bus stops via OSRM.
 * Caches results in memory and falls back to straight segments if offline.
 */
export async function fetchRoadRouteLatLngs(
  stops: LatLngPoint[],
  signal?: AbortSignal
): Promise<[number, number][]> {
  const fallback: [number, number][] = stops.map((s) => [s.lat, s.lng]);
  if (stops.length < 2) return fallback;

  const cacheKey = buildCacheKey(stops);
  const cached = routeGeometryCache.get(cacheKey);
  if (cached) return cached;

  const MAX_WAYPOINTS = 25;
  const fullPath: [number, number][] = [];

  try {
    for (let i = 0; i < stops.length - 1; i += MAX_WAYPOINTS - 1) {
      const chunk = stops.slice(i, i + MAX_WAYPOINTS);
      const coordString = chunk.map((s) => `${s.lng},${s.lat}`).join(';');
      const url = `https://router.project-osrm.org/route/v1/driving/${coordString}?overview=full&geometries=geojson`;

      const response = await fetch(url, { signal });
      if (!response.ok) throw new Error(`OSRM HTTP ${response.status}`);

      const data = (await response.json()) as OsrmRouteResponse;
      const coords = data.routes?.[0]?.geometry?.coordinates;
      if (data.code !== 'Ok' || !coords || coords.length === 0) {
        throw new Error(`OSRM routing failed: ${data.code}`);
      }

      // Flip GeoJSON [lng, lat] to Leaflet [lat, lng]
      const segment: [number, number][] = coords.map(([lng, lat]) => [lat, lng]);
      if (fullPath.length > 0) {
        fullPath.push(...segment.slice(1));
      } else {
        fullPath.push(...segment);
      }
    }

    routeGeometryCache.set(cacheKey, fullPath);
    return fullPath;
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    return fallback;
  }
}
