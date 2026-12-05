import React, {useMemo, useState} from 'react';
import {Link, useNavigate} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {motion, useReducedMotion} from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpDown,
  Bell,
  ChevronRight,
  LocateFixed,
  MapPin,
  Navigation,
  Route as RouteIcon,
} from 'lucide-react';
import {useTransit} from '../../context/TransitContext';
import {useGeolocation} from '../../hooks/useGeolocation';
import {StopAutocomplete} from '../../components/planner/StopAutocomplete';
import {DataSourceTag} from '../../components/common/CommonComponents';
import {BusStopCard} from '../../components/transit/TransitCards';
import {PageContainer} from '../../components/layout/PageContainer';
import {isAlertCurrentlyActive} from '../../lib/time';
import {getLocalizedAlertTitle, getLocalizedStopName} from '../../lib/localized';
import {formatDistance, haversineDistanceKm} from '../../lib/geo';
import type {LanguageCode} from '../../models/types';

export const HomePage: React.FC = () => {
  const {t, i18n} = useTranslation();
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();
  const lang = ((i18n.language || 'en').slice(0, 2) as LanguageCode) || 'en';
  const {stops, routes, alerts, settings, stopsById} = useTransit();
  const {status: geoStatus, coords, requestLocation} = useGeolocation();

  const [fromStopId, setFromStopId] = useState('');
  const [toStopId, setToStopId] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const activeAlerts = useMemo(
    () => alerts.filter((a) => isAlertCurrentlyActive(a)),
    [alerts]
  );

  const nearestStopMatch = useMemo(() => {
    if (!coords) return null;
    const activeStops = stops.filter((s) => s.active);
    if (activeStops.length === 0) return null;
    let best = activeStops[0];
    let bestDist = haversineDistanceKm(
      coords.latitude,
      coords.longitude,
      best.latitude,
      best.longitude
    );
    for (let i = 1; i < activeStops.length; i++) {
      const candidate = activeStops[i];
      const d = haversineDistanceKm(
        coords.latitude,
        coords.longitude,
        candidate.latitude,
        candidate.longitude
      );
      if (d < bestDist) {
        best = candidate;
        bestDist = d;
      }
    }
    return {stop: best, distanceKm: bestDist};
  }, [coords, stops]);

  // Quick journey suggestions: show demo quick routes ONLY when demoModeEnabled is true;
  // in production mode, derive suggestions strictly from verified active routes.
  const quickJourneySuggestions = useMemo(() => {
    if (settings.demoModeEnabled) {
      const hasDemo01 = stopsById.has('DEMO-STOP-01');
      const hasDemo05 = stopsById.has('DEMO-STOP-05');
      const hasDemo10 = stopsById.has('DEMO-STOP-10');
      const demoSuggestions: Array<{label: string; fromId: string; toId: string}> = [];
      if (hasDemo01 && hasDemo05) {
        demoSuggestions.push({
          label: 'CBS → Rankala',
          fromId: 'DEMO-STOP-01',
          toId: 'DEMO-STOP-05',
        });
      }
      if (hasDemo01 && hasDemo10) {
        demoSuggestions.push({
          label: 'CBS → Kalamba (1 transfer)',
          fromId: 'DEMO-STOP-01',
          toId: 'DEMO-STOP-10',
        });
      }
      return demoSuggestions;
    }

    const verifiedRoutes = routes
      .filter((r) => r.operatingStatus === 'active' && r.verificationStatus === 'verified')
      .slice(0, 2);

    return verifiedRoutes
      .map((r) => {
        const origin = stopsById.get(r.originStopId);
        const dest = stopsById.get(r.destinationStopId);
        if (!origin || !dest) return null;
        return {
          label: `${getLocalizedStopName(origin, lang)} → ${getLocalizedStopName(dest, lang)}`,
          fromId: origin.id,
          toId: dest.id,
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item));
  }, [settings.demoModeEnabled, routes, stopsById, lang]);

  const handleUseNearestAsOrigin = () => {
    if (nearestStopMatch) {
      setFromStopId(nearestStopMatch.stop.id);
      setFormError(null);
      return;
    }
    requestLocation();
  };

  const handleSwap = () => {
    setFromStopId(toStopId);
    setToStopId(fromStopId);
    setFormError(null);
  };

  const handleFindBuses = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromStopId || !toStopId) {
      setFormError(t('planner.errors.selectBoth'));
      return;
    }
    if (fromStopId === toStopId) {
      setFormError(t('planner.errors.sameStop'));
      return;
    }
    setFormError(null);
    navigate(`/plan?from=${encodeURIComponent(fromStopId)}&to=${encodeURIComponent(toStopId)}`);
  };

  const featuredAlert = activeAlerts[0] ?? null;

  return (
    <PageContainer className="py-4 sm:py-7 space-y-5 sm:space-y-6 max-w-4xl">
      {/* A. Welcome and Location */}
      <section
        aria-label="Welcome and location"
        data-testid="home-welcome-section"
        className="space-y-1.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B7280]">
            <MapPin className="w-3.5 h-3.5 text-[#D92332]" aria-hidden="true" />
            {t('common.kolhapurLocation')}
          </span>
          {settings.demoModeEnabled && <DataSourceTag status="demo" />}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#202124]">
            {t('home.greeting')}{' '}
            <span className="text-base sm:text-lg font-medium text-[#6B7280]">
              · {t('home.greetingSub')}
            </span>
          </h1>
        </div>
        <p className="text-xs sm:text-sm text-[#6B7280]">{t('home.heroSubtitle')}</p>
      </section>

      {/* B. Dominant Journey Search */}
      <section aria-label="Journey search" data-testid="home-journey-search">
        <form
          onSubmit={handleFindBuses}
          className="rounded-[20px] border border-[#E9E9EC] bg-white p-4 sm:p-6 shadow-[0_4px_16px_rgba(32,33,36,0.05)] space-y-4"
          aria-label="Quick journey search"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base sm:text-lg font-bold text-[#202124]">
              {t('home.heroTitle')}
            </h2>
            <button
              type="button"
              onClick={handleUseNearestAsOrigin}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#E9E9EC] bg-[#FAFAFA] px-3 py-1.5 text-xs font-semibold text-[#202124] hover:border-[#D92332] hover:text-[#D92332] transition-colors min-h-[36px]"
            >
              <LocateFixed className="w-3.5 h-3.5 text-[#D92332]" aria-hidden="true" />
              <span>
                {nearestStopMatch
                  ? getLocalizedStopName(nearestStopMatch.stop, lang)
                  : t('home.useCurrentLocation')}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-[1fr_auto] gap-2.5 sm:gap-3 items-center">
            <div className="space-y-3 min-w-0">
              <StopAutocomplete
                label={t('home.fromLabel')}
                placeholder={t('home.fromPlaceholder')}
                stops={stops}
                selectedStopId={fromStopId}
                onSelectStop={(id) => {
                  setFromStopId(id);
                  setFormError(null);
                }}
                language={lang}
                excludeStopId={toStopId}
                variant="origin"
              />

              <StopAutocomplete
                label={t('home.toLabel')}
                placeholder={t('home.toPlaceholder')}
                stops={stops}
                selectedStopId={toStopId}
                onSelectStop={(id) => {
                  setToStopId(id);
                  setFormError(null);
                }}
                language={lang}
                excludeStopId={fromStopId}
                variant="destination"
              />
            </div>

            <div className="pt-5">
              <button
                type="button"
                onClick={handleSwap}
                aria-label={t('common.swap')}
                className="w-11 h-11 rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] hover:bg-[#FFF0F1] hover:border-[#D92332]/40 text-[#202124] hover:text-[#D92332] flex items-center justify-center transition-colors"
              >
                <ArrowUpDown className="w-4 h-4" />
              </button>
            </div>
          </div>

          {formError && (
            <p role="alert" className="text-xs font-semibold text-[#D92D3A]">
              {formError}
            </p>
          )}

          <motion.button
            type="submit"
            data-testid="home-find-buses-btn"
            whileHover={prefersReducedMotion ? undefined : {scale: 1.015}}
            whileTap={prefersReducedMotion ? undefined : {scale: 0.975}}
            transition={{duration: 0.15}}
            className="w-full inline-flex items-center justify-center gap-2 rounded-[14px] bg-[#D92332] px-6 py-3.5 text-sm sm:text-base font-bold text-white hover:bg-[#B91F2C] transition-colors min-h-[48px] shadow-xs"
          >
            <span>{t('home.findBuses')}</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </motion.button>

          {quickJourneySuggestions.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6B7280] pt-0.5">
              <span>{t('home.quickRoutesLabel')}</span>
              {quickJourneySuggestions.map((item, idx) => (
                <React.Fragment key={`${item.fromId}-${item.toId}`}>
                  {idx > 0 && <span aria-hidden="true">·</span>}
                  <button
                    type="button"
                    onClick={() => {
                      setFromStopId(item.fromId);
                      setToStopId(item.toId);
                      setFormError(null);
                    }}
                    className="font-semibold text-[#D92332] hover:underline"
                  >
                    {item.label}
                  </button>
                </React.Fragment>
              ))}
            </div>
          )}
        </form>
      </section>

      {/* C. Nearby Bus Stop & D. Active Service Alerts */}
      <div
        className={`grid grid-cols-1 ${
          featuredAlert ? 'lg:grid-cols-12' : ''
        } gap-4 sm:gap-5 items-stretch`}
      >
        {/* C. Nearby Bus Stop */}
        <section
          aria-labelledby="nearby-stop-heading"
          data-testid="home-nearby-stop-section"
          className={featuredAlert ? 'lg:col-span-6 space-y-2.5' : 'space-y-2.5'}
        >
          <div className="flex items-center justify-between gap-2">
            <h2
              id="nearby-stop-heading"
              className="text-sm sm:text-base font-bold text-[#202124] flex items-center gap-2"
            >
              <MapPin className="w-4 h-4 text-[#D92332]" aria-hidden="true" />
              {t('home.nearbyTitle')}
            </h2>
            <Link to="/stops" className="text-xs font-semibold text-[#D92332] hover:underline">
              {t('nav.stops')}
            </Link>
          </div>

          {nearestStopMatch ? (
            <BusStopCard
              stop={nearestStopMatch.stop}
              language={lang}
              distanceLabel={`~${formatDistance(nearestStopMatch.distanceKm)}`}
            />
          ) : (
            <div className="rounded-[18px] border border-[#E9E9EC] bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-sm font-bold text-[#202124]">
                  {geoStatus === 'denied'
                    ? t('stops.nearbyDenied')
                    : t('home.nearbyEnablePrompt')}
                </p>
                <p className="text-xs text-[#6B7280]">{t('stops.nearbyExplanation')}</p>
              </div>
              <button
                type="button"
                onClick={requestLocation}
                disabled={geoStatus === 'requesting'}
                className="inline-flex items-center justify-center gap-1.5 rounded-[12px] bg-[#FFF0F1] border border-[#FECDD3] px-3.5 py-2 text-xs font-bold text-[#D92332] hover:bg-[#D92332] hover:text-white transition-colors shrink-0 min-h-[40px]"
              >
                <LocateFixed className="w-4 h-4" aria-hidden="true" />
                {t('home.nearbyFindCta')}
              </button>
            </div>
          )}
        </section>

        {/* D. Active Service Alerts (Rendered ONLY when active notices exist) */}
        {featuredAlert && (
          <section
            aria-labelledby="active-alerts-heading"
            data-testid="home-active-alerts-section"
            className="lg:col-span-6 space-y-2.5 flex flex-col"
          >
            <div className="flex items-center justify-between gap-2">
              <h2
                id="active-alerts-heading"
                className="text-sm sm:text-base font-bold text-[#202124] flex items-center gap-2"
              >
                <Bell className="w-4 h-4 text-[#D92332]" aria-hidden="true" />
                {t('home.activeNotices')}
              </h2>
              <Link to="/alerts" className="text-xs font-semibold text-[#D92332] hover:underline">
                {t('home.viewAllAlerts')}
              </Link>
            </div>

            <Link
              to="/alerts"
              className="flex-1 flex items-center justify-between gap-3 rounded-[18px] border border-[#FECDD3] bg-[#FFF0F1]/80 p-4 hover:border-[#D92332] transition-colors"
            >
              <div className="flex items-start gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-[#D92332] text-white flex items-center justify-center shrink-0 mt-0.5">
                  <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center rounded-md bg-white/90 border border-[#FECDD3] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#D92332]">
                      {t(`alerts.severity.${featuredAlert.severity}`)}
                    </span>
                    {activeAlerts.length > 1 && (
                      <span className="text-[11px] font-semibold text-[#6B7280]">
                        +{activeAlerts.length - 1} more
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-bold text-[#202124] line-clamp-1">
                    {getLocalizedAlertTitle(featuredAlert, lang)}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#D92332] shrink-0" aria-hidden="true" />
            </Link>
          </section>
        )}
      </div>

      {/* E. Compact Secondary Shortcuts (Browse Routes & Track Buses) */}
      <section
        aria-label={t('home.shortcutsTitle')}
        data-testid="home-compact-shortcuts"
        className="pt-1"
      >
        <div className="grid grid-cols-2 gap-3">
          <Link
            to="/routes"
            data-testid="home-shortcut-routes"
            className="group flex items-center justify-between gap-2.5 rounded-[14px] border border-[#E9E9EC] bg-white px-4 py-3 text-xs sm:text-sm font-semibold text-[#202124] hover:border-[#D92332]/50 hover:bg-[#FFF0F1]/40 transition-colors min-h-[46px]"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <RouteIcon
                className="w-4 h-4 text-[#D92332] shrink-0"
                aria-hidden="true"
              />
              <span className="truncate group-hover:text-[#D92332] transition-colors">
                {t('home.browseRoutesShortcut')}
              </span>
            </span>
            <ChevronRight
              className="w-4 h-4 text-[#9298A2] group-hover:text-[#D92332] shrink-0 transition-colors"
              aria-hidden="true"
            />
          </Link>

          <Link
            to="/track"
            data-testid="home-shortcut-track"
            className="group flex items-center justify-between gap-2.5 rounded-[14px] border border-[#E9E9EC] bg-white px-4 py-3 text-xs sm:text-sm font-semibold text-[#202124] hover:border-[#D92332]/50 hover:bg-[#FFF0F1]/40 transition-colors min-h-[46px]"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Navigation
                className="w-4 h-4 text-[#D92332] shrink-0"
                aria-hidden="true"
              />
              <span className="truncate group-hover:text-[#D92332] transition-colors">
                {t('home.trackBusesShortcut')}
              </span>
            </span>
            <ChevronRight
              className="w-4 h-4 text-[#9298A2] group-hover:text-[#D92332] shrink-0 transition-colors"
              aria-hidden="true"
            />
          </Link>
        </div>
      </section>
    </PageContainer>
  );
};
