import L from 'leaflet';
import type { BusStop, MatchedBus } from '../../types/transit';

/** Popup/tooltip content is built as HTML strings, so every dynamic value is escaped. */
export function escapeHtml(value: string | number | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** lucide "bus" glyph, inlined so markers don't need React rendering. */
const BUS_SVG =
  '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/></svg>';

export const BUS_SIZE = 30;
export const BUS_SIZE_SELECTED = 40;

/** Below this distance to the next stop the bus is effectively at it, so no arrow is shown. */
const MIN_HEADING_DISTANCE_M = 15;

/**
 * Compass bearing (0 = north, clockwise) from one [lat, lng] to another.
 * The map is north-up, so this is also the on-screen rotation angle.
 */
export function bearingDegrees(from: [number, number], to: [number, number]): number {
  const rad = Math.PI / 180;
  const dLng = (to[1] - from[1]) * rad;
  const lat1 = from[0] * rad;
  const lat2 = to[0] * rad;
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (Math.atan2(y, x) / rad + 360) % 360;
}

function distanceMeters(a: [number, number], b: [number, number]): number {
  const dLat = (b[0] - a[0]) * 111_320;
  const dLng = (b[1] - a[1]) * 111_320 * Math.cos((a[0] * Math.PI) / 180);
  return Math.hypot(dLat, dLng);
}

/**
 * Direction the bus is travelling: from its current position toward its next stop,
 * taken from the existing route geometry (the data has no GPS heading field).
 * Null when the bus is at/near that stop or has finished.
 */
export function headingFor(bus: MatchedBus): number | null {
  if (bus.headingDegrees !== undefined && bus.movementState !== 'dwelling' && bus.movementState !== 'at_terminal') {
    return Math.round(bus.headingDegrees);
  }
  if (bus.hasReachedDestination) return null;
  const target = bus.nextStop?.coords;
  if (!target) return null;
  if (distanceMeters(bus.currentCoords, target) < MIN_HEADING_DISTANCE_M) return null;
  return Math.round(bearingDegrees(bus.currentCoords, target));
}

/** Update an existing marker's arrow in place (no icon rebuild). */
export function applyHeading(element: HTMLElement | undefined, heading: number | null): void {
  const arrow = element?.querySelector<HTMLElement>('.bb-bus-heading');
  if (!arrow) return;
  arrow.classList.toggle('is-hidden', heading === null);
  if (heading !== null) arrow.style.setProperty('--bb-heading', `${heading}deg`);
}

export function busIcon(bus: MatchedBus, selected: boolean): L.DivIcon {
  const size = selected ? BUS_SIZE_SELECTED : BUS_SIZE;
  const heading = headingFor(bus);
  const arrow = `<span class="bb-bus-heading${heading === null ? ' is-hidden' : ''}" style="--bb-heading:${heading ?? 0}deg" aria-hidden="true"><i></i></span>`;
  return L.divIcon({
    className: `bb-bus-marker${selected ? ' is-selected' : ''}`,
    html: `${arrow}<span class="bb-bus-dot">${BUS_SVG}</span>${
      selected ? `<span class="bb-bus-tag">${escapeHtml(bus.busNumber)}</span>` : ''
    }`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

export type StopRole = 'source' | 'destination' | 'corridor';

export function stopIcon(role: StopRole, selected: boolean): L.DivIcon {
  const large = role !== 'corridor';
  const size = large ? 20 : selected ? 16 : 11;
  return L.divIcon({
    className: `bb-stop-marker bb-stop-${role}${selected ? ' is-selected' : ''}`,
    html: '<span></span>',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

export const STOP_ROLE_LABEL: Record<StopRole, string> = {
  source: 'Boarding point',
  destination: 'Destination',
  corridor: 'Stop on this route',
};

export function stopPopupHtml(stop: BusStop, role: StopRole): string {
  return `<div class="bb-popup-body">
    <strong>${escapeHtml(stop.name)}</strong>
    <span class="bb-popup-role">${STOP_ROLE_LABEL[role]}</span>
    <span class="bb-popup-meta">${escapeHtml(stop.area)}</span>
  </div>`;
}

export function busPopupHtml(bus: MatchedBus): string {
  return `<div class="bb-popup-body">
    <strong>${escapeHtml(bus.busNumber)} &middot; ${escapeHtml(bus.category)}</strong>
    <span>${escapeHtml(bus.name)}</span>
    <span class="bb-popup-meta">${escapeHtml(bus.vehicleReg ?? 'Registration not published')}</span>
    <span class="bb-popup-meta">Next stop: ${escapeHtml(bus.nextStop.name)}</span>
    ${bus.stationStatus ? `<span class="bb-popup-meta">${escapeHtml(bus.stationStatus.replaceAll('_', ' '))} ${escapeHtml(bus.sourceStop.shortName)}</span>` : ''}
    ${bus.currentSpeedKph !== undefined ? `<span class="bb-popup-meta">Speed: ${bus.currentSpeedKph.toFixed(1)} km/h</span>` : ''}
    ${bus.directionOfTravel ? `<span class="bb-popup-meta">Direction: ${escapeHtml(bus.directionOfTravel)}</span>` : ''}
    ${bus.lastGpsUpdate ? `<span class="bb-popup-meta">GPS: ${escapeHtml(new Date(bus.lastGpsUpdate).toLocaleTimeString())}</span>` : ''}
    <span class="bb-popup-sim">Simulated GPS telemetry</span>
  </div>`;
}
