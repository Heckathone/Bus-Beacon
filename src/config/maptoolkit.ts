/**
 * Maptoolkit Community Vector Tiles configuration.
 *
 * Official style URLs use https://styles.maptoolkit.org/<style>.json.
 * The Community Vector Tiles service currently requires no API key.
 * Maptoolkit supplies only the geographical basemap; Bus Beacon owns all
 * transit routes, stops, markers, and tracking data.
 */
const STYLE_HOST = 'https://styles.maptoolkit.org';
const DEFAULT_STYLE = 'dark';
const VALID_STYLES = new Set([
  'summer',
  'winter',
  'street',
  'light',
  'dark',
  'cycling',
  'hiking',
]);

const requestedStyle = (import.meta.env.VITE_MAPTOOLKIT_STYLE as string | undefined)
  ?.trim()
  .toLowerCase();

/** Only accept documented style slugs; avoid constructing arbitrary endpoints. */
export const MAPTOOLKIT_STYLE = requestedStyle && VALID_STYLES.has(requestedStyle)
  ? requestedStyle
  : DEFAULT_STYLE;

export const MAPTOOLKIT_STYLE_URL = `${STYLE_HOST}/${MAPTOOLKIT_STYLE}.json`;

/** The copyright line required by the Maptoolkit Community License. */
export const MAPTOOLKIT_ATTRIBUTION =
  '<a href="https://www.maptoolkit.com/copyright/" target="_blank" rel="noopener noreferrer">© Maptoolkit</a> ' +
  '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© Openstreetmap</a>';

/** How long to wait for the first successful vector-map render. */
export const BASEMAP_LOAD_TIMEOUT_MS = 20_000;
