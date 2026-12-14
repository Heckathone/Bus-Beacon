import L from 'leaflet';
import './maplibreWorker';
import * as maplibreGLModule from 'maplibre-gl';
import {
  BASEMAP_LOAD_TIMEOUT_MS,
  MAPTOOLKIT_ATTRIBUTION,
  MAPTOOLKIT_STYLE_URL,
} from '../../config/maptoolkit';

export type BasemapErrorKind = 'auth' | 'not-found' | 'network' | 'timeout' | 'webgl';

export type BasemapStatus =
  | { state: 'loading' }
  | { state: 'ready' }
  | { state: 'degraded'; message: string }
  | { state: 'error'; kind: BasemapErrorKind; message: string };

export interface BasemapController {
  retry: () => void;
  destroy: () => void;
}

interface MaplibreLeafletLayer extends L.Layer {
  getMaplibreMap: () => maplibreGLModule.Map;
}

interface MaplibreLeafletFactory {
  (options: {
    style: string;
    attribution: string;
    pixelRatio: number;
    fadeDuration: number;
  }): MaplibreLeafletLayer;
}

declare global {
  interface Window {
    maplibregl?: typeof maplibreGLModule;
  }
}

let leafletPluginPromise: Promise<void> | null = null;

/**
 * The official Leaflet adapter is UMD, not a named-export ESM module. Its
 * documented loading order requires MapLibre to be assigned globally before
 * dynamically importing the adapter.
 */
function loadLeafletPlugin(): Promise<void> {
  if (!leafletPluginPromise) {
    window.maplibregl = maplibreGLModule;
    leafletPluginPromise = import('@maplibre/maplibre-gl-leaflet')
      .then(() => undefined)
      .catch((error: unknown) => {
        leafletPluginPromise = null;
        throw error;
      });
  }
  return leafletPluginPromise;
}

interface RequestError {
  status?: number;
  url?: string;
  message?: string;
}

function describeRequestFailure(status: number): string {
  if (status === 404) {
    return `Maptoolkit could not find the requested style (${MAPTOOLKIT_STYLE_URL}).`;
  }
  return `Maptoolkit refused a map request (HTTP ${status}). Check network access and service availability.`;
}

/** Attach Maptoolkit's vector style without recreating the Leaflet map or transit overlays. */
export function attachMaptoolkitBasemap(
  map: L.Map,
  onStatus: (status: BasemapStatus) => void
): BasemapController {
  let layer: MaplibreLeafletLayer | null = null;
  let destroyed = false;
  let loaded = false;
  let errorsSinceIdle = 0;
  let pendingError: { kind: BasemapErrorKind; message: string } | null = null;
  let timeoutId: number | null = null;
  let lastStatusKey = '';
  let currentState: BasemapStatus['state'] = 'loading';
  let teardownListeners: Array<() => void> = [];
  let loadAttempt = 0;

  const emit = (status: BasemapStatus) => {
    if (destroyed) return;
    const key = JSON.stringify(status);
    if (key === lastStatusKey) return;
    lastStatusKey = key;
    currentState = status.state;
    onStatus(status);
  };

  const clearTimer = () => {
    if (timeoutId !== null) {
      window.clearTimeout(timeoutId);
      timeoutId = null;
    }
  };

  const detachLayer = () => {
    teardownListeners.forEach((removeListener) => removeListener());
    teardownListeners = [];
    clearTimer();
    if (layer) {
      try {
        map.removeLayer(layer);
      } catch {
        // Ignore teardown errors if WebGL failed during initialisation.
      }
      layer = null;
    }
  };

  const fail = (kind: BasemapErrorKind, message: string) => {
    clearTimer();
    emit({ state: 'error', kind, message });
  };

  const start = async () => {
    if (destroyed) return;
    const thisAttempt = ++loadAttempt;
    loaded = false;
    errorsSinceIdle = 0;
    pendingError = null;
    lastStatusKey = '';
    emit({ state: 'loading' });

    try {
      await loadLeafletPlugin();
      if (destroyed || thisAttempt !== loadAttempt) return;
      const factory = (L as unknown as { maplibreGL?: MaplibreLeafletFactory }).maplibreGL;
      if (!factory) throw new Error('Leaflet MapLibre adapter did not register on Leaflet.');
      layer = factory({
        style: MAPTOOLKIT_STYLE_URL,
        attribution: MAPTOOLKIT_ATTRIBUTION,
        pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
        fadeDuration: 120,
      });
      layer.addTo(map);
    } catch {
      if (destroyed || thisAttempt !== loadAttempt) return;
      detachLayer();
      fail('webgl', "This browser couldn't start the vector map renderer. Check WebGL support and the map library installation.");
      return;
    }

    if (destroyed || thisAttempt !== loadAttempt || !layer) return;
    const gl = layer.getMaplibreMap();
    if (!gl) {
      detachLayer();
      fail('webgl', "The map renderer didn't start.");
      return;
    }

    const onLoad = () => {
      loaded = true;
      clearTimer();
      pendingError = null;
      emit({ state: 'ready' });
    };

    const onError = (event: { error?: unknown }) => {
      const error = (event.error ?? {}) as RequestError;
      const status = typeof error.status === 'number' ? error.status : undefined;
      const isHttpFailure = status === 401 || status === 403 || status === 404;
      const isStyleDocument =
        typeof error.url === 'string' &&
        error.url.startsWith(MAPTOOLKIT_STYLE_URL);

      if (!loaded) {
        const failure = isHttpFailure
          ? {
              kind: status === 404 ? ('not-found' as const) : ('auth' as const),
              message: describeRequestFailure(status as number),
            }
          : {
              kind: 'network' as const,
              message: "Couldn't reach Maptoolkit. Check your internet connection and retry.",
            };
        pendingError = failure;
        if (isHttpFailure || isStyleDocument) fail(failure.kind, failure.message);
        return;
      }

      errorsSinceIdle += 1;
      emit({
        state: 'degraded',
        message: isHttpFailure
          ? describeRequestFailure(status as number)
          : "Some map resources couldn't be loaded. The map will recover when the connection returns.",
      });
    };

    const onIdle = () => {
      if (!loaded) return;
      if (errorsSinceIdle > 0) {
        errorsSinceIdle = 0;
        return;
      }
      if (navigator.onLine) emit({ state: 'ready' });
    };

    gl.on('load', onLoad);
    gl.on('error', onError);
    gl.on('idle', onIdle);
    teardownListeners.push(
      () => gl.off('load', onLoad),
      () => gl.off('error', onError),
      () => gl.off('idle', onIdle)
    );

    timeoutId = window.setTimeout(() => {
      if (loaded) return;
      const failure = pendingError ?? {
        kind: 'timeout' as const,
        message: 'The map is taking too long to load. Check your connection and retry.',
      };
      fail(failure.kind, failure.message);
    }, BASEMAP_LOAD_TIMEOUT_MS);
  };

  const handleOffline = () => {
    if (loaded) {
      emit({ state: 'degraded', message: "You're offline. The basemap may show cached areas only." });
    } else {
      fail('network', "You're offline. The basemap will load when your connection returns.");
    }
  };

  const handleOnline = () => {
    if (!loaded || currentState === 'degraded' || currentState === 'error') controller.retry();
  };

  window.addEventListener('offline', handleOffline);
  window.addEventListener('online', handleOnline);

  const controller: BasemapController = {
    retry: () => {
      if (destroyed) return;
      detachLayer();
      void start();
    },
    destroy: () => {
      destroyed = true;
      loadAttempt += 1;
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      detachLayer();
    },
  };

  void start();
  return controller;
}
