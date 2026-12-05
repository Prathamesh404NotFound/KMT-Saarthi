import React, {useEffect, useMemo, useRef, useState} from 'react';
import L from 'leaflet';
import {AlertTriangle, Crosshair, Layers, Loader2, Minus, Plus} from 'lucide-react';
import {APP_CONFIG} from '../../config/appConfig';
import {getMapProviderConfig} from '../../config/mapConfig';
import {isValidCoordinate} from '../../lib/geo';
import type {Bus, BusPosition, FreshnessThresholds, LanguageCode, Route, Stop} from '../../models/types';
import {evaluatePositionFreshness} from '../../lib/freshness';
import {getLocalizedStopName} from '../../lib/localized';

export interface MapPolylineSegment {
  id: string;
  coordinates: [number, number][];
  color?: string;
  dashed?: boolean;
}

interface MapViewProps {
  stops?: Stop[];
  buses?: Bus[];
  positions?: BusPosition[];
  routes?: Route[];
  polylines?: MapPolylineSegment[];
  selectedBusId?: string | null;
  selectedStopId?: string | null;
  onSelectBus?: (busId: string) => void;
  onSelectStop?: (stopId: string) => void;
  onMapClick?: (lat: number, lng: number) => void;
  center?: [number, number];
  zoom?: number;
  heightClass?: string;
  providerId?: 'openstreetmap' | 'carto-light';
  freshnessThresholds?: FreshnessThresholds;
  isOnline?: boolean;
  language?: LanguageCode;
  ariaLabel?: string;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const MapView: React.FC<MapViewProps> = ({
  stops = [],
  buses = [],
  positions = [],
  polylines = [],
  selectedBusId,
  selectedStopId,
  onSelectBus,
  onSelectStop,
  onMapClick,
  center,
  zoom,
  heightClass = 'h-[420px] md:h-[560px]',
  providerId = 'openstreetmap',
  freshnessThresholds = APP_CONFIG.defaultSettings.freshnessThresholds,
  isOnline = true,
  language = 'en',
  ariaLabel = 'Interactive Kolhapur transit map',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const stopLayerRef = useRef<L.LayerGroup | null>(null);
  const busLayerRef = useRef<L.LayerGroup | null>(null);
  const polyLayerRef = useRef<L.LayerGroup | null>(null);

  const [tileErrorCount, setTileErrorCount] = useState(0);
  const [tilesLoading, setTilesLoading] = useState(true);
  const [mapInitError, setMapInitError] = useState<string | null>(null);
  const [showTextFallback, setShowTextFallback] = useState(false);

  const onSelectBusRef = useRef(onSelectBus);
  const onSelectStopRef = useRef(onSelectStop);
  const onMapClickRef = useRef(onMapClick);
  onSelectBusRef.current = onSelectBus;
  onSelectStopRef.current = onSelectStop;
  onMapClickRef.current = onMapClick;

  const provider = useMemo(() => getMapProviderConfig(providerId), [providerId]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    try {
      const initialCenter: [number, number] =
        center && isValidCoordinate(center[0], center[1])
          ? center
          : [APP_CONFIG.kolhapurCenter.lat, APP_CONFIG.kolhapurCenter.lng];

      const map = L.map(el, {
        center: initialCenter,
        zoom: zoom ?? APP_CONFIG.kolhapurCenter.zoom,
        zoomControl: false,
        attributionControl: true,
      });

      stopLayerRef.current = L.layerGroup().addTo(map);
      polyLayerRef.current = L.layerGroup().addTo(map);
      busLayerRef.current = L.layerGroup().addTo(map);

      map.on('click', (evt: L.LeafletMouseEvent) => {
        if (onMapClickRef.current) {
          onMapClickRef.current(
            Number(evt.latlng.lat.toFixed(6)),
            Number(evt.latlng.lng.toFixed(6))
          );
        }
      });

      mapRef.current = map;
      setTimeout(() => map.invalidateSize(), 120);
    } catch (err) {
      setMapInitError(
        err instanceof Error ? err.message : 'Unable to initialize interactive map.'
      );
    }

    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    setTileErrorCount(0);
    setTilesLoading(true);

    const layer = L.tileLayer(provider.tileUrl, {
      attribution: provider.attribution,
      minZoom: provider.minZoom,
      maxZoom: provider.maxZoom,
    });
    layer.on('load', () => setTilesLoading(false));
    layer.on('tileerror', () => {
      setTileErrorCount((c) => c + 1);
      setTilesLoading(false);
    });
    layer.addTo(map);
    tileLayerRef.current = layer;

    const timer = setTimeout(() => setTilesLoading(false), 2200);
    return () => clearTimeout(timer);
  }, [provider]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !center || !isValidCoordinate(center[0], center[1])) return;
    map.setView(center, zoom ?? map.getZoom(), {animate: false});
  }, [center?.[0], center?.[1], zoom]);

  // Render route polylines in KMT Red & clean secondary tones
  useEffect(() => {
    const group = polyLayerRef.current;
    if (!group) return;
    group.clearLayers();

    for (const seg of polylines) {
      const validCoords = seg.coordinates.filter(([lat, lng]) => isValidCoordinate(lat, lng));
      if (validCoords.length < 2) continue;
      L.polyline(validCoords, {
        color: seg.color || '#D92332',
        weight: 4.5,
        opacity: 0.9,
        dashArray: seg.dashed ? '8 8' : undefined,
      }).addTo(group);
    }
  }, [polylines]);

  // Render crisp stop markers
  useEffect(() => {
    const group = stopLayerRef.current;
    if (!group) return;
    group.clearLayers();

    for (const stop of stops) {
      if (!isValidCoordinate(stop.latitude, stop.longitude)) continue;
      const isSelected = stop.id === selectedStopId;
      const size = isSelected ? 18 : 13;
      const icon = L.divIcon({
        className: 'kmt-stop-marker',
        html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${isSelected ? '#D92332' : '#FFFFFF'};border:3px solid ${isSelected ? '#FFFFFF' : '#D92332'};box-shadow:0 1px 5px rgba(32,33,36,0.32);"></div>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      });

      const marker = L.marker([stop.latitude, stop.longitude], {icon, title: stop.name});
      const displayName = escapeHtml(getLocalizedStopName(stop, language));
      marker.bindTooltip(`${displayName} (${escapeHtml(stop.id)})`, {
        direction: 'top',
        offset: [0, -8],
      });
      marker.on('click', () => {
        onSelectStopRef.current?.(stop.id);
      });
      marker.addTo(group);
    }
  }, [stops, selectedStopId, language]);

  // Render bus markers with unmistakable bus icon + explicit state badge (DEMO never labelled LIVE)
  useEffect(() => {
    const group = busLayerRef.current;
    if (!group) return;
    group.clearLayers();

    const busMap = new Map(buses.map((b) => [b.id, b]));
    for (const pos of positions) {
      if (!isValidCoordinate(pos.latitude, pos.longitude)) continue;
      const bus = busMap.get(pos.busId);
      const freshness = evaluatePositionFreshness(pos, freshnessThresholds, Date.now(), isOnline);
      const isSelected = pos.busId === selectedBusId;

      let bg = '#D99022'; // demo amber
      let prefix = 'DEMO';
      if (freshness.state === 'live') {
        bg = '#218653';
        prefix = 'LIVE';
      } else if (freshness.state === 'delayed') {
        bg = '#D99022';
        prefix = 'DELAY';
      } else if (freshness.state === 'stale' || freshness.state === 'unavailable') {
        bg = '#6B7280';
        prefix = 'STALE';
      }

      const shortCode = escapeHtml((bus?.vehicleNumber || pos.busId).replace(/^DEMO-/, '').slice(-6));
      const busSvg = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/></svg>`;

      const icon = L.divIcon({
        className: 'kmt-bus-marker',
        html: `<div style="display:inline-flex;align-items:center;gap:4px;padding:4px 9px;border-radius:9999px;background:${bg};color:#FFFFFF;font-size:10.5px;font-weight:700;border:${isSelected ? '3px solid #D92332' : '2px solid #FFFFFF'};box-shadow:0 3px 10px rgba(32,33,36,0.32);white-space:nowrap;">${busSvg}<span>${prefix}</span><span style="opacity:0.95;font-family:monospace;">${shortCode}</span></div>`,
        iconSize: [120, 28],
        iconAnchor: [60, 14],
      });

      const marker = L.marker([pos.latitude, pos.longitude], {
        icon,
        zIndexOffset: isSelected ? 600 : 300,
        title: bus?.displayName || pos.busId,
      });

      marker.on('click', () => {
        onSelectBusRef.current?.(pos.busId);
      });
      marker.addTo(group);
    }
  }, [positions, buses, selectedBusId, freshnessThresholds, isOnline]);

  const handleZoomIn = () => mapRef.current?.zoomIn();
  const handleZoomOut = () => mapRef.current?.zoomOut();
  const handleRecenter = () => {
    const target: [number, number] =
      center && isValidCoordinate(center[0], center[1])
        ? center
        : [APP_CONFIG.kolhapurCenter.lat, APP_CONFIG.kolhapurCenter.lng];
    mapRef.current?.setView(target, zoom ?? APP_CONFIG.kolhapurCenter.zoom);
  };

  if (mapInitError || showTextFallback) {
    return (
      <div className="rounded-[20px] border border-[#E9E9EC] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[#202124]">
            <AlertTriangle className="w-4 h-4 text-[#D99022]" aria-hidden="true" />
            <span>{mapInitError ? 'Interactive map unavailable' : 'Accessible text map summary'}</span>
          </div>
          {!mapInitError && (
            <button
              type="button"
              onClick={() => setShowTextFallback(false)}
              className="rounded-xl border border-[#E9E9EC] px-3 py-1.5 text-xs font-semibold text-[#202124] hover:border-[#D92332] hover:text-[#D92332]"
            >
              Return to map view
            </button>
          )}
        </div>
        <p className="text-xs text-[#6B7280]">
          {mapInitError || 'Showing stop coordinates and active vehicle locations as structured text.'}
        </p>
        {positions.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-[#202124]">Tracked vehicles ({positions.length})</h4>
            <ul className="divide-y divide-[#E9E9EC] border border-[#E9E9EC] rounded-xl">
              {positions.map((pos) => (
                <li key={pos.busId} className="p-3 flex items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => onSelectBus?.(pos.busId)}
                    className="font-semibold text-[#D92332] hover:underline text-left"
                  >
                    {pos.busId} · {pos.trackingMode.toUpperCase()}
                  </button>
                  <span className="font-mono-tabular text-[#6B7280]">
                    {pos.latitude.toFixed(4)}, {pos.longitude.toFixed(4)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {stops.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-[#202124]">Stops ({stops.length})</h4>
            <ul className="divide-y divide-[#E9E9EC] border border-[#E9E9EC] rounded-xl max-h-60 overflow-y-auto">
              {stops.map((stop) => (
                <li key={stop.id} className="p-2.5 flex items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => onSelectStop?.(stop.id)}
                    className="font-semibold text-[#202124] hover:text-[#D92332] text-left"
                  >
                    {getLocalizedStopName(stop, language)}
                  </button>
                  <span className="font-mono-tabular text-[#6B7280]">
                    {stop.latitude.toFixed(4)}, {stop.longitude.toFixed(4)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative rounded-[20px] overflow-hidden border border-[#E9E9EC] bg-[#F4F5F7] shadow-[0_2px_8px_rgba(32,33,36,0.05)]">
      <div
        ref={containerRef}
        role="region"
        aria-label={ariaLabel}
        data-testid="leaflet-map-container"
        className={`w-full ${heightClass}`}
      />

      {tilesLoading && isOnline && (
        <div className="pointer-events-none absolute top-3 left-3 z-[400] inline-flex items-center gap-1.5 rounded-full bg-white/95 border border-[#E9E9EC] px-3 py-1.5 text-[11px] font-semibold text-[#6B7280] shadow-xs">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D92332]" aria-hidden="true" />
          <span>Loading map…</span>
        </div>
      )}

      {/* Custom accessible Red & White map controls */}
      <div className="absolute top-3 right-3 z-[400] flex flex-col gap-1.5">
        <button
          type="button"
          onClick={handleZoomIn}
          aria-label="Zoom in"
          className="w-10 h-10 rounded-xl bg-white border border-[#E9E9EC] shadow-sm flex items-center justify-center text-[#202124] hover:border-[#D92332] hover:text-[#D92332] transition-colors"
        >
          <Plus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={handleZoomOut}
          aria-label="Zoom out"
          className="w-10 h-10 rounded-xl bg-white border border-[#E9E9EC] shadow-sm flex items-center justify-center text-[#202124] hover:border-[#D92332] hover:text-[#D92332] transition-colors"
        >
          <Minus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={handleRecenter}
          aria-label="Recenter map"
          className="w-10 h-10 rounded-xl bg-white border border-[#E9E9EC] shadow-sm flex items-center justify-center text-[#D92332] hover:bg-[#FFF0F1] transition-colors"
        >
          <Crosshair className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setShowTextFallback(true)}
          aria-label="Open accessible text map summary"
          title="Text summary"
          className="w-10 h-10 rounded-xl bg-white border border-[#E9E9EC] shadow-sm flex items-center justify-center text-[#202124] hover:border-[#D92332] hover:text-[#D92332] transition-colors"
        >
          <Layers className="w-4 h-4" />
        </button>
      </div>

      {/* Honest tile failure notice if offline or tiles blocked */}
      {(!isOnline || tileErrorCount > 3) && (
        <div className="absolute bottom-8 left-3 right-14 z-[400] rounded-xl bg-white/95 border border-[#FDE68A] px-3 py-2 text-xs text-[#92400E] shadow-sm flex items-center justify-between gap-2">
          <span>
            {!isOnline
              ? 'Map tiles unavailable offline. Route geometry and stop markers remain visible.'
              : 'Some map tiles failed to load. You can switch to the text view at any time.'}
          </span>
          <button
            type="button"
            onClick={() => setShowTextFallback(true)}
            className="font-semibold text-[#D92332] underline shrink-0"
          >
            Text view
          </button>
        </div>
      )}
    </div>
  );
};
