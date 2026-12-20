import React from 'react';
import { RefreshCw, TriangleAlert } from 'lucide-react';
import type { BasemapStatus } from './maptoolkitBasemap';

interface MapStatusOverlayProps {
  status: BasemapStatus;
  onRetry: () => void;
}

/**
 * Communicates basemap state without hiding the rest of the dashboard.
 * Route and bus overlays remain drawn when the basemap fails, so the card
 * says plainly that the street map itself is missing.
 */
export const MapStatusOverlay: React.FC<MapStatusOverlayProps> = ({
  status,
  onRetry,
}) => {
  if (status.state === 'ready') return null;

  if (status.state === 'loading') {
    return (
      <div className="bb-map-loading-card" role="status" aria-live="polite" aria-label="Loading map">
        <span className="bb-map-loading-heading"><i className="bb-spinner" aria-hidden="true" /> Preparing live map</span>
        <span className="bb-skeleton bb-map-skeleton-line bb-map-skeleton-line-wide" />
        <span className="bb-skeleton bb-map-skeleton-line bb-map-skeleton-line-short" />
      </div>
    );
  }

  if (status.state === 'degraded') {
    return (
      <div className="bb-map-status bb-map-degraded" role="status" aria-live="polite">
        <TriangleAlert size={15} aria-hidden="true" />
        <span>{status.message}</span>
        <button type="button" onClick={onRetry}>
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="bb-map-error" role="alert">
      <TriangleAlert size={22} aria-hidden="true" />
      <strong>Street map unavailable</strong>
      <p>{status.message}</p>
      <p className="bb-map-error-note">
        Route lines and bus markers below are drawn without a basemap.
      </p>
      <button type="button" onClick={onRetry}>
        <RefreshCw size={14} aria-hidden="true" /> Try again
      </button>
    </div>
  );
};
