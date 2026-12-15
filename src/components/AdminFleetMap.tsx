import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { BusFront, Layers3, LocateFixed, RefreshCw, Route as RouteIcon } from 'lucide-react';
import { MaptoolkitLogoControl } from '@maptoolkit/leaflet-logo';
import { attachMaptoolkitBasemap, type BasemapController, type BasemapStatus } from './map/maptoolkitBasemap';
import type { BusRoute, BusStop } from '../types/transit';

type FleetPosition = BusRoute & {
  currentCoords: [number, number];
  currentStop?: BusStop;
  nextStop?: BusStop;
  currentSpeedKph?: number;
  movementState?: string;
  directionOfTravel?: string;
  gpsMode?: string;
  lastGpsUpdate?: string;
};
type FleetPayload = { gpsMode: string; paused: boolean; tick: number; buses: FleetPosition[]; routes: BusRoute[]; stops: BusStop[]; count: number; catalogueRouteCount: number; preparing?: boolean };

const API = (import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000').replace(/\/$/, '');
const DEFAULT_CENTER: [number, number] = [22.555, 88.38];

export function AdminFleetMap({ token }: { token: string }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const basemapRef = useRef<BasemapController | null>(null);
  const busLayerRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const [payload, setPayload] = useState<FleetPayload | null>(null);
  const [selectedRouteId, setSelectedRouteId] = useState('');
  const [selectedBusId, setSelectedBusId] = useState('');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [basemapStatus, setBasemapStatus] = useState<BasemapStatus>({ state: 'loading' });
  const [showRoutes, setShowRoutes] = useState(true);

  const refresh = useCallback(async (quiet = false) => {
    if (!quiet) setRefreshing(true);
    try {
      const response = await fetch(`${API}/api/admin/fleet/positions`, { headers: { Authorization: `Bearer ${token}` } });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.detail ?? `Fleet request failed (${response.status})`);
      setPayload(data as FleetPayload);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load fleet positions.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(true), 3000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const map = L.map(container, { center: DEFAULT_CENTER, zoom: 11, minZoom: 8, maxZoom: 18, zoomControl: false });
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    routeLayerRef.current = L.layerGroup().addTo(map);
    busLayerRef.current = L.layerGroup().addTo(map);
    new MaptoolkitLogoControl().addTo(map);
    basemapRef.current = attachMaptoolkitBasemap(map, setBasemapStatus);
    mapRef.current = map;
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container);
    return () => {
      observer.disconnect();
      basemapRef.current?.destroy();
      map.remove();
      mapRef.current = null;
      busLayerRef.current = null;
      routeLayerRef.current = null;
    };
  }, []);

  const selectedRoute = useMemo(() => payload?.routes.find((route) => route.id === selectedRouteId) ?? null, [payload, selectedRouteId]);
  const selectedBus = useMemo(() => payload?.buses.find((bus) => bus.id === selectedBusId) ?? null, [payload, selectedBusId]);
  const visibleBuses = useMemo(() => (payload?.buses ?? []).filter((bus) => {
    const matchesRoute = !selectedRouteId || bus.id === selectedRouteId;
    const haystack = `${bus.busNumber} ${bus.name} ${bus.currentStop?.name ?? ''} ${bus.nextStop?.name ?? ''}`.toLowerCase();
    return matchesRoute && haystack.includes(query.toLowerCase());
  }), [payload, query, selectedRouteId]);

  useEffect(() => {
    const layer = busLayerRef.current;
    if (!layer || !payload) return;
    layer.clearLayers();
    payload.buses.forEach((bus) => {
      const [lat, lng] = bus.currentCoords;
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      const isSelected = bus.id === selectedBusId;
      const isVisible = visibleBuses.some((item) => item.id === bus.id);
      const marker = L.marker([lat, lng], {
        icon: L.divIcon({
          className: 'admin-bus-marker-wrap',
          html: `<span class="admin-bus-marker ${isSelected ? 'selected' : ''} ${isVisible ? '' : 'filtered'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4.5A2.5 2.5 0 0 1 7.5 2h9A2.5 2.5 0 0 1 19 4.5V17a2 2 0 0 1-2 2h-1v2h-2v-2h-4v2H8v-2H7a2 2 0 0 1-2-2V4.5ZM7 5v7h10V5H7Zm1 10a1.25 1.25 0 1 0 0 2.5A1.25 1.25 0 0 0 8 15Zm8 0a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5Z"/></svg></span>`,
          iconSize: [34, 34], iconAnchor: [17, 17],
        }),
        opacity: isVisible ? 1 : 0.18,
        zIndexOffset: isSelected ? 1000 : 100,
      });
      marker.bindTooltip(`${bus.busNumber} · ${bus.currentStop?.shortName ?? bus.name}`, { direction: 'top', offset: [0, -14] });
      marker.on('click', () => setSelectedBusId(bus.id));
      marker.addTo(layer);
    });
  }, [payload, selectedBusId, visibleBuses]);

  useEffect(() => {
    const layer = routeLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    if (!showRoutes || !selectedRoute) return;
    let cancelled = false;
    void fetch(`${API}/api/routes/${encodeURIComponent(selectedRoute.id)}/geometry`)
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.detail ?? 'Route geometry unavailable');
        return data as { coordinates?: [number, number][] };
      })
      .then((data) => {
        if (cancelled || !data.coordinates?.length) return;
        const line = L.polyline(data.coordinates, { color: '#e9c85e', weight: 5, opacity: 0.92, lineCap: 'round', lineJoin: 'round' }).addTo(layer);
        mapRef.current?.fitBounds(line.getBounds(), { padding: [48, 48], maxZoom: 14 });
      })
      .catch((e: unknown) => { if (!cancelled) setError(e instanceof Error ? `${selectedRoute.busNumber}: ${e.message}` : 'Could not load selected route geometry.'); });
    return () => { cancelled = true; };
  }, [selectedRoute, showRoutes]);

  const focusFleet = () => {
    const points = (payload?.buses ?? []).map((bus) => bus.currentCoords).filter((point) => Number.isFinite(point[0]) && Number.isFinite(point[1]));
    if (points.length) mapRef.current?.fitBounds(L.latLngBounds(points), { padding: [35, 35], maxZoom: 13 });
    else mapRef.current?.setView(DEFAULT_CENTER, 11);
  };

  return <section className="portal-card admin-fleet-card">
    <div className="portal-card-heading"><div><span className="portal-eyebrow">FLEET COMMAND MAP</span><h2>All buses & route network</h2><p className="portal-muted">Map positions refresh every 3 seconds. Simulated GPS is not official live WBTC telemetry.</p></div><span className={`admin-map-status ${payload?.gpsMode === 'simulated' ? 'simulated' : ''}`}><i/>{payload?.gpsMode === 'simulated' ? `Simulated${payload.preparing ? ' · loading routes' : ''}` : payload?.gpsMode ?? 'Connecting'}</span></div>
    <div className="admin-map-toolbar">
      <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter buses by number or stop…" aria-label="Filter fleet buses" />
      <select value={selectedRouteId} onChange={(event) => { setSelectedRouteId(event.target.value); setSelectedBusId(''); }} aria-label="Filter by route"><option value="">All routes</option>{(payload?.routes ?? []).map((route) => <option key={route.id} value={route.id}>{route.busNumber} · {route.name}</option>)}</select>
      <button type="button" className={showRoutes ? 'active' : ''} onClick={() => setShowRoutes((value) => !value)}><Layers3 size={15}/>{showRoutes ? 'Hide route' : 'Show route'}</button>
      <button type="button" onClick={focusFleet}><LocateFixed size={15}/>Fit fleet</button>
      <button type="button" onClick={() => void refresh()} disabled={refreshing}><RefreshCw size={15} className={refreshing ? 'spin' : ''}/>Refresh</button>
    </div>
    <div className="admin-map-layout">
      <div className="admin-map-canvas-wrap"><div ref={containerRef} className="admin-map-canvas"/><div className="admin-map-legend"><span><i className="bus-dot"/> Bus position</span><span><i className="route-line"/> Selected road route</span></div>{basemapStatus.state === 'error' && <div className="admin-map-note">Maptoolkit basemap unavailable. Fleet markers and route overlays may still appear on the map canvas.</div>}</div>
      <aside className="admin-map-sidebar"><div className="admin-map-sidebar-head"><div><small>NETWORK FLEET</small><strong>{payload?.buses.length ?? 0} / {payload?.catalogueRouteCount ?? 0}</strong></div><span>{payload?.paused ? 'GPS paused' : 'Updating'}</span></div>
        <div className="admin-bus-list">{visibleBuses.map((bus) => <button type="button" key={bus.id} className={`admin-bus-row ${selectedBusId === bus.id ? 'active' : ''}`} onClick={() => { setSelectedBusId(bus.id); if (selectedRouteId !== bus.id) setSelectedRouteId(bus.id); }}><span className="admin-bus-avatar"><BusFront size={17}/></span><span className="admin-bus-row-copy"><b>{bus.busNumber}</b><small>{bus.currentStop?.shortName ?? 'Position available'} → {bus.nextStop?.shortName ?? '—'}</small></span><span className="admin-bus-speed">{bus.currentSpeedKph ?? 0}<small>km/h</small></span></button>)}{!loading && visibleBuses.length === 0 && <p className="admin-map-empty">No buses match this filter. Routes without road geometry are not assigned a fabricated position.</p>}</div>
        {selectedBus && <div className="admin-bus-detail"><small>SELECTED VEHICLE</small><strong>{selectedBus.busNumber} · {selectedBus.name}</strong><span>{selectedBus.directionOfTravel ?? 'Direction unavailable'}</span><span>Current stop: {selectedBus.currentStop?.name ?? 'Unknown'}</span><span>Next stop: {selectedBus.nextStop?.name ?? 'Unknown'}</span><span>Movement: {selectedBus.movementState ?? 'Unknown'}</span><span>GPS: {selectedBus.gpsMode ?? 'Simulated'}</span></div>}
      </aside>
    </div>
    {loading && <p className="portal-muted">Preparing the complete route network in the background. Bus markers will appear as each road geometry becomes available…</p>}
    {error && <p className="portal-error">{error}</p>}
    <p className="portal-muted admin-map-footnote"><RouteIcon size={13}/> {payload?.count ?? 0} buses currently have a validated road geometry and simulated position. {payload ? `${payload.catalogueRouteCount - payload.count} catalogue routes are not currently positionable.` : ''}</p>
  </section>;
}
