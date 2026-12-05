export interface MapProviderConfig {
  id: 'openstreetmap' | 'carto-light';
  name: string;
  tileUrl: string;
  attribution: string;
  minZoom: number;
  maxZoom: number;
  usagePolicyNote: string;
  status: 'active' | 'fallback';
}

export const MAP_PROVIDERS: Record<'openstreetmap' | 'carto-light', MapProviderConfig> = {
  openstreetmap: {
    id: 'openstreetmap',
    name: 'OpenStreetMap Standard',
    tileUrl:
      (typeof import.meta !== 'undefined' &&
        (import.meta.env as Record<string, string | undefined>)?.VITE_MAP_TILE_URL) ||
      'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
    minZoom: 11,
    maxZoom: 18,
    usagePolicyNote:
      'Public OSM tiles are subject to the OpenStreetMap Tile Usage Policy. For high-traffic production deployment, switch to a dedicated vector/raster tile provider.',
    status: 'active',
  },
  'carto-light': {
    id: 'carto-light',
    name: 'CARTO Positron (Light)',
    tileUrl: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions" target="_blank" rel="noopener noreferrer">CARTO</a>',
    minZoom: 11,
    maxZoom: 19,
    usagePolicyNote:
      'CARTO Positron basemaps are suitable for lightweight public transport overlays; verify commercial rate limits before large-scale rollout.',
    status: 'active',
  },
};

export function getMapProviderConfig(id: 'openstreetmap' | 'carto-light' = 'openstreetmap'): MapProviderConfig {
  return MAP_PROVIDERS[id] ?? MAP_PROVIDERS.openstreetmap;
}
