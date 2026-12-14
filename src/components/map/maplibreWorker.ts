/**
 * MapLibre GL JS 6 is ESM-only and runs tile parsing in a web worker. Vite does not
 * discover that worker on its own, so without this the production build fails with
 * "Worker failed to load". `?worker&url` makes Vite bundle the worker (and the
 * shared chunk it imports) and hands back its final URL.
 */
import { setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';

setWorkerUrl(workerUrl);
