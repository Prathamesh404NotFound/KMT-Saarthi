import React, {useEffect, useMemo, useState} from 'react';
import {Link, useSearchParams} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {
  AlertTriangle,
  Bus as BusIcon,
  ChevronUp,
  Clock,
  Pause,
  Play,
  Search,
  WifiOff,
  X,
} from 'lucide-react';
import {useTransit} from '../../context/TransitContext';
import {MapView, type MapPolylineSegment} from '../../components/map/MapView';
import {
  DataSourceTag,
  EmptyState,
  TrackingStateTag,
} from '../../components/common/CommonComponents';
import {BottomSheet} from '../../components/common/Overlays';
import {PageContainer, PageHeader} from '../../components/layout/PageContainer';
import {evaluatePositionFreshness, formatRelativeAge} from '../../lib/freshness';
import {formatCompassDirection} from '../../lib/geo';
import {formatIstTimestamp} from '../../lib/time';
import {getLocalizedRouteName, getLocalizedStopName} from '../../lib/localized';
import {DriverPhoneBeaconCard} from '../../components/tracking/DriverPhoneBeaconCard';
import type {LanguageCode} from '../../models/types';

export const LiveTrackingPage: React.FC = () => {
  const {t, i18n} = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const lang = ((i18n.language || 'en').slice(0, 2) as LanguageCode) || 'en';

  const {
    buses,
    routes,
    stops,
    positions,
    settings,
    providerStatus,
    isOnline,
    demoPaused,
    toggleDemoPaused,
    stopsById,
    routesById,
  } = useTransit();

  const [selectedRouteFilter, setSelectedRouteFilter] = useState<string>(
    searchParams.get('route') || 'all'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBusId, setSelectedBusId] = useState<string | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 5000);
    return () => clearInterval(id);
  }, []);

  const busMap = useMemo(() => new Map(buses.map((b) => [b.id, b])), [buses]);

  const filteredPositions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return positions.filter((pos) => {
      if (selectedRouteFilter !== 'all' && pos.routeId !== selectedRouteFilter) return false;
      if (!q) return true;
      const bus = busMap.get(pos.busId);
      const route = pos.routeId ? routesById.get(pos.routeId) : undefined;
      const haystack = [
        pos.busId,
        bus?.displayName || '',
        bus?.vehicleNumber || '',
        route?.routeNumber || '',
        route?.name || '',
        route?.nameMr || '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [positions, selectedRouteFilter, searchQuery, busMap, routesById]);

  const selectedPosition = useMemo(
    () =>
      filteredPositions.find((p) => p.busId === selectedBusId) ??
      filteredPositions[0] ??
      null,
    [filteredPositions, selectedBusId]
  );

  const selectedBus = selectedPosition ? busMap.get(selectedPosition.busId) ?? null : null;
  const selectedRoute = selectedPosition?.routeId
    ? routesById.get(selectedPosition.routeId) ?? null
    : null;
  const selectedNextStop = selectedPosition?.nextStopId
    ? stopsById.get(selectedPosition.nextStopId) ?? null
    : null;

  const upcomingStops = useMemo(() => {
    if (!selectedRoute) return [];
    const list = selectedRoute.orderedStopIds
      .map((sid) => stopsById.get(sid))
      .filter((s): s is NonNullable<typeof s> => Boolean(s));
    if (!selectedPosition?.nextStopId) return list.slice(0, 4);
    const idx = list.findIndex((s) => s.id === selectedPosition.nextStopId);
    return idx >= 0 ? list.slice(idx, idx + 4) : list.slice(0, 4);
  }, [selectedRoute, selectedPosition, stopsById]);

  const mapPolylines: MapPolylineSegment[] = useMemo(() => {
    const targetRoutes =
      selectedRouteFilter === 'all'
        ? routes.filter((r) => r.operatingStatus === 'active')
        : routes.filter((r) => r.id === selectedRouteFilter);

    const palette = ['#D92332', '#B91F2C', '#E04F5F', '#D99022'];
    return targetRoutes.map((route, idx) => ({
      id: route.id,
      color: palette[idx % palette.length],
      coordinates: route.orderedStopIds
        .map((sid) => stopsById.get(sid))
        .filter((s): s is NonNullable<typeof s> => Boolean(s))
        .map((s) => [s.latitude, s.longitude] as [number, number]),
    }));
  }, [routes, selectedRouteFilter, stopsById]);

  const handleFilterChange = (routeId: string) => {
    setSelectedRouteFilter(routeId);
    if (routeId === 'all') {
      searchParams.delete('route');
    } else {
      searchParams.set('route', routeId);
    }
    setSearchParams(searchParams, {replace: true});
  };

  const handleSelectBus = (busId: string, openSheetOnMobile = false) => {
    setSelectedBusId(busId);
    if (openSheetOnMobile) {
      setMobileSheetOpen(true);
    }
  };

  const selectedFreshness = selectedPosition
    ? evaluatePositionFreshness(selectedPosition, settings.freshnessThresholds, nowMs, isOnline)
    : null;

  const renderBusDetailContent = () => {
    if (!selectedPosition || !selectedBus || !selectedFreshness) {
      return <p className="text-sm text-[#6B7280]">{t('tracking.selectBusPrompt')}</p>;
    }

    return (
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {selectedRoute && (
              <span className="font-mono-tabular text-xs font-bold bg-[#D92332] text-white px-2.5 py-1 rounded-lg shrink-0">
                {selectedRoute.routeNumber}
              </span>
            )}
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[#202124] truncate">
                {selectedBus.displayName}
              </h2>
              <p className="text-xs text-[#6B7280] font-mono-tabular truncate">
                {selectedBus.vehicleNumber} · {selectedBus.id}
              </p>
            </div>
          </div>
          <TrackingStateTag state={selectedFreshness.state} />
        </div>

        {selectedFreshness.state === 'stale' && (
          <div className="rounded-xl bg-[#F4F5F7] border border-[#E9E9EC] px-3 py-2 text-xs text-[#202124] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[#D99022] shrink-0" aria-hidden="true" />
            <span>
              {t('tracking.freshness.staleWarning', {
                age: formatRelativeAge(selectedFreshness.ageSeconds),
              })}
            </span>
          </div>
        )}

        <dl className="grid grid-cols-2 gap-3 text-xs border-t border-[#E9E9EC] pt-3">
          <div>
            <dt className="text-[#6B7280]">{t('tracking.details.route')}</dt>
            <dd className="mt-0.5 font-semibold text-[#202124]">
              {selectedRoute ? (
                <Link to={`/routes/${selectedRoute.id}`} className="text-[#D92332] hover:underline">
                  {selectedRoute.routeNumber} · {getLocalizedRouteName(selectedRoute, lang)}
                </Link>
              ) : (
                t('tracking.details.notAvailable')
              )}
            </dd>
          </div>

          <div>
            <dt className="text-[#6B7280]">{t('tracking.details.lastUpdate')}</dt>
            <dd className="mt-0.5 font-semibold text-[#202124] tabular-nums">
              {formatRelativeAge(selectedFreshness.ageSeconds)}
              <span className="block text-[11px] text-[#9298A2] font-normal">
                {formatIstTimestamp(selectedPosition.timestamp)}
              </span>
            </dd>
          </div>

          <div>
            <dt className="text-[#6B7280]">{t('tracking.details.source')}</dt>
            <dd className="mt-0.5 font-semibold text-[#202124]">
              {selectedPosition.source === 'demo-simulator'
                ? 'Demo Simulator (Not Real GPS)'
                : selectedPosition.source === 'authorised-driver-device'
                  ? 'Driver Smartphone Live GPS (RTDB)'
                  : selectedPosition.source}
            </dd>
          </div>

          <div>
            <dt className="text-[#6B7280]">{t('tracking.details.nextStop')}</dt>
            <dd className="mt-0.5 font-semibold text-[#202124]">
              {selectedNextStop ? (
                <Link to={`/stops/${selectedNextStop.id}`} className="text-[#D92332] hover:underline">
                  {getLocalizedStopName(selectedNextStop, lang)}
                </Link>
              ) : (
                t('tracking.details.notAvailable')
              )}
            </dd>
          </div>

          <div>
            <dt className="text-[#6B7280]">{t('tracking.details.speed')}</dt>
            <dd className="mt-0.5 font-mono-tabular text-[#202124] font-semibold">
              {selectedPosition.speedKmh !== undefined
                ? `${selectedPosition.speedKmh} km/h`
                : t('tracking.details.notAvailable')}
            </dd>
          </div>

          <div>
            <dt className="text-[#6B7280]">{t('tracking.details.direction')}</dt>
            <dd className="mt-0.5 font-mono-tabular text-[#202124] font-semibold">
              {selectedPosition.bearing !== undefined
                ? formatCompassDirection(selectedPosition.bearing)
                : t('tracking.details.notAvailable')}
            </dd>
          </div>
        </dl>

        {upcomingStops.length > 0 && (
          <div className="border-t border-[#E9E9EC] pt-3 space-y-2">
            <h3 className="text-xs font-bold text-[#6B7280] uppercase tracking-wide">
              {t('tracking.upcomingStops')}
            </h3>
            <ul className="relative pl-5 space-y-1.5 before:content-[''] before:absolute before:left-[6px] before:top-2 before:bottom-2 before:w-[2px] before:bg-[#D92332]">
              {upcomingStops.map((st, idx) => (
                <li key={st.id} className="relative text-xs">
                  <span
                    aria-hidden="true"
                    className={`absolute -left-5 top-1 w-2.5 h-2.5 rounded-full border-2 border-[#D92332] ${
                      idx === 0 ? 'bg-[#D92332]' : 'bg-white'
                    }`}
                  />
                  <Link
                    to={`/stops/${st.id}`}
                    className="font-semibold text-[#202124] hover:text-[#D92332]"
                  >
                    {getLocalizedStopName(st, lang)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  };

  return (
    <PageContainer className="py-5 space-y-4 sm:space-y-5">
      <PageHeader
        title={t('tracking.title')}
        subtitle={t('tracking.subtitle')}
        badge={<DataSourceTag status={providerStatus.mode === 'official' ? 'verified' : 'demo'} />}
        actions={
          providerStatus.mode === 'demo' && isOnline ? (
            <button
              type="button"
              onClick={toggleDemoPaused}
              className="inline-flex items-center gap-2 rounded-[12px] border border-[#E9E9EC] bg-white px-3.5 py-2 text-xs font-semibold text-[#202124] hover:border-[#D92332] hover:text-[#D92332] transition-colors min-h-[40px]"
            >
              {demoPaused ? (
                <>
                  <Play className="w-3.5 h-3.5 text-[#D92332]" aria-hidden="true" />
                  {t('tracking.resumeDemo')}
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5 text-[#D92332]" aria-hidden="true" />
                  {t('tracking.pauseDemo')}
                </>
              )}
            </button>
          ) : null
        }
      />

      {!isOnline && (
        <div
          role="alert"
          className="rounded-[16px] border border-[#FDE68A] bg-[#FFFBEB] p-4 flex items-start gap-3 text-sm text-[#92400E]"
        >
          <WifiOff className="w-5 h-5 text-[#D99022] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-bold">{t('tracking.status.offlineUnavailable')}</p>
            <p className="text-xs mt-0.5">{t('tracking.offlineWarning')}</p>
          </div>
        </div>
      )}

      {/* Driver Smartphone Live GPS Transmitter (Replaces Built-in IoT Device) */}
      <DriverPhoneBeaconCard
        buses={buses}
        routes={routes}
        stopsById={stopsById}
        onSelectBus={(busId) => handleSelectBus(busId, false)}
      />

      {/* Search Bus / Route + Filter Pills */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <label htmlFor="track-bus-search" className="sr-only">
            {t('tracking.searchPlaceholder')}
          </label>
          <Search
            className="w-4 h-4 text-[#9298A2] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="track-bus-search"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('tracking.searchPlaceholder')}
            className="w-full min-h-[44px] rounded-[12px] border border-[#E9E9EC] bg-white pl-10 pr-9 py-2 text-sm text-[#202124] placeholder:text-[#9298A2] focus:border-[#D92332] focus:ring-2 focus:ring-[#FFF0F1]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label={t('common.clear')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-[#9298A2] hover:text-[#202124]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div
          role="group"
          aria-label="Filter tracked buses by route"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 sm:pb-0"
        >
          <button
            type="button"
            onClick={() => handleFilterChange('all')}
            className={`px-3.5 py-2 rounded-[10px] text-xs font-semibold whitespace-nowrap shrink-0 transition-colors min-h-[38px] border ${
              selectedRouteFilter === 'all'
                ? 'bg-[#D92332] text-white border-[#D92332]'
                : 'bg-white text-[#6B7280] border-[#E9E9EC] hover:border-[#D92332]/50 hover:text-[#202124]'
            }`}
          >
            {t('tracking.filterAllRoutes')}
          </button>
          {routes
            .filter((r) => r.operatingStatus === 'active')
            .map((route) => {
              const active = selectedRouteFilter === route.id;
              return (
                <button
                  key={route.id}
                  type="button"
                  onClick={() => handleFilterChange(route.id)}
                  className={`px-3.5 py-2 rounded-[10px] text-xs font-semibold whitespace-nowrap shrink-0 transition-colors min-h-[38px] border ${
                    active
                      ? 'bg-[#D92332] text-white border-[#D92332]'
                      : 'bg-white text-[#6B7280] border-[#E9E9EC] hover:border-[#D92332]/50 hover:text-[#202124]'
                  }`}
                >
                  <span className="font-mono-tabular">{route.routeNumber}</span>
                </button>
              );
            })}
        </div>
      </div>

      {/* Main Responsive Split: Map-first + Desktop Right Panel / Mobile Sheet */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 space-y-3">
          <MapView
            stops={stops.filter((s) => s.active)}
            buses={buses}
            positions={isOnline ? filteredPositions : []}
            polylines={mapPolylines}
            selectedBusId={selectedPosition?.busId ?? null}
            onSelectBus={(busId) => handleSelectBus(busId, true)}
            providerId={settings.mapProvider}
            freshnessThresholds={settings.freshnessThresholds}
            isOnline={isOnline}
            language={lang}
            heightClass="h-[390px] sm:h-[470px] lg:h-[580px]"
            ariaLabel="KMT Saarthi live bus tracking map"
          />

          {/* Mobile Selected Bus Quick Summary Card (triggers BottomSheet on tap) */}
          {selectedPosition && selectedBus && selectedFreshness && (
            <button
              type="button"
              onClick={() => setMobileSheetOpen(true)}
              className="lg:hidden w-full text-left rounded-[18px] border border-[#E9E9EC] bg-white p-4 shadow-sm flex items-center justify-between gap-3 hover:border-[#D92332]/50"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  {selectedRoute && (
                    <span className="font-mono-tabular text-xs font-bold bg-[#D92332] text-white px-2 py-0.5 rounded-md">
                      {selectedRoute.routeNumber}
                    </span>
                  )}
                  <span className="text-sm font-bold text-[#202124] truncate">
                    {selectedBus.displayName}
                  </span>
                </div>
                <p className="text-xs text-[#6B7280] flex items-center gap-2">
                  <Clock className="w-3.5 h-3.5 text-[#9298A2]" aria-hidden="true" />
                  <span>{formatRelativeAge(selectedFreshness.ageSeconds)}</span>
                  <TrackingStateTag state={selectedFreshness.state} />
                </p>
              </div>
              <ChevronUp className="w-5 h-5 text-[#D92332] shrink-0" aria-hidden="true" />
            </button>
          )}

          {/* Explicit Accessible Map Legend */}
          <div className="rounded-[16px] border border-[#E9E9EC] bg-white px-4 py-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#6B7280]">
            <span className="font-bold text-[#202124]">{t('tracking.legendTitle')}:</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="px-2 py-0.5 rounded-full bg-[#218653] text-white font-bold text-[10px]">
                LIVE
              </span>
              {t('tracking.status.live')} (≤{settings.freshnessThresholds.freshSeconds}s)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="px-2 py-0.5 rounded-full bg-[#D99022] text-white font-bold text-[10px]">
                DEMO
              </span>
              {t('tracking.status.demo')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="px-2 py-0.5 rounded-full bg-[#D99022] text-white font-bold text-[10px]">
                DELAY
              </span>
              {t('tracking.status.delayed')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="px-2 py-0.5 rounded-full bg-[#6B7280] text-white font-bold text-[10px]">
                STALE
              </span>
              {t('tracking.status.stale')} (&gt;{settings.freshnessThresholds.delayedSeconds}s)
            </span>
          </div>
        </div>

        {/* Desktop Right Panel: Selected Bus Details + Active Vehicle List */}
        <div className="lg:col-span-4 space-y-4">
          <section
            aria-label="Selected bus details"
            className="hidden lg:block rounded-[18px] border border-[#E9E9EC] bg-white p-5 shadow-[0_1px_3px_rgba(32,33,36,0.04)]"
          >
            {renderBusDetailContent()}
          </section>

          <section
            aria-label={t('tracking.busListTitle')}
            className="rounded-[18px] border border-[#E9E9EC] bg-white overflow-hidden shadow-[0_1px_3px_rgba(32,33,36,0.04)]"
          >
            <div className="px-4 py-3.5 border-b border-[#E9E9EC] flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#202124]">
                {t('tracking.busListTitle')} ({filteredPositions.length})
              </h2>
            </div>

            {filteredPositions.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title={t('tracking.freshness.unavailable')}
                  description={providerStatus.message}
                />
              </div>
            ) : (
              <ul className="divide-y divide-[#E9E9EC] max-h-[340px] overflow-y-auto">
                {filteredPositions.map((pos) => {
                  const bus = busMap.get(pos.busId);
                  const route = pos.routeId ? routesById.get(pos.routeId) : null;
                  const fresh = evaluatePositionFreshness(
                    pos,
                    settings.freshnessThresholds,
                    nowMs,
                    isOnline
                  );
                  const isSelected = pos.busId === selectedPosition?.busId;
                  return (
                    <li key={pos.busId}>
                      <button
                        type="button"
                        onClick={() => handleSelectBus(pos.busId, true)}
                        className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition-colors min-h-[58px] ${
                          isSelected ? 'bg-[#FFF0F1]' : 'hover:bg-[#FAFAFA]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="w-7 h-7 rounded-lg bg-[#FFF0F1] text-[#D92332] flex items-center justify-center shrink-0">
                              <BusIcon className="w-4 h-4" aria-hidden="true" />
                            </span>
                            <span className="text-sm font-bold text-[#202124] truncate">
                              {bus?.displayName || pos.busId}
                            </span>
                          </div>
                          <p className="text-xs text-[#6B7280] mt-0.5 pl-9 truncate">
                            {route ? route.routeNumber : 'Unassigned'} · {formatRelativeAge(fresh.ageSeconds)}
                          </p>
                        </div>
                        <TrackingStateTag state={fresh.state} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>

      {/* Mobile Bus Details BottomSheet */}
      <BottomSheet
        open={mobileSheetOpen}
        onClose={() => setMobileSheetOpen(false)}
        title={selectedBus?.displayName || t('tracking.busListTitle')}
      >
        {renderBusDetailContent()}
      </BottomSheet>
    </PageContainer>
  );
};
