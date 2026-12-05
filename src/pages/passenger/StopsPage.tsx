import React, {useMemo, useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {List, LocateFixed, Map as MapIcon, Search, X} from 'lucide-react';
import {useTransit} from '../../context/TransitContext';
import {useGeolocation} from '../../hooks/useGeolocation';
import {EmptyState, SkeletonLoader} from '../../components/common/CommonComponents';
import {BusStopCard} from '../../components/transit/TransitCards';
import {PageContainer, PageHeader} from '../../components/layout/PageContainer';
import {MapView} from '../../components/map/MapView';
import {searchStops} from '../../lib/localized';
import {formatDistance, haversineDistanceKm} from '../../lib/geo';
import type {LanguageCode, Stop} from '../../models/types';

export const StopsPage: React.FC = () => {
  const {t, i18n} = useTranslation();
  const navigate = useNavigate();
  const lang = ((i18n.language || 'en').slice(0, 2) as LanguageCode) || 'en';
  const {stops, settings, isLoading, isOnline} = useTransit();

  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [showLocationPromptInfo, setShowLocationPromptInfo] = useState(false);

  const {status: geoStatus, coords, requestLocation, clearLocation} = useGeolocation();

  const displayedStops = useMemo(() => {
    const matched = searchStops(stops, query, true);
    if (!coords) {
      return matched.map((stop) => ({stop, distanceKm: null as number | null}));
    }
    return matched
      .map((stop) => ({
        stop,
        distanceKm: haversineDistanceKm(
          coords.latitude,
          coords.longitude,
          stop.latitude,
          stop.longitude
        ),
      }))
      .sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
  }, [stops, query, coords]);

  const handleNearbyClick = () => {
    if (coords) {
      clearLocation();
      setShowLocationPromptInfo(false);
      return;
    }
    setShowLocationPromptInfo(true);
    requestLocation();
  };

  return (
    <PageContainer className="py-5 sm:py-7 space-y-5">
      <PageHeader
        title={t('stops.title')}
        subtitle={t('stops.subtitle')}
        actions={
          <div
            role="group"
            aria-label="Stops display mode"
            className="inline-flex rounded-[12px] bg-[#F4F5F7] p-1 border border-[#E9E9EC]"
          >
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[9px] text-xs font-semibold transition-colors min-h-[36px] ${
                viewMode === 'map'
                  ? 'bg-[#D92332] text-white shadow-xs'
                  : 'text-[#6B7280] hover:text-[#202124]'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" aria-hidden="true" />
              {t('stops.mapView')}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[9px] text-xs font-semibold transition-colors min-h-[36px] ${
                viewMode === 'list'
                  ? 'bg-[#D92332] text-white shadow-xs'
                  : 'text-[#6B7280] hover:text-[#202124]'
              }`}
            >
              <List className="w-3.5 h-3.5" aria-hidden="true" />
              {t('stops.listView')}
            </button>
          </div>
        }
      />

      {/* Search + Opt-in Nearby Action */}
      <div className="rounded-[18px] border border-[#E9E9EC] bg-white p-4 space-y-3 shadow-[0_1px_3px_rgba(32,33,36,0.04)]">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <label htmlFor="stop-search-input" className="sr-only">
              {t('stops.searchPlaceholder')}
            </label>
            <Search
              className="w-4 h-4 text-[#9298A2] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="stop-search-input"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('stops.searchPlaceholder')}
              className="w-full min-h-[46px] rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white pl-10 pr-9 py-2 text-sm text-[#202124] placeholder:text-[#9298A2] focus:border-[#D92332] focus:ring-2 focus:ring-[#FFF0F1]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label={t('common.clear')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-[#9298A2] hover:text-[#202124]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleNearbyClick}
            disabled={geoStatus === 'requesting'}
            className="inline-flex items-center justify-center gap-2 rounded-[12px] border border-[#E9E9EC] bg-white px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#202124] hover:border-[#D92332] hover:text-[#D92332] transition-colors min-h-[46px] whitespace-nowrap shrink-0"
          >
            <LocateFixed className="w-4 h-4 text-[#D92332]" aria-hidden="true" />
            {coords ? t('stops.clearLocation') : t('stops.nearbyButton')}
          </button>
        </div>

        <p className="text-xs text-[#6B7280]">{t('stops.nearbyExplanation')}</p>

        {geoStatus === 'denied' && (
          <p
            role="status"
            className="text-xs font-medium text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-xl px-3.5 py-2"
          >
            {t('stops.nearbyDenied')}
          </p>
        )}
        {geoStatus === 'unavailable' && (
          <p
            role="status"
            className="text-xs font-medium text-[#6B7280] bg-[#F4F5F7] border border-[#E9E9EC] rounded-xl px-3.5 py-2"
          >
            {t('stops.nearbyUnavailable')}
          </p>
        )}
        {showLocationPromptInfo && geoStatus === 'granted' && coords && (
          <p
            role="status"
            className="text-xs font-medium text-[#218653] bg-[#ECFDF5] border border-[#BBF7D0] rounded-xl px-3.5 py-2"
          >
            Sorted by straight-line distance from your current browser location (not stored).
          </p>
        )}
      </div>

      {/* Results */}
      {isLoading && stops.length === 0 ? (
        <SkeletonLoader variant="stops" />
      ) : displayedStops.length === 0 ? (
        <EmptyState
          title={t('common.noResults')}
          description="Try searching with English, Marathi (Devanagari), Hindi, or stop ID (e.g. DEMO-STOP-01)."
          action={
            <button
              type="button"
              onClick={() => setQuery('')}
              className="rounded-[12px] border border-[#E9E9EC] bg-white px-4 py-2 text-xs font-semibold text-[#202124] hover:border-[#D92332] hover:text-[#D92332]"
            >
              {t('common.clear')}
            </button>
          }
        />
      ) : viewMode === 'map' ? (
        <MapView
          stops={displayedStops.map((d) => d.stop)}
          onSelectStop={(stopId) => navigate(`/stops/${stopId}`)}
          providerId={settings.mapProvider}
          isOnline={isOnline}
          language={lang}
          heightClass="h-[460px] md:h-[560px]"
          ariaLabel="Bus stops explorer map"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {displayedStops.map(
            ({stop, distanceKm}: {stop: Stop; distanceKm: number | null}, index) => (
              <BusStopCard
                key={stop.id}
                stop={stop}
                language={lang}
                distanceLabel={distanceKm !== null ? `~${formatDistance(distanceKm)}` : null}
                highlighted={Boolean(coords && index === 0)}
              />
            )
          )}
        </div>
      )}
    </PageContainer>
  );
};
