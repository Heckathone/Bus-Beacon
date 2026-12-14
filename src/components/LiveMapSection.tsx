import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'maplibre-gl/dist/maplibre-gl.css';
import { MaptoolkitLogoControl } from '@maptoolkit/leaflet-logo';
import { Crosshair, LocateFixed } from 'lucide-react';
import { STOP_BY_ID } from '../data/kolkataTransit';
import type { BusStop, MatchedBus } from '../types/transit';
import {
  attachMaptoolkitBasemap,
  type BasemapController,
  type BasemapStatus,
} from './map/maptoolkitBasemap';
import { busMatchesQuery, stopMatchesQuery } from '../utils/busSearch';
import {
  applyHeading,
  busIcon,
  busPopupHtml,
  escapeHtml,
  headingFor,
  stopIcon,
  stopPopupHtml,
  type StopRole,
} from './map/mapMarkers';
import { MapStatusOverlay } from './map/MapStatusOverlay';
import './map/map.css';

interface LiveMapSectionProps {
  selectedBus: MatchedBus | null;
  sourceStop: BusStop;
  destinationStop: BusStop;
  /** All buses to show on the map. Falls back to just the selected bus. */
  buses?: MatchedBus[];
  /** Called when the user picks a bus by clicking its marker or route line. */
  onSelectBus?: (busId: string) => void;
  /** Current search text: non-matching buses dim, matching stops get a ring. */
  searchQuery?: string;
  /** Stop highlighted on the map (and shown in the right panel). */
  selectedStopId?: string | null;
  /** Called when a stop is picked on the map, or its popup is closed (null). */
  onSelectStop?: (stopId: string | null) => void;
}

const DEFAULT_CENTER: [number, number] = [22.555, 88.38];
const DEFAULT_ZOOM = 12;
const GOLD = '#f4c84a';
const MUTED_ROUTE = '#8b9498';

const PANE_MUTED_ROUTES = 'bb-routes-muted';
const PANE_SELECTED_ROUTE = 'bb-route-selected';

interface BusMarkerEntry {
  marker: L.Marker;
  selected: boolean;
  bus: MatchedBus;
}

interface StopMarkerEntry {
  marker: L.Marker;
  role: StopRole;
  stop: BusStop;
  selected: boolean;
}

function routeCoords(stopIds: string[]): [number, number][] {
  return stopIds
    .map((id) => STOP_BY_ID[id]?.coords)
    .filter(Boolean) as [number, number][];
}

export const LiveMapSection: React.FC<LiveMapSectionProps> = ({
  selectedBus,
  sourceStop,
  destinationStop,
  buses,
  onSelectBus,
  searchQuery = '',
  selectedStopId = null,
  onSelectStop,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const basemapRef = useRef<BasemapController | null>(null);
  const selectedRouteGroupRef = useRef<L.LayerGroup | null>(null);
  const mutedRoutesGroupRef = useRef<L.LayerGroup | null>(null);
  const busGroupRef = useRef<L.LayerGroup | null>(null);
  const userGroupRef = useRef<L.LayerGroup | null>(null);

  const busMarkersRef = useRef<Map<string, BusMarkerEntry>>(new Map());
  const stopMarkersRef = useRef<Map<string, StopMarkerEntry>>(new Map());
  const redrawingRef = useRef(false);
  const lastFitKeyRef = useRef<string>('');
  const locationTimerRef = useRef<number | null>(null);

  const [basemapStatus, setBasemapStatus] = useState<BasemapStatus>({
    state: 'loading',
  });
  const [locating, setLocating] = useState(false);
  const [popupOpen, setPopupOpen] = useState(false);
  const [locationMessage, setLocationMessage] = useState<string | null>(null);

  const busList = useMemo<MatchedBus[]>(
    () => buses ?? (selectedBus ? [selectedBus] : []),
    [buses, selectedBus]
  );
  const selectedBusId = selectedBus?.id ?? null;

  // Latest props for effects/handlers that should not re-run on every WebSocket frame.
  const latestRef = useRef({
    selectedBus,
    sourceStop,
    destinationStop,
    busList,
    onSelectBus,
    searchQuery,
    selectedStopId,
    onSelectStop,
  });
  useEffect(() => {
    latestRef.current = {
      selectedBus,
      sourceStop,
      destinationStop,
      busList,
      onSelectBus,
      searchQuery,
      selectedStopId,
      onSelectStop,
    };
  });

  // Keys that change only when geometry actually changes (not on every position tick).
  const selectedRouteKey = selectedBus
    ? `${selectedBus.id}|${selectedBus.stopIds.join(',')}`
    : 'none';
  const journeyKey = `${sourceStop.id}:${sourceStop.coords.join(',')}|${destinationStop.id}:${destinationStop.coords.join(',')}`;
  const mutedRoutesKey = busList
    .filter((b) => b.id !== selectedBusId)
    .map((b) => `${b.id}|${b.stopIds.join(',')}|${busMatchesQuery(b, searchQuery) ? 1 : 0}`)
    .join(';');

  const showLocationMessage = useCallback((message: string) => {
    setLocationMessage(message);
    if (locationTimerRef.current !== null) window.clearTimeout(locationTimerRef.current);
    locationTimerRef.current = window.setTimeout(() => setLocationMessage(null), 5000);
  }, []);

  // ── Create the Leaflet map once; attach the Maptoolkit basemap ────────────
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container) return;

    const map = L.map(container, {
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      minZoom: 8,
      maxZoom: 18,
      zoomControl: false,
      zoomAnimation: true,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    map.createPane(PANE_MUTED_ROUTES).style.zIndex = '410';
    map.createPane(PANE_SELECTED_ROUTE).style.zIndex = '420';

    mutedRoutesGroupRef.current = L.layerGroup().addTo(map);
    selectedRouteGroupRef.current = L.layerGroup().addTo(map);
    userGroupRef.current = L.layerGroup().addTo(map);
    busGroupRef.current = L.layerGroup().addTo(map);

    // Required Maptoolkit logo (24px high, links to maptoolkit.org).
    const logo = new MaptoolkitLogoControl().addTo(map);
    basemapRef.current = attachMaptoolkitBasemap(map, setBasemapStatus);

    // Keep the basemap and overlays aligned when the pane resizes (layout changes, mobile rotation).
    let resizeFrame = 0;
    const resizeObserver = new ResizeObserver(() => {
      cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(() => map.invalidateSize({ animate: false }));
    });
    resizeObserver.observe(container);

    map.on('locationfound', (event: L.LocationEvent) => {
      const group = userGroupRef.current;
      if (!group) return;
      group.clearLayers();
      L.circle(event.latlng, {
        radius: event.accuracy,
        color: '#6ab7ff',
        weight: 1,
        opacity: 0.6,
        fillColor: '#6ab7ff',
        fillOpacity: 0.12,
        interactive: false,
      }).addTo(group);
      L.circleMarker(event.latlng, {
        radius: 7,
        color: '#ffffff',
        weight: 2,
        fillColor: '#3b9cff',
        fillOpacity: 1,
      })
        .bindTooltip('You are here', { direction: 'top', offset: [0, -8] })
        .addTo(group);
      map.setView(event.latlng, Math.max(map.getZoom(), 15), { animate: true });
      setLocating(false);
    });
    // The floating bus card would cover a popup's title, so it steps aside while one is open.
    map.on('popupopen', () => setPopupOpen(true));
    map.on('popupclose', () => setPopupOpen(false));
    map.on('locationerror', (event: L.ErrorEvent) => {
      setLocating(false);
      showLocationMessage(
        event.code === 1
          ? 'Location permission was denied. Allow it in your browser to see where you are.'
          : "Couldn't determine your location. Try again outdoors or check your device settings."
      );
    });

    mapRef.current = map;
    const busMarkers = busMarkersRef.current;
    const stopMarkers = stopMarkersRef.current;

    return () => {
      cancelAnimationFrame(resizeFrame);
      resizeObserver.disconnect();
      if (locationTimerRef.current !== null) window.clearTimeout(locationTimerRef.current);
      map.stopLocate();
      basemapRef.current?.destroy();
      basemapRef.current = null;
      logo.remove();
      map.remove();
      mapRef.current = null;
      selectedRouteGroupRef.current = null;
      mutedRoutesGroupRef.current = null;
      busGroupRef.current = null;
      userGroupRef.current = null;
      busMarkers.clear();
      stopMarkers.clear();
      lastFitKeyRef.current = '';
    };
  }, [showLocationMessage]);

  // ── Stop state: selected stop, search matches, popup ─────────────────────
  const syncStopSelection = useCallback(() => {
    const { selectedStopId: activeId, searchQuery: query } = latestRef.current;
    stopMarkersRef.current.forEach((entry, stopId) => {
      const isSelected = stopId === activeId;
      if (entry.selected !== isSelected) {
        entry.selected = isSelected;
        entry.marker.setIcon(stopIcon(entry.role, isSelected));
      }
      // Classes are re-applied after setIcon, which replaces the marker element.
      entry.marker
        .getElement()
        ?.classList.toggle('is-match', stopMatchesQuery(entry.stop, query));

      if (isSelected && !entry.marker.isPopupOpen()) entry.marker.openPopup();
      if (!isSelected && entry.marker.isPopupOpen()) entry.marker.closePopup();
    });
  }, []);

  const syncBusDimming = useCallback(() => {
    const { searchQuery: query, selectedBus: current } = latestRef.current;
    busMarkersRef.current.forEach((entry) => {
      const dim = entry.bus.id !== current?.id && !busMatchesQuery(entry.bus, query);
      entry.marker.getElement()?.classList.toggle('is-dimmed', dim);
    });
  }, []);

  // ── Selected route, its stops, and journey endpoints ──────────────────────
  useEffect(() => {
    const map = mapRef.current;
    const group = selectedRouteGroupRef.current;
    if (!map || !group) return;
    const { selectedBus: bus, sourceStop: src, destinationStop: dst } = latestRef.current;

    // Removing markers closes their popups; that must not clear the user's stop selection.
    redrawingRef.current = true;
    group.clearLayers();
    redrawingRef.current = false;
    stopMarkersRef.current.clear();

    const addStopMarker = (stop: BusStop, role: StopRole) => {
      const marker = L.marker(stop.coords, {
        icon: stopIcon(role, false),
        pane: 'markerPane',
        title: stop.name,
        alt: `${stop.name}, ${role === 'corridor' ? 'bus stop' : role}`,
        zIndexOffset: role === 'corridor' ? 0 : 200,
      }).bindPopup(stopPopupHtml(stop, role), {
        className: 'bb-popup',
        closeButton: false,
      });

      if (role !== 'corridor') {
        marker.bindTooltip(
          `${role === 'source' ? 'Start' : 'Destination'} · ${escapeHtml(stop.shortName)}`,
          { permanent: true, direction: 'top', offset: [0, -10], className: 'bb-stop-label', interactive: false }
        );
      }

      marker.on('click', () => latestRef.current.onSelectStop?.(stop.id));
      marker.on('popupclose', () => {
        if (redrawingRef.current) return;
        if (latestRef.current.selectedStopId === stop.id) latestRef.current.onSelectStop?.(null);
      });

      marker.addTo(group);
      stopMarkersRef.current.set(stop.id, { marker, role, stop, selected: false });
    };

    let bounds: L.LatLngBounds;

    if (!bus) {
      addStopMarker(src, 'source');
      addStopMarker(dst, 'destination');
      bounds = L.latLngBounds([src.coords, dst.coords]).pad(0.35);
    } else {
      const coords = routeCoords(bus.stopIds);

      // Soft glow under the main line keeps the route readable on dark roads without being heavy.
      L.polyline(coords, {
        pane: PANE_SELECTED_ROUTE,
        color: GOLD,
        weight: 8,
        opacity: 0.16,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
      }).addTo(group);
      const line = L.polyline(coords, {
        pane: PANE_SELECTED_ROUTE,
        color: GOLD,
        weight: 3.5,
        opacity: 0.95,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
      }).addTo(group);

      bus.stopIds.forEach((stopId) => {
        const stop = STOP_BY_ID[stopId];
        if (!stop) return;
        const role: StopRole =
          stop.id === src.id ? 'source' : stop.id === dst.id ? 'destination' : 'corridor';
        addStopMarker(stop, role);
      });
      bounds = line.getBounds().pad(0.2);
    }

    // Only re-fit when the route or journey actually changed, never on position updates.
    const fitKey = `${selectedRouteKey}#${journeyKey}`;
    if (lastFitKeyRef.current !== fitKey) {
      lastFitKeyRef.current = fitKey;
      map.fitBounds(bounds, { animate: true });
    }
    syncStopSelection();
  }, [selectedRouteKey, journeyKey, syncStopSelection]);

  // Selection from outside the map (search, right panel) or a search-text change.
  useEffect(() => {
    syncStopSelection();
  }, [selectedStopId, searchQuery, syncStopSelection]);

  // ── Other buses' routes: muted, clickable to select ───────────────────────
  useEffect(() => {
    const group = mutedRoutesGroupRef.current;
    if (!group) return;
    group.clearLayers();

    const { busList: list, selectedBus: current } = latestRef.current;
    list.forEach((bus) => {
      if (bus.id === current?.id) return;
      const coords = routeCoords(bus.stopIds);
      if (coords.length < 2) return;

      const matches = busMatchesQuery(bus, latestRef.current.searchQuery);
      L.polyline(coords, {
        pane: PANE_MUTED_ROUTES,
        color: MUTED_ROUTE,
        weight: 2,
        opacity: matches ? 0.5 : 0.15,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
      }).addTo(group);

      // Wide transparent line = comfortable click/tap target for route selection.
      L.polyline(coords, {
        pane: PANE_MUTED_ROUTES,
        color: MUTED_ROUTE,
        weight: 16,
        opacity: 0.01,
        interactive: true,
        bubblingMouseEvents: false,
      })
        .bindTooltip(`${escapeHtml(bus.busNumber)} · ${escapeHtml(bus.name)}`, {
          sticky: true,
          className: 'bb-stop-label',
        })
        .on('click', () => latestRef.current.onSelectBus?.(bus.id))
        .addTo(group);
    });
  }, [mutedRoutesKey, selectedBusId]);

  // ── Bus markers: update in place on every tick, never rebuild ─────────────
  useEffect(() => {
    const group = busGroupRef.current;
    const markers = busMarkersRef.current;
    if (!group) return;

    const seen = new Set<string>();
    busList.forEach((bus) => {
      seen.add(bus.id);
      const isSelected = bus.id === selectedBusId;
      const entry = markers.get(bus.id);

      if (!entry) {
        const marker = L.marker(bus.currentCoords, {
          icon: busIcon(bus, isSelected),
          zIndexOffset: isSelected ? 1000 : 400,
          title: `Bus ${bus.busNumber}`,
          alt: `Bus ${bus.busNumber}`,
          riseOnHover: true,
        })
          .bindPopup(busPopupHtml(bus), { className: 'bb-popup' })
          .on('click', () => latestRef.current.onSelectBus?.(bus.id))
          .addTo(group);
        markers.set(bus.id, { marker, selected: isSelected, bus });
        return;
      }

      entry.bus = bus;
      entry.marker.setLatLng(bus.currentCoords);
      applyHeading(entry.marker.getElement(), headingFor(bus));
      if (entry.selected !== isSelected) {
        entry.selected = isSelected;
        entry.marker.setIcon(busIcon(bus, isSelected));
        entry.marker.setZIndexOffset(isSelected ? 1000 : 400);
        if (!isSelected) entry.marker.closePopup();
      }
      // Keeps an open popup current (next stop changes); a closed popup just stores the text.
      entry.marker.setPopupContent(busPopupHtml(bus));
    });

    markers.forEach((entry, id) => {
      if (!seen.has(id)) {
        entry.marker.remove();
        group.removeLayer(entry.marker);
        markers.delete(id);
      }
    });
    syncBusDimming();
  }, [busList, selectedBusId, searchQuery, syncBusDimming]);

  const handleRecenter = () => {
    const map = mapRef.current;
    if (!map) return;
    if (selectedBus) {
      const coords = routeCoords(selectedBus.stopIds);
      map.fitBounds(L.latLngBounds(coords).pad(0.2), { animate: true });
    } else {
      map.setView(DEFAULT_CENTER, DEFAULT_ZOOM, { animate: true });
    }
  };

  const handleLocate = () => {
    const map = mapRef.current;
    if (!map || locating) return;
    if (!('geolocation' in navigator)) {
      showLocationMessage('This browser does not support location.');
      return;
    }
    setLocating(true);
    map.locate({ setView: false, enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 });
  };

  return (
    <section id="map-section" className="beacon-map-section">
      <div
        ref={mapContainerRef}
        role="region"
        aria-label="Interactive Kolkata bus tracking map"
        className="beacon-leaflet-map"
      />
      {selectedBus && (
        <div className={`map-floating-route${popupOpen ? ' is-faded' : ''}`}>
          <span className="map-route-dot" />
          <div>
            <strong>{selectedBus.busNumber} · {selectedBus.name}</strong>
            <small>Next stop: {selectedBus.nextStop.shortName}</small>
          </div>
          <b>{selectedBus.etaToSourceMinutes} min</b>
        </div>
      )}
      <div className="map-floating-controls">
        <button
          type="button"
          onClick={handleLocate}
          disabled={locating}
          aria-label="Show my location"
          title="Show my location"
        >
          <LocateFixed size={18} />
        </button>
        <button type="button" onClick={handleRecenter} aria-label="Fit route to map" title="Fit route to map">
          <Crosshair size={18} />
        </button>
      </div>
      {locationMessage && (
        <div className="bb-map-toast" role="status">
          {locationMessage}
        </div>
      )}
      <MapStatusOverlay
        status={basemapStatus}
        onRetry={() => basemapRef.current?.retry()}
      />
    </section>
  );
};
