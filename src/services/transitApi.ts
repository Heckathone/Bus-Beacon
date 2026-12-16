import type {
  BusStop,
  MatchedBus,
  PrivateCatalogResponse,
  RouteStopSequencesResponse,
  StopReviewResponse,
  WbtcCatalogResponse,
  JourneyOptionsResponse,
  JourneySegmentResponse,
} from '../types/transit';

export type BackendConnectionStatus =
  | 'connected'
  | 'connecting'
  | 'reconnecting'
  | 'offline';

export interface GpsFramePayload {
  type: 'gps_update';
  gpsMode: string;
  paused: boolean;
  tick: number;
  sourceId: string;
  destinationId: string;
  buses: MatchedBus[];
}

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000';
const WS_BASE =
  import.meta.env.VITE_WS_BASE_URL ??
  API_BASE.replace(/^http/, 'ws');

export async function fetchStops(): Promise<BusStop[]> {
  const res = await fetch(`${API_BASE}/api/stops`);
  if (!res.ok) {
    throw new Error(`Failed to load stops (${res.status})`);
  }
  const data = (await res.json()) as { stops: BusStop[] };
  return data.stops;
}

export async function fetchBusesForJourney(
  sourceId: string,
  destinationId: string
): Promise<{ buses: MatchedBus[]; paused: boolean; tick: number; gpsMode: string }> {
  const params = new URLSearchParams({
    source: sourceId,
    destination: destinationId,
  });
  const res = await fetch(`${API_BASE}/api/buses?${params.toString()}`);
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(
      (errBody as { detail?: string }).detail ?? `Failed to fetch buses (${res.status})`
    );
  }
  return (await res.json()) as {
    buses: MatchedBus[];
    paused: boolean;
    tick: number;
    gpsMode: string;
  };
}

export async function controlSimulation(
  action: 'pause' | 'resume' | 'reset'
): Promise<{ paused: boolean; tick: number; gpsMode: string }> {
  const res = await fetch(`${API_BASE}/api/simulation/${action}`, {
    method: 'POST',
  });
  if (!res.ok) {
    throw new Error(`Simulation ${action} failed (${res.status})`);
  }
  return (await res.json()) as {
    paused: boolean;
    tick: number;
    gpsMode: string;
  };
}

export function createTrackingSocket(
  sourceId: string,
  destinationId: string,
  handlers: {
    onFrame: (frame: GpsFramePayload) => void;
    onStatusChange: (status: BackendConnectionStatus) => void;
    onError: (msg: string) => void;
  }
): {
  updateSubscription: (src: string, dst: string) => void;
  close: () => void;
} {
  let ws: WebSocket | null = null;
  let closedManually = false;
  let reconnectTimer: number | null = null;
  let currentSrc = sourceId;
  let currentDst = destinationId;

  const connect = (isReconnect: boolean) => {
    if (closedManually) return;
    handlers.onStatusChange(isReconnect ? 'reconnecting' : 'connecting');

    const params = new URLSearchParams({
      source: currentSrc,
      destination: currentDst,
    });
    ws = new WebSocket(`${WS_BASE}/ws/tracking?${params.toString()}`);

    ws.onopen = () => {
      handlers.onStatusChange('connected');
    };

    ws.onmessage = (event) => {
      try {
        const parsed = JSON.parse(String(event.data)) as GpsFramePayload;
        if (parsed.type === 'gps_update') {
          handlers.onFrame(parsed);
        }
      } catch {
        handlers.onError('Received malformed GPS frame from server.');
      }
    };

    ws.onerror = () => {
      handlers.onError('WebSocket connection error — waiting for the GPS feed to reconnect.');
    };

    ws.onclose = () => {
      if (closedManually) {
        handlers.onStatusChange('offline');
        return;
      }
      handlers.onStatusChange('reconnecting');
      reconnectTimer = window.setTimeout(() => connect(true), 2500);
    };
  };

  connect(false);

  return {
    updateSubscription: (src: string, dst: string) => {
      currentSrc = src;
      currentDst = dst;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'subscribe',
            source: src,
            destination: dst,
          })
        );
      }
    },
    close: () => {
      closedManually = true;
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
      if (ws) {
        ws.close();
      }
    },
  };
}

export async function fetchRoutesForStation(stationId: string): Promise<import('../types/transit').BusRoute[]> {
  const res = await fetch(`${API_BASE}/api/stations/${encodeURIComponent(stationId)}/routes`);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as { detail?: string }).detail ?? `Failed to load station routes (${res.status})`);
  }
  const data = (await res.json()) as { routes: import('../types/transit').BusRoute[] };
  return data.routes;
}

export async function fetchBusesForStation(stationId: string): Promise<MatchedBus[]> {
  const res = await fetch(`${API_BASE}/api/stations/${encodeURIComponent(stationId)}/buses`);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as { detail?: string }).detail ?? `Failed to load station buses (${res.status})`);
  }
  const data = (await res.json()) as { buses: MatchedBus[] };
  return data.buses;
}

export async function fetchJourneyOptions(pickupId: string, destinationId: string, signal?: AbortSignal): Promise<JourneyOptionsResponse> {
  const params = new URLSearchParams({ pickup_id: pickupId, destination_id: destinationId });
  const res = await fetch(`${API_BASE}/api/journey/options?${params}`, { signal });
  if (!res.ok) { const body = await res.json().catch(() => ({})); throw new Error((body as { detail?: string }).detail ?? `Journey search failed (${res.status})`); }
  return await res.json() as JourneyOptionsResponse;
}

export async function fetchJourneySegment(routeId: string, pickupId: string, destinationId: string, signal?: AbortSignal): Promise<JourneySegmentResponse> {
  const params = new URLSearchParams({ route_id: routeId, pickup_id: pickupId, destination_id: destinationId });
  const res = await fetch(`${API_BASE}/api/journey/segment?${params}`, { signal });
  if (!res.ok) { const body = await res.json().catch(() => ({})); throw new Error((body as { detail?: string }).detail ?? `Route segment failed (${res.status})`); }
  return await res.json() as JourneySegmentResponse;
}

async function fetchCatalog<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`);
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error((body as { detail?: string }).detail ?? `Catalog request failed (${response.status})`);
  }
  return (await response.json()) as T;
}

export const fetchWbtcCatalog = () => fetchCatalog<WbtcCatalogResponse>('/api/catalog/wbtc');
export const fetchPrivateCatalog = () => fetchCatalog<PrivateCatalogResponse>('/api/catalog/private');
export const fetchStopReviewQueue = () => fetchCatalog<StopReviewResponse>('/api/catalog/stop-review');
export const fetchRouteStopSequences = () => fetchCatalog<RouteStopSequencesResponse>('/api/catalog/route-stop-sequences');
