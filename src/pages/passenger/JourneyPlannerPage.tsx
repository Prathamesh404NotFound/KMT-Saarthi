import React, {useEffect, useMemo, useState} from 'react';
import {Link, useSearchParams} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {motion, useReducedMotion} from 'motion/react';
import {ArrowUpDown, Clock, Search} from 'lucide-react';
import {useTransit} from '../../context/TransitContext';
import {StopAutocomplete} from '../../components/planner/StopAutocomplete';
import {DataSourceTag, EmptyState, SkeletonLoader} from '../../components/common/CommonComponents';
import {JourneyCard} from '../../components/transit/TransitCards';
import {PageContainer, PageHeader} from '../../components/layout/PageContainer';
import {MapView, type MapPolylineSegment} from '../../components/map/MapView';
import {planJourneys, type JourneySearchResult} from '../../services/transit/JourneyPlannerService';
import {
  formatDurationMinutes,
  formatLocalTimeDisplay,
  formatMinutesToLocalTime,
  getCurrentKolhapurDayType,
  getCurrentKolhapurMinutes,
  parseLocalTimeToMinutes,
} from '../../lib/time';
import {getLocalizedRouteName, getLocalizedStopName} from '../../lib/localized';
import type {LanguageCode, ServiceDayType} from '../../models/types';

export const JourneyPlannerPage: React.FC = () => {
  const {t, i18n} = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const prefersReducedMotion = useReducedMotion();
  const lang = ((i18n.language || 'en').slice(0, 2) as LanguageCode) || 'en';

  const {routes, stops, schedules, settings, isLoading, isOnline, stopsById, routesById} =
    useTransit();

  const [originId, setOriginId] = useState(searchParams.get('from') || '');
  const [destId, setDestId] = useState(searchParams.get('to') || '');
  const [departureTime, setDepartureTime] = useState(() =>
    formatMinutesToLocalTime(getCurrentKolhapurMinutes())
  );
  const [dayType, setDayType] = useState<ServiceDayType>(() => getCurrentKolhapurDayType());
  const [validationError, setValidationError] = useState<string | null>(null);
  const [result, setResult] = useState<JourneySearchResult | null>(null);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);

  const runSearch = (from: string, to: string, depTime: string, day: ServiceDayType) => {
    if (!from || !to) {
      setValidationError(t('planner.errors.selectBoth'));
      setResult(null);
      return;
    }
    const mins = parseLocalTimeToMinutes(depTime) ?? 480;
    setValidationError(null);
    const computed = planJourneys(routes, stops, schedules, {
      originStopId: from,
      destinationStopId: to,
      departureMinutes: mins,
      serviceDayType: day,
      transferBufferMinutes: settings.transferBufferMinutes,
    });
    setResult(computed);
    setSelectedOptionId(computed.options[0]?.id ?? null);
  };

  useEffect(() => {
    const qFrom = searchParams.get('from');
    const qTo = searchParams.get('to');
    if (qFrom && qTo && stops.length > 0) {
      setOriginId(qFrom);
      setDestId(qTo);
      runSearch(qFrom, qTo, departureTime, dayType);
    }
  }, [searchParams, routes.length, stops.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!originId || !destId) {
      setValidationError(t('planner.errors.selectBoth'));
      setResult(null);
      return;
    }
    setSearchParams({from: originId, to: destId}, {replace: true});
    runSearch(originId, destId, departureTime, dayType);
  };

  const handleSwap = () => {
    setOriginId(destId);
    setDestId(originId);
    setValidationError(null);
  };

  const selectedOption = useMemo(
    () => result?.options.find((o) => o.id === selectedOptionId) ?? null,
    [result, selectedOptionId]
  );

  const {journeyPolylines, journeyStops} = useMemo(() => {
    if (!selectedOption) return {journeyPolylines: [] as MapPolylineSegment[], journeyStops: []};
    const polys: MapPolylineSegment[] = [];
    const stopSet = new Map<string, NonNullable<ReturnType<typeof stopsById.get>>>();
    const colors = ['#D92332', '#202124'];

    selectedOption.legs.forEach((leg, idx) => {
      const ids = [leg.boardStopId, ...leg.intermediateStopIds, leg.alightStopId];
      const coords: [number, number][] = [];
      for (const sid of ids) {
        const stop = stopsById.get(sid);
        if (stop) {
          stopSet.set(stop.id, stop);
          coords.push([stop.latitude, stop.longitude]);
        }
      }
      polys.push({
        id: `${leg.routeId}-${idx}`,
        color: colors[idx % colors.length],
        coordinates: coords,
      });
    });

    return {journeyPolylines: polys, journeyStops: Array.from(stopSet.values())};
  }, [selectedOption, stopsById]);

  const getStopLabel = (stopId: string) => {
    const s = stopsById.get(stopId);
    return s ? getLocalizedStopName(s, lang) : stopId;
  };

  const handleSelectOption = (optId: string) => {
    setSelectedOptionId(optId);
    const panel = document.getElementById('journey-details-panel');
    if (panel && window.innerWidth < 1024) {
      panel.scrollIntoView({behavior: 'smooth', block: 'start'});
    }
  };

  return (
    <PageContainer className="py-5 sm:py-7 space-y-6">
      <PageHeader title={t('planner.title')} subtitle={t('planner.subtitle')} />

      {/* Search Card */}
      <form
        onSubmit={handleSubmit}
        className="rounded-[22px] border border-[#E9E9EC] bg-white p-5 sm:p-6 shadow-[0_2px_10px_rgba(32,33,36,0.04)] space-y-4"
        aria-label="Journey planner form"
      >
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-3 items-end">
          <StopAutocomplete
            label={t('home.fromLabel')}
            placeholder={t('home.fromPlaceholder')}
            stops={stops}
            selectedStopId={originId}
            onSelectStop={(id) => {
              setOriginId(id);
              setValidationError(null);
            }}
            language={lang}
            excludeStopId={destId}
            variant="origin"
          />

          <div className="flex justify-center md:pb-1">
            <button
              type="button"
              onClick={handleSwap}
              aria-label={t('common.swap')}
              className="w-11 h-11 rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] hover:bg-[#FFF0F1] hover:border-[#D92332]/40 text-[#202124] hover:text-[#D92332] flex items-center justify-center transition-colors"
            >
              <ArrowUpDown className="w-4 h-4" />
            </button>
          </div>

          <StopAutocomplete
            label={t('home.toLabel')}
            placeholder={t('home.toPlaceholder')}
            stops={stops}
            selectedStopId={destId}
            onSelectStop={(id) => {
              setDestId(id);
              setValidationError(null);
            }}
            language={lang}
            excludeStopId={originId}
            variant="destination"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end pt-1">
          <div>
            <label
              htmlFor="planner-dep-time"
              className="block text-xs font-semibold text-[#6B7280] mb-1.5"
            >
              {t('planner.departureTime')}
            </label>
            <input
              id="planner-dep-time"
              type="time"
              value={departureTime}
              onChange={(e) => setDepartureTime(e.target.value)}
              className="w-full min-h-[46px] rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3.5 py-2 text-sm font-mono-tabular font-medium text-[#202124] focus:border-[#D92332]"
            />
          </div>

          <div>
            <span className="block text-xs font-semibold text-[#6B7280] mb-1.5">
              {t('planner.dayType')}
            </span>
            <div className="grid grid-cols-2 rounded-[12px] bg-[#F4F5F7] p-1 border border-[#E9E9EC]">
              {(['weekday', 'weekend'] as const).map((dt) => (
                <button
                  key={dt}
                  type="button"
                  onClick={() => setDayType(dt)}
                  className={`py-2 text-xs font-semibold rounded-[9px] transition-colors min-h-[38px] ${
                    dayType === dt
                      ? 'bg-[#D92332] text-white shadow-xs'
                      : 'text-[#6B7280] hover:text-[#202124]'
                  }`}
                >
                  {t(`planner.${dt}`)}
                </button>
              ))}
            </div>
          </div>

          <motion.button
            type="submit"
            whileHover={prefersReducedMotion ? undefined : {scale: 1.015}}
            whileTap={prefersReducedMotion ? undefined : {scale: 0.975}}
            transition={{duration: 0.15}}
            className="w-full inline-flex items-center justify-center gap-2 rounded-[14px] bg-[#D92332] px-5 py-3 text-sm font-bold text-white hover:bg-[#B91F2C] transition-colors min-h-[46px]"
          >
            <Search className="w-4 h-4" aria-hidden="true" />
            {t('planner.searchButton')}
          </motion.button>
        </div>

        {validationError && (
          <p role="alert" className="text-xs font-semibold text-[#D92D3A]">
            {validationError}
          </p>
        )}

        <p className="text-xs text-[#6B7280]">
          {t('planner.transferLimitNote', {buffer: settings.transferBufferMinutes})}
        </p>
      </form>

      {/* Loading skeleton when URL query triggers search while snapshot is loading */}
      {isLoading && stops.length === 0 && <SkeletonLoader variant="journey" />}

      {/* Empty or No-route state */}
      {result && result.status !== 'ok' && (
        <EmptyState
          title={t(result.messageKey)}
          description="Try an earlier IST departure time, switch between Weekday and Weekend, or browse the complete route directory."
          action={
            <Link
              to="/routes"
              className="rounded-[12px] border border-[#E9E9EC] bg-white px-4 py-2.5 text-xs font-semibold text-[#202124] hover:border-[#D92332] hover:text-[#D92332]"
            >
              {t('nav.routes')}
            </Link>
          }
        />
      )}

      {/* Results & Timeline */}
      {result && result.status === 'ok' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-3.5">
            <h2 className="text-sm font-bold text-[#202124]">
              {t('planner.results.found', {count: result.options.length})}
            </h2>

            {result.options.map((opt) => (
              <JourneyCard
                key={opt.id}
                option={opt}
                selected={opt.id === selectedOptionId}
                onSelect={() => handleSelectOption(opt.id)}
                getStopLabel={getStopLabel}
              />
            ))}
          </div>

          {selectedOption && (
            <div id="journey-details-panel" className="lg:col-span-7 space-y-4">
              <motion.div
                key={selectedOption.id}
                initial={prefersReducedMotion ? false : {opacity: 0, y: 6}}
                animate={{opacity: 1, y: 0}}
                transition={{duration: 0.16, ease: 'easeOut'}}
                className="rounded-[20px] border border-[#E9E9EC] bg-white p-5 sm:p-6 space-y-5 shadow-[0_1px_3px_rgba(32,33,36,0.04)]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E9E9EC] pb-3.5">
                  <div>
                    <h2 className="text-base font-bold text-[#202124]">
                      {t('planner.timelineTitle')}
                    </h2>
                    <p className="text-xs text-[#6B7280] mt-0.5">
                      {getStopLabel(selectedOption.originStopId)} →{' '}
                      {getStopLabel(selectedOption.destinationStopId)}
                    </p>
                  </div>
                  <DataSourceTag status={selectedOption.verificationStatus} />
                </div>

                <ol className="space-y-4">
                  {selectedOption.legs.map((leg, legIdx) => {
                    const routeObj = routesById.get(leg.routeId);
                    return (
                      <li key={`${leg.routeId}-${legIdx}`} className="space-y-3">
                        {legIdx > 0 && selectedOption.transferStopId && (
                          <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] px-3.5 py-2.5 text-xs text-[#92400E] flex items-center justify-between gap-2">
                            <span className="font-semibold">
                              {t('planner.transferAt', {
                                stop: getStopLabel(selectedOption.transferStopId),
                              })}
                            </span>
                            {selectedOption.transferWaitMinutes !== null && (
                              <span className="font-mono-tabular font-semibold">
                                {t('planner.transferWait', {
                                  minutes: selectedOption.transferWaitMinutes,
                                })}
                              </span>
                            )}
                          </div>
                        )}

                        <div className="rounded-[16px] border border-[#E9E9EC] bg-[#FAFAFA] p-4 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <Link
                              to={`/routes/${leg.routeId}`}
                              className="inline-flex items-center gap-2 text-sm font-bold text-[#202124] hover:text-[#D92332]"
                            >
                              <span className="font-mono-tabular bg-[#D92332] text-white text-xs px-2.5 py-0.5 rounded-md">
                                {leg.routeNumber}
                              </span>
                              <span>
                                {routeObj ? getLocalizedRouteName(routeObj, lang) : leg.routeName}
                              </span>
                            </Link>
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#6B7280] tabular-nums">
                              <Clock className="w-3.5 h-3.5 text-[#9298A2]" aria-hidden="true" />
                              {formatDurationMinutes(leg.estimatedDurationMinutes)}
                            </span>
                          </div>

                          <div className="space-y-2.5 text-xs border-t border-[#E9E9EC] pt-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[#202124]">
                                {t('planner.boardAt')}:{' '}
                                <Link
                                  to={`/stops/${leg.boardStopId}`}
                                  className="text-[#D92332] hover:underline"
                                >
                                  {getStopLabel(leg.boardStopId)}
                                </Link>
                              </span>
                              <span className="font-mono-tabular font-semibold text-[#202124]">
                                {leg.departureTime
                                  ? formatLocalTimeDisplay(leg.departureTime)
                                  : t('common.estimated')}
                              </span>
                            </div>

                            {leg.intermediateStopIds.length > 0 && (
                              <div className="pl-3.5 border-l-2 border-[#D92332]/50 space-y-1 text-[#6B7280]">
                                <p className="font-semibold text-[#6B7280]">
                                  {t('planner.intermediateStops', {
                                    count: leg.intermediateStopIds.length,
                                  })}
                                </p>
                                <p>
                                  {leg.intermediateStopIds.map((id) => getStopLabel(id)).join(' → ')}
                                </p>
                              </div>
                            )}

                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[#202124]">
                                {t('planner.alightAt')}:{' '}
                                <Link
                                  to={`/stops/${leg.alightStopId}`}
                                  className="text-[#D92332] hover:underline"
                                >
                                  {getStopLabel(leg.alightStopId)}
                                </Link>
                              </span>
                              <span className="font-mono-tabular font-semibold text-[#202124]">
                                {leg.arrivalTime
                                  ? formatLocalTimeDisplay(leg.arrivalTime)
                                  : t('common.estimated')}
                              </span>
                            </div>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ol>

                {selectedOption.notes.length > 0 && (
                  <div className="text-xs text-[#6B7280] space-y-1 border-t border-[#E9E9EC] pt-3">
                    {selectedOption.notes.map((note, idx) => (
                      <p key={idx}>{note}</p>
                    ))}
                  </div>
                )}
              </motion.div>

              <MapView
                stops={journeyStops}
                polylines={journeyPolylines}
                providerId={settings.mapProvider}
                isOnline={isOnline}
                language={lang}
                heightClass="h-[310px]"
                ariaLabel="Selected journey route map"
              />
            </div>
          )}
        </div>
      )}
    </PageContainer>
  );
};
