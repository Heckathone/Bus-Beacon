interface RouteGeometryResponse {
  coordinates: [number, number][]; // Leaflet order: [latitude, longitude]
}

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000';
const routeGeometryCache = new Map<string, [number, number][]>();

/** Fetch the backend's cached geometry so the display and GPS simulation use the same road path. */
export async function fetchRoadRouteLatLngs(
  routeId: string,
  signal?: AbortSignal
): Promise<[number, number][]> {
  if (!routeId) throw new Error('A route ID is required to load road geometry.');
  const cached = routeGeometryCache.get(routeId);
  if (cached) return cached;

  const response = await fetch(`${API_BASE}/api/routes/${encodeURIComponent(routeId)}/geometry`, { signal });
  if (!response.ok) throw new Error(`Road geometry request failed (${response.status}).`);
  const data = (await response.json()) as RouteGeometryResponse;
  if (!Array.isArray(data.coordinates) || data.coordinates.length < 2) {
    throw new Error('Routing service returned incomplete route geometry.');
  }
  const coordinates = data.coordinates.map(([lat, lng]) => [lat, lng] as [number, number]);
  routeGeometryCache.set(routeId, coordinates);
  return coordinates;
}
