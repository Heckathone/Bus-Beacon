import L from 'leaflet';
import 'maplibre-gl/dist/maplibre-gl.css';
import '@maplibre/maplibre-gl-leaflet';

export type MaptoolkitLayerStatus = 'loading' | 'ready' | 'error';

export interface MaptoolkitLayerCallbacks {
  onStatusChange?: (status: MaptoolkitLayerStatus, errorMessage?: string) => void;
}

export interface MaptoolkitLayerHandle {
  destroy: () => void;
}

interface MaplibreGlControlMap {
  on: (event: string, listener: (event?: unknown) => void) => void;
  off: (event: string, listener: (event?: unknown) => void) => void;
}

interface MaplibreGlLeafletLayer extends L.Layer {
  getMaplibreMap?: () => MaplibreGlControlMap;
}

type LeafletWithMaplibre = typeof L & {
  maplibreGL?: (options: {
    style: string;
    attribution?: string;
    interactive?: boolean;
  }) => MaplibreGlLeafletLayer;
};

export const MAPTOOLKIT_HOME_URL = 'https://www.maptoolkit.org/';
export const MAPTOOLKIT_DOCS_URL = 'https://docs.maptoolkit.org/';
export const OSM_COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright';

const MAPTOOLKIT_ATTRIBUTION_HTML =
  `<a href="${MAPTOOLKIT_HOME_URL}" target="_blank" rel="noopener noreferrer">Maptoolkit</a> | ` +
  `&copy; <a href="${OSM_COPYRIGHT_URL}" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors`;

function appendApiKey(rawUrl: string, apiKey: string): string {
  if (!apiKey) return rawUrl;
  if (rawUrl.includes('{api_key}') || rawUrl.includes('{apikey}')) {
    return rawUrl
      .replace('{api_key}', encodeURIComponent(apiKey))
      .replace('{apikey}', encodeURIComponent(apiKey));
  }
  if (/[?&](api_key|apikey|key)=/i.test(rawUrl)) {
    return rawUrl;
  }
  const joiner = rawUrl.includes('?') ? '&' : '?';
  return `${rawUrl}${joiner}api_key=${encodeURIComponent(apiKey)}`;
}

export function attachMaptoolkitBaseLayer(
  map: L.Map,
  callbacks: MaptoolkitLayerCallbacks = {}
): MaptoolkitLayerHandle {
  const rawStyleUrl = (import.meta.env.VITE_MAPTOOLKIT_STYLE_URL ?? '').trim();
  const apiKey = (import.meta.env.VITE_MAPTOOLKIT_API_KEY ?? '').trim();
  const mode = (import.meta.env.VITE_MAPTOOLKIT_MODE ?? 'vector').trim().toLowerCase();

  if (!rawStyleUrl || !apiKey) {
    callbacks.onStatusChange?.(
      'error',
      'Maptoolkit configuration required: set VITE_MAPTOOLKIT_STYLE_URL and VITE_MAPTOOLKIT_API_KEY from docs.maptoolkit.org.'
    );
    return {
      destroy: () => {},
    };
  }

  callbacks.onStatusChange?.('loading');
  const authenticatedUrl = appendApiKey(rawStyleUrl, apiKey);

  if (mode === 'raster') {
    let hasLoaded = false;
    let consecutiveErrors = 0;

    const tileLayer = L.tileLayer(authenticatedUrl, {
      attribution: MAPTOOLKIT_ATTRIBUTION_HTML,
      maxZoom: 19,
      crossOrigin: true,
    });

    const handleLoad = () => {
      consecutiveErrors = 0;
      if (!hasLoaded) {
        hasLoaded = true;
        callbacks.onStatusChange?.('ready');
      }
    };

    const handleTileError = () => {
      consecutiveErrors += 1;
      if (consecutiveErrors >= 3) {
        callbacks.onStatusChange?.(
          'error',
          'Maptoolkit tiles failed to load. Check your Maptoolkit API key, tile URL, and network connection.'
        );
      }
    };

    tileLayer.on('load', handleLoad);
    tileLayer.on('tileerror', handleTileError);
    tileLayer.addTo(map);

    return {
      destroy: () => {
        tileLayer.off('load', handleLoad);
        tileLayer.off('tileerror', handleTileError);
        if (map.hasLayer(tileLayer)) {
          map.removeLayer(tileLayer);
        }
      },
    };
  }

  const leafletWithGl = L as LeafletWithMaplibre;
  if (typeof leafletWithGl.maplibreGL !== 'function') {
    callbacks.onStatusChange?.(
      'error',
      'MapLibre Leaflet plugin is unavailable. Run npm install to install @maplibre/maplibre-gl-leaflet.'
    );
    return {
      destroy: () => {},
    };
  }

  let glLayer: MaplibreGlLeafletLayer;
  try {
    glLayer = leafletWithGl.maplibreGL({
      style: authenticatedUrl,
      attribution: MAPTOOLKIT_ATTRIBUTION_HTML,
      interactive: false,
    });
    glLayer.addTo(map);
  } catch {
    callbacks.onStatusChange?.(
      'error',
      'Failed to initialize Maptoolkit vector style. Verify VITE_MAPTOOLKIT_STYLE_URL and WebGL support.'
    );
    return {
      destroy: () => {},
    };
  }

  const glMap = glLayer.getMaplibreMap?.();
  let isDestroyed = false;

  const handleStyleLoad = () => {
    if (!isDestroyed) {
      callbacks.onStatusChange?.('ready');
    }
  };

  const handleStyleError = () => {
    if (!isDestroyed) {
      callbacks.onStatusChange?.(
        'error',
        'Maptoolkit vector map could not be loaded. Verify VITE_MAPTOOLKIT_STYLE_URL, VITE_MAPTOOLKIT_API_KEY, and network access.'
      );
    }
  };

  if (glMap) {
    glMap.on('load', handleStyleLoad);
    glMap.on('error', handleStyleError);
  } else {
    callbacks.onStatusChange?.('ready');
  }

  return {
    destroy: () => {
      isDestroyed = true;
      if (glMap) {
        glMap.off('load', handleStyleLoad);
        glMap.off('error', handleStyleError);
      }
      if (map.hasLayer(glLayer)) {
        map.removeLayer(glLayer);
      }
    },
  };
}
