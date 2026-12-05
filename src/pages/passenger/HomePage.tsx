import React, {useMemo, useState} from 'react';
import {Link, useNavigate} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpDown,
  Bell,
  CalendarClock,
  ChevronRight,
  Compass,
  LocateFixed,
  MapPin,
  Megaphone,
  Navigation,
} from 'lucide-react';
import {useTransit} from '../../context/TransitContext';
import {useGeolocation} from '../../hooks/useGeolocation';
import {StopAutocomplete} from '../../components/planner/StopAutocomplete';
import {DataSourceTag, PWAInstallButton} from '../../components/common/CommonComponents';
import {BusStopCard, KolhapurHeroAccentSvg} from '../../components/transit/TransitCards';
import {PageContainer} from '../../components/layout/PageContainer';
import {isAlertCurrentlyActive} from '../../lib/time';
import {getLocalizedAlertTitle, getLocalizedStopName} from '../../lib/localized';
import {formatDistance, haversineDistanceKm} from '../../lib/geo';
import type {LanguageCode} from '../../models/types';

export const HomePage: React.FC = () => {
  const {t, i18n} = useTranslation();
  const navigate = useNavigate();
  const lang = ((i18n.language || 'en').slice(0, 2) as LanguageCode) || 'en';
  const {stops, alerts, settings} = useTransit();
  const {status: geoStatus, coords, requestLocation} = useGeolocation();

  const [fromStopId, setFromStopId] = useState('');
  const [toStopId, setToStopId] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const activeAlerts = useMemo(
    () => alerts.filter((a) => isAlertCurrentlyActive(a)).slice(0, 2),
    [alerts]
  );

  const nearestStopMatch = useMemo(() => {
    if (!coords) return null;
    const activeStops = stops.filter((s) => s.active);
    if (activeStops.length === 0) return null;
    let best = activeStops[0];
    let bestDist = haversineDistanceKm(coords.latitude, coords.longitude, best.latitude, best.longitude);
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

  const quickActions = [
    {
      to: '/track',
      title: t('home.shortcutTrackTitle'),
      desc: t('home.shortcutTrackDesc'),
      icon: Navigation,
    },
    {
      to: '/plan',
      title: t('home.shortcutPlanTitle'),
      desc: t('home.shortcutPlanDesc'),
      icon: Compass,
    },
    {
      to: '/stops',
      title: t('home.shortcutStopsTitle'),
      desc: t('home.shortcutStopsDesc'),
      icon: MapPin,
    },
    {
      to: '/routes',
      title: t('home.shortcutRoutesTitle'),
      desc: t('home.shortcutRoutesDesc'),
      icon: CalendarClock,
    },
  ];

  const featuredAlert = activeAlerts[0] ?? null;

  return (
    <PageContainer className="py-5 sm:py-8 space-y-6 sm:space-y-8">
      {/* Greeting Header + Dominant Journey Search Anchor */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-center">
        <div className="lg:col-span-5 relative overflow-hidden rounded-[22px] border border-[#E9E9EC] bg-white p-5 sm:p-7 shadow-[0_2px_10px_rgba(32,33,36,0.04)]">
          <div className="relative z-10 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B7280]">
                <MapPin className="w-3.5 h-3.5 text-[#D92332]" aria-hidden="true" />
                {t('common.kolhapurLocation')}
              </span>
              {settings.demoModeEnabled && <DataSourceTag status="demo" />}
            </div>

            <div>
              <h1 className="text-[28px] sm:text-[36px] font-bold tracking-tight text-[#202124] leading-tight">
                {t('home.greeting')}
              </h1>
              <p className="mt-1 text-sm sm:text-base font-medium text-[#6B7280]">
                {t('home.greetingSub')}
              </p>
            </div>

            <p className="text-xs sm:text-sm text-[#6B7280] leading-relaxed max-w-md">
              {t('home.heroSubtitle')}
            </p>

            <div className="pt-1 flex flex-wrap items-center gap-2.5">
              <Link
                to="/track"
                className="inline-flex items-center gap-2 rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#202124] hover:border-[#D92332] hover:text-[#D92332] transition-colors min-h-[42px]"
              >
                <Navigation className="w-4 h-4 text-[#D92332]" aria-hidden="true" />
                {t('home.shortcutTrackTitle')}
              </Link>
              <PWAInstallButton />
            </div>
          </div>

          <KolhapurHeroAccentSvg className="pointer-events-none select-none w-44 sm:w-52 ml-auto -mr-3 -mb-5 mt-2 opacity-90" />
        </div>

        {/* Dominant Journey Search Card */}
        <div className="lg:col-span-7">
          <form
            onSubmit={handleFindBuses}
            className="rounded-[22px] border border-[#E9E9EC] bg-white p-5 sm:p-6 shadow-[0_4px_16px_rgba(32,33,36,0.05)] space-y-4"
            aria-label="Quick journey search"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base sm:text-lg font-bold text-[#202124]">
                {t('home.heroTitle')}
              </h2>
              <button
                type="button"
                onClick={handleUseNearestAsOrigin}
                className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#E9E9EC] bg-[#FAFAFA] px-3 py-1.5 text-xs font-semibold text-[#202124] hover:border-[#D92332] hover:text-[#D92332] transition-colors"
              >
                <LocateFixed className="w-3.5 h-3.5 text-[#D92332]" aria-hidden="true" />
                <span>
                  {nearestStopMatch
                    ? getLocalizedStopName(nearestStopMatch.stop, lang)
                    : t('home.useCurrentLocation')}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3 items-center">
              <div className="space-y-3">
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
                  hideLabel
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
                  hideLabel
                />
              </div>

              <div className="flex justify-end sm:justify-center">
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

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 rounded-[14px] bg-[#D92332] px-6 py-3.5 text-sm sm:text-base font-bold text-white hover:bg-[#B91F2C] transition-colors min-h-[48px] shadow-xs"
            >
              <span>{t('home.findBuses')}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6B7280] pt-0.5">
              <span>Quick routes:</span>
              <button
                type="button"
                onClick={() => {
                  setFromStopId('DEMO-STOP-01');
                  setToStopId('DEMO-STOP-05');
                  setFormError(null);
                }}
                className="font-semibold text-[#D92332] hover:underline"
              >
                CBS → Rankala
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => {
                  setFromStopId('DEMO-STOP-01');
                  setToStopId('DEMO-STOP-10');
                  setFormError(null);
                }}
                className="font-semibold text-[#D92332] hover:underline"
              >
                CBS → Kalamba (1 transfer)
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* 2x2 Quick Action Grid */}
      <section aria-labelledby="shortcuts-heading" className="space-y-3">
        <h2 id="shortcuts-heading" className="text-sm font-bold text-[#6B7280] uppercase tracking-wider">
          {t('home.shortcutsTitle')}
        </h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
          {quickActions.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className="group rounded-[18px] border border-[#E9E9EC] bg-white p-4 sm:p-5 hover:border-[#D92332]/50 hover:shadow-sm transition-all flex flex-col items-center text-center sm:items-start sm:text-left gap-3"
              >
                <span className="w-11 h-11 rounded-2xl bg-[#FFF0F1] text-[#D92332] flex items-center justify-center group-hover:bg-[#D92332] group-hover:text-white transition-colors">
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </span>
                <div className="space-y-1">
                  <h3 className="text-sm sm:text-base font-bold text-[#202124] group-hover:text-[#D92332] transition-colors">
                    {item.title}
                  </h3>
                  <p className="hidden sm:block text-xs text-[#6B7280] leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Nearby Bus Stop + Highlighted Service Update Strip */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#202124] flex items-center gap-2">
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
            <div className="rounded-[18px] border border-[#E9E9EC] bg-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-sm font-bold text-[#202124]">
                  {geoStatus === 'denied' ? t('stops.nearbyDenied') : t('home.nearbyEnablePrompt')}
                </p>
                <p className="text-xs text-[#6B7280]">{t('stops.nearbyExplanation')}</p>
              </div>
              <button
                type="button"
                onClick={requestLocation}
                disabled={geoStatus === 'requesting'}
                className="inline-flex items-center justify-center gap-1.5 rounded-[12px] bg-[#FFF0F1] border border-[#FECDD3] px-4 py-2.5 text-xs font-bold text-[#D92332] hover:bg-[#D92332] hover:text-white transition-colors shrink-0 min-h-[42px]"
              >
                <LocateFixed className="w-4 h-4" aria-hidden="true" />
                {t('home.nearbyFindCta')}
              </button>
            </div>
          )}
        </div>

        {/* Highlighted Service Update Card */}
        <div className="lg:col-span-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#202124] flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#D92332]" aria-hidden="true" />
              {t('home.activeNotices')}
            </h2>
            <Link to="/alerts" className="text-xs font-semibold text-[#D92332] hover:underline">
              {t('home.viewAllAlerts')}
            </Link>
          </div>

          <Link
            to="/alerts"
            className="flex items-center justify-between gap-3 rounded-[18px] border border-[#FECDD3] bg-[#FFF0F1] p-4 sm:p-5 hover:border-[#D92332] transition-colors h-[calc(100%-2rem)]"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <span className="w-10 h-10 rounded-xl bg-[#D92332] text-white flex items-center justify-center shrink-0">
                {featuredAlert ? (
                  <AlertTriangle className="w-5 h-5" aria-hidden="true" />
                ) : (
                  <Megaphone className="w-5 h-5" aria-hidden="true" />
                )}
              </span>
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-bold text-[#B91F2C] truncate">
                  {featuredAlert
                    ? getLocalizedAlertTitle(featuredAlert, lang)
                    : t('home.serviceNormalBanner')}
                </p>
                <p className="text-xs text-[#6B7280]">
                  {activeAlerts.length > 0
                    ? `${activeAlerts.length} active notice(s) · Tap to view details`
                    : t('alerts.subtitle')}
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-[#D92332] shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {/* Mobile Concise Footer */}
      <div className="md:hidden border-t border-[#E9E9EC] pt-4 text-xs text-[#6B7280] space-y-2">
        <p className="font-medium text-[#202124]">{t('brand.disclaimer')}</p>
        <div className="flex items-center gap-4">
          <Link to="/about" className="font-semibold text-[#D92332] hover:underline">
            {t('nav.about')}
          </Link>
          <Link to="/admin" className="font-semibold text-[#6B7280] hover:underline">
            {t('nav.admin')}
          </Link>
        </div>
      </div>
    </PageContainer>
  );
};
