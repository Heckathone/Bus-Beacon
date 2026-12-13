import type {
  BusStop, MatchedBus, WbtcCatalogResponse, PrivateCatalogResponse,
  StopReviewResponse, RouteStopSequencesResponse,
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

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000').replace(/\/$/, '');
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
      handlers.onError('WebSocket connection error — using fallback mode.');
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


async function fetchCatalogResource<T>(path: string): Promise<T> {
  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(`${API_BASE}${path}`, { signal: AbortSignal.timeout(10000) });
      if (!response.ok) {
        throw new Error(`Catalog request failed (${response.status})`);
      }
      return (await response.json()) as T;
    } catch (error) {
      lastError = error instanceof Error ? error : new Error('Catalog service unavailable');
      if (attempt === 0) {
        await new Promise((resolve) => window.setTimeout(resolve, 500));
      }
    }
  }
  throw lastError ?? new Error('Catalog service unavailable');
}

export const fetchWbtcCatalog = (): Promise<WbtcCatalogResponse> =>
  fetchCatalogResource<WbtcCatalogResponse>('/api/catalog/wbtc');

export const fetchPrivateCatalog = (): Promise<PrivateCatalogResponse> =>
  fetchCatalogResource<PrivateCatalogResponse>('/api/catalog/private');

export const fetchStopReviewQueue = (): Promise<StopReviewResponse> =>
  fetchCatalogResource<StopReviewResponse>('/api/catalog/stop-review');

export const fetchRouteStopSequences = (): Promise<RouteStopSequencesResponse> =>
  fetchCatalogResource<RouteStopSequencesResponse>('/api/catalog/route-stop-sequences');
