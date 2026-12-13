import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Crosshair,
  Layers,
  MapPin,
  Navigation2,
  Radio,
  ShieldCheck,
} from 'lucide-react';
import { STOP_BY_ID } from '../data/kolkataTransit';
import type { BusStop, MatchedBus } from '../types/transit';

interface LiveMapSectionProps {
  selectedBus: MatchedBus | null;
  sourceStop: BusStop;
  destinationStop: BusStop;
}

export const LiveMapSection: React.FC<LiveMapSectionProps> = ({
  selectedBus,
  sourceStop,
  destinationStop,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const busMarkerRef = useRef<L.Marker | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);

  const [mapStyle, setMapStyle] = useState<'dark' | 'osm'>('dark');

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [22.555, 88.38],
      zoom: 12,
      zoomControl: false,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const tile = L.tileLayer(
      'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
      {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; CARTO',
        maxZoom: 19,
      }
    ).addTo(map);

    tileLayerRef.current = tile;
    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      busMarkerRef.current = null;
      tileLayerRef.current = null;
    };
  }, []);

  // Switch tile style
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    const url =
      mapStyle === 'dark'
        ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
        : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

    const attribution =
      mapStyle === 'dark'
        ? '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; CARTO'
        : '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

    tileLayerRef.current = L.tileLayer(url, {
      attribution,
      maxZoom: 19,
    }).addTo(map);
  }, [mapStyle]);

  // Render route polyline & stop markers when route or stops change
  const selectedBusKey = selectedBus?.id ?? null;
  const selectedStopIds = selectedBus?.stopIds;

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    busMarkerRef.current = null;

    if (!selectedBusKey || !selectedStopIds) {
      // Show source & destination markers even if no direct bus
      const bounds = L.latLngBounds([
        sourceStop.coords,
        destinationStop.coords,
      ]);

      [
        { stop: sourceStop, role: 'Source', color: '#34d399' },
        { stop: destinationStop, role: 'Destination', color: '#22d3ee' },
      ].forEach(({ stop, role, color }) => {
        const icon = L.divIcon({
          className: '',
          html: `<div style="width:16px;height:16px;border-radius:9999px;background:${color};border:3px solid #050b16;box-shadow:0 0 12px ${color};"></div>`,
          iconSize: [16, 16],
          iconAnchor: [8, 8],
        });
        L.marker(stop.coords, { icon })
          .bindPopup(
            `<div style="font-size:12px;"><strong>${stop.name}</strong><br/><span style="color:#94a3b8;">${role} Stop</span></div>`
          )
          .addTo(group);
      });

      map.fitBounds(bounds.pad(0.35), { animate: true });
      return;
    }

    const routeCoords = selectedStopIds
      .map((id) => STOP_BY_ID[id]?.coords)
      .filter(Boolean) as [number, number][];

    // Outer glow polyline
    L.polyline(routeCoords, {
      color: '#0ea5e9',
      weight: 9,
      opacity: 0.22,
      lineCap: 'round',
      lineJoin: 'round',
    }).addTo(group);

    // Core route polyline
    const mainLine = L.polyline(routeCoords, {
      color: '#22d3ee',
      weight: 3.5,
      opacity: 0.9,
      dashArray: '8 6',
      lineCap: 'round',
      lineJoin: 'round',
    }).addTo(group);

    // Stop markers
    selectedStopIds.forEach((stopId) => {
      const stop = STOP_BY_ID[stopId];
      if (!stop) return;
      const isSource = stop.id === sourceStop.id;
      const isDest = stop.id === destinationStop.id;

      let html = `<div style="width:10px;height:10px;border-radius:9999px;background:#0f172a;border:2px solid #38bdf8;"></div>`;
      let size: [number, number] = [10, 10];
      let anchor: [number, number] = [5, 5];

      if (isSource) {
        html = `<div style="width:18px;height:18px;border-radius:9999px;background:#10b981;border:3px solid #050b16;box-shadow:0 0 14px #10b981;"></div>`;
        size = [18, 18];
        anchor = [9, 9];
      } else if (isDest) {
        html = `<div style="width:18px;height:18px;border-radius:9999px;background:#38bdf8;border:3px solid #050b16;box-shadow:0 0 14px #38bdf8;"></div>`;
        size = [18, 18];
        anchor = [9, 9];
      }

      const icon = L.divIcon({
        className: '',
        html,
        iconSize: size,
        iconAnchor: anchor,
      });

      const roleLabel = isSource
        ? 'Boarding Point'
        : isDest
        ? 'Destination'
        : 'Corridor Stop';

      L.marker(stop.coords, { icon })
        .bindPopup(
          `<div style="font-size:12px;line-height:1.4;">
            <strong style="color:#f8fafc;">${stop.name}</strong><br/>
            <span style="color:#38bdf8;font-size:11px;">${roleLabel}</span><br/>
            <span style="color:#94a3b8;font-size:11px;">${stop.area}</span>
          </div>`
        )
        .addTo(group);
    });

    map.fitBounds(mainLine.getBounds().pad(0.2), { animate: true });
  }, [selectedBusKey, selectedStopIds, sourceStop, destinationStop]);

  // Update live simulated bus marker smoothly on every tick
  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group || !selectedBus) return;

    const busHtml = `
      <div style="position:relative;display:flex;align-items:center;justify-content:center;width:36px;height:36px;">
        <span class="beacon-pulse-ring" style="position:absolute;width:34px;height:34px;border-radius:9999px;background:rgba(34,211,238,0.45);"></span>
        <div style="position:relative;display:flex;align-items:center;justify-content:center;padding:4px 8px;border-radius:10px;background:linear-gradient(135deg,#2563eb,#06b6d4);color:#020617;font-weight:800;font-size:11px;border:2px solid #e0f2fe;box-shadow:0 4px 18px rgba(6,182,212,0.65);white-space:nowrap;">
          ${selectedBus.busNumber}
        </div>
      </div>
    `;

    if (!busMarkerRef.current) {
      const busIcon = L.divIcon({
        className: '',
        html: busHtml,
        iconSize: [36, 36],
        iconAnchor: [18, 18],
      });

      busMarkerRef.current = L.marker(selectedBus.currentCoords, {
        icon: busIcon,
        zIndexOffset: 1000,
      })
        .bindPopup(
          `<div style="font-size:12px;line-height:1.45;">
            <strong style="color:#22d3ee;">${selectedBus.busNumber} • ${selectedBus.category}</strong><br/>
            <span>${selectedBus.vehicleReg ?? 'WBTC Registered Route'}</span><br/>
            <span style="color:#94a3b8;">Next: ${selectedBus.nextStop.name}</span><br/>
            <span style="color:#34d399;font-size:10px;">Simulated GPS Telemetry</span>
          </div>`
        )
        .addTo(group);
    } else {
      busMarkerRef.current.setLatLng(selectedBus.currentCoords);
    }
  }, [selectedBus]);

  const handleRecenter = () => {
    const map = mapRef.current;
    if (!map) return;
    if (selectedBus) {
      const coords = selectedBus.stopIds
        .map((id) => STOP_BY_ID[id]?.coords)
        .filter(Boolean) as [number, number][];
      map.fitBounds(L.latLngBounds(coords).pad(0.2), { animate: true });
    } else {
      map.setView([22.555, 88.38], 12, { animate: true });
    }
  };

  return (
    <section
      id="map-section"
      className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8"
    >
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="mb-1.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-400">
            <Navigation2 className="h-3.5 w-3.5" />
            Interactive Geospatial Radar
          </div>
          <h2 className="font-display text-2xl font-bold text-white sm:text-3xl">
            Live Kolkata Corridor Map
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-300">
            <Radio className="h-3.5 w-3.5 animate-pulse" />
            Simulated GPS Telemetry
          </span>

          <button
            type="button"
            onClick={() =>
              setMapStyle((prev) => (prev === 'dark' ? 'osm' : 'dark'))
            }
            aria-label={`Switch map style, currently ${
              mapStyle === 'dark' ? 'Dark Vector' : 'OSM Standard'
            }`}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/50 hover:text-cyan-300"
          >
            <Layers className="h-3.5 w-3.5 text-cyan-400" />
            {mapStyle === 'dark' ? 'Dark Vector' : 'OSM Standard'}
          </button>

          <button
            type="button"
            onClick={handleRecenter}
            aria-label="Recenter map to active route"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/50 hover:text-cyan-300"
          >
            <Crosshair className="h-3.5 w-3.5 text-cyan-400" />
            Recenter
          </button>
        </div>
      </div>

      {/* Map Container */}
      <div className="glass-panel relative overflow-hidden rounded-2xl p-1.5">
        <div
          ref={mapContainerRef}
          role="region"
          aria-label="Interactive Kolkata live bus tracking map"
          className="h-[340px] w-full rounded-xl sm:h-[440px] lg:h-[520px]"
        />

        {/* Floating HUD Overlay */}
        {selectedBus && (
          <div className="pointer-events-none absolute top-4 left-4 right-4 z-[400] flex flex-wrap items-start justify-between gap-3">
            <div className="glass-panel pointer-events-auto rounded-xl px-4 py-3">
              <div className="flex items-center gap-2.5">
                <span className="rounded-lg bg-gradient-to-r from-blue-500 to-cyan-400 px-2.5 py-1 font-display text-xs font-extrabold text-slate-950">
                  {selectedBus.busNumber}
                </span>
                <div>
                  <p className="text-xs font-bold text-white">
                    {selectedBus.name}
                  </p>
                  <p className="font-mono text-[11px] text-cyan-300">
                    Next: {selectedBus.nextStop.shortName} •{' '}
                    {selectedBus.etaToSourceMinutes}m ETA
                  </p>
                </div>
              </div>
            </div>

            <div className="glass-panel pointer-events-auto hidden items-center gap-4 rounded-xl px-4 py-2.5 text-xs sm:flex">
              <span className="flex items-center gap-1.5 text-slate-300">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
                {sourceStop.shortName}
              </span>
              <span className="text-slate-600">→</span>
              <span className="flex items-center gap-1.5 text-slate-300">
                <MapPin className="h-3.5 w-3.5 text-cyan-400" />
                {destinationStop.shortName}
              </span>
              <span className="flex items-center gap-1 border-l border-slate-700/80 pl-3 text-[11px] text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5 text-cyan-400" />
                {selectedBus.vehicleReg ?? 'WBTC Official'}
              </span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
