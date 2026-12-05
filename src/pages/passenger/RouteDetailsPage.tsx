import React, {useMemo, useState} from 'react';
import {Link, useParams} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {AlertCircle, Clock, MapPin, Navigation} from 'lucide-react';
import {useTransit} from '../../context/TransitContext';
import {
  AlertSeverityTag,
  DataSourceTag,
  EmptyState,
} from '../../components/common/CommonComponents';
import {KmtBusIllustrationSvg, RouteTimeline} from '../../components/transit/TransitCards';
import {PageContainer, PageHeader} from '../../components/layout/PageContainer';
import {MapView} from '../../components/map/MapView';
import {
  formatDurationMinutes,
  formatLocalTimeDisplay,
  getCurrentKolhapurDayType,
  isAlertCurrentlyActive,
  matchesServiceDayType,
  parseLocalTimeToMinutes,
} from '../../lib/time';
import {
  getLocalizedAlertTitle,
  getLocalizedRouteName,
} from '../../lib/localized';
import type {LanguageCode, ServiceDayType} from '../../models/types';

export const RouteDetailsPage: React.FC = () => {
  const {routeId} = useParams<{routeId: string}>();
  const {t, i18n} = useTranslation();
  const lang = ((i18n.language || 'en').slice(0, 2) as LanguageCode) || 'en';
  const {routesById, stopsById, schedules, alerts, settings, isOnline} = useTransit();

  const [dayType, setDayType] = useState<ServiceDayType>(() => getCurrentKolhapurDayType());
  const [mobileTab, setMobileTab] = useState<'stops' | 'timetable' | 'map'>('stops');

  const route = routeId ? routesById.get(routeId) ?? null : null;

  const orderedStops = useMemo(() => {
    if (!route) return [];
    return route.orderedStopIds
      .map((id) => stopsById.get(id))
      .filter((s): s is NonNullable<typeof s> => Boolean(s));
  }, [route, stopsById]);

  const originDepartures = useMemo(() => {
    if (!route) return [];
    return schedules
      .filter(
        (s) =>
          s.active &&
          s.routeId === route.id &&
          s.stopId === route.originStopId &&
          matchesServiceDayType(s.serviceDayType, dayType)
      )
      .sort(
        (a, b) =>
          (parseLocalTimeToMinutes(a.departureTime) ?? 9999) -
          (parseLocalTimeToMinutes(b.departureTime) ?? 9999)
      );
  }, [route, schedules, dayType]);

  const affectingAlerts = useMemo(() => {
    if (!route) return [];
    return alerts.filter(
      (a) => isAlertCurrentlyActive(a) && a.affectedRouteIds.includes(route.id)
    );
  }, [route, alerts]);

  if (!route) {
    return (
      <PageContainer maxWidthClass="max-w-4xl" className="py-10">
        <EmptyState
          title="Route not found"
          description={`No route matching ID "${routeId ?? ''}" exists in the current directory.`}
          action={
            <Link
              to="/routes"
              className="rounded-[12px] bg-[#D92332] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#B91F2C]"
            >
              {t('nav.routes')}
            </Link>
          }
        />
      </PageContainer>
    );
  }

  const polyline = [
    {
      id: route.id,
      color: '#D92332',
      coordinates: orderedStops.map((s) => [s.latitude, s.longitude] as [number, number]),
    },
  ];

  const renderTimetableSection = () => (
    <section className="rounded-[18px] border border-[#E9E9EC] bg-white p-5 space-y-4 shadow-[0_1px_3px_rgba(32,33,36,0.04)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm sm:text-base font-bold text-[#202124]">
            {t('routes.departureTimetable')}
          </h2>
          {originDepartures[0] && (
            <p className="text-xs text-[#6B7280] mt-0.5">
              {t('routes.effectiveRange', {
                from: originDepartures[0].effectiveFrom,
                until: originDepartures[0].effectiveUntil,
              })}
            </p>
          )}
        </div>

        <div className="inline-flex rounded-[12px] bg-[#F4F5F7] p-1 border border-[#E9E9EC]">
          {(['weekday', 'weekend'] as const).map((dt) => (
            <button
              key={dt}
              type="button"
              onClick={() => setDayType(dt)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-[9px] transition-colors ${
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

      {route.verificationStatus !== 'verified' && (
        <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] px-3.5 py-2.5 text-xs text-[#92400E] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-[#D99022] shrink-0" aria-hidden="true" />
          <span>{t('routes.scheduleNotVerified')}</span>
        </div>
      )}

      {originDepartures.length === 0 ? (
        <div className="rounded-xl border border-[#E9E9EC] bg-[#FAFAFA] p-5 text-sm text-[#6B7280]">
          {t('routes.noTimetable')}
        </div>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
          {originDepartures.map((sch) => (
            <div
              key={sch.id}
              className="rounded-xl border border-[#E9E9EC] bg-[#FAFAFA] hover:border-[#FECDD3] hover:bg-[#FFF0F1]/60 px-2.5 py-2 text-center transition-colors"
            >
              <span className="inline-flex items-center justify-center gap-1 font-mono-tabular text-xs font-bold text-[#202124]">
                <Clock className="w-3 h-3 text-[#D92332]" aria-hidden="true" />
                {formatLocalTimeDisplay(sch.departureTime)}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );

  return (
    <PageContainer className="py-5 sm:py-7 space-y-5">
      <PageHeader
        title={`${route.routeNumber} · ${getLocalizedRouteName(route, lang)}`}
        subtitle={`${route.name} · ${route.nameMr} · ${route.nameHi}`}
        backTo="/routes"
        backLabel={t('nav.routes')}
        badge={<DataSourceTag status={route.verificationStatus} />}
        actions={
          <Link
            to={`/track?route=${encodeURIComponent(route.id)}`}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-[12px] bg-[#D92332] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#B91F2C] transition-colors min-h-[40px]"
          >
            <MapPin className="w-4 h-4" aria-hidden="true" />
            {t('routes.trackRoute')}
          </Link>
        }
      />

      {/* Visual Bus Header Card */}
      <div className="rounded-[20px] border border-[#E9E9EC] bg-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4 shadow-[0_1px_3px_rgba(32,33,36,0.04)]">
        <KmtBusIllustrationSvg
          routeNumber={route.routeNumber}
          className="w-36 sm:w-40 shrink-0 mx-auto sm:mx-0"
        />

        <div className="flex-1 space-y-2.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono-tabular text-xs font-bold bg-[#D92332] text-white px-2.5 py-1 rounded-lg">
              {route.routeNumber}
            </span>
            <span className="text-sm sm:text-base font-bold text-[#202124]">
              {getLocalizedRouteName(route, lang)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6B7280]">
            <span className="font-semibold text-[#202124]">
              {t('common.stopsCount', {count: orderedStops.length})}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums font-medium">
              {formatDurationMinutes(route.estimatedDurationMinutes)}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {t('routes.serviceDays')}: {route.serviceDays.join(', ')}
            </span>
            <span aria-hidden="true">·</span>
            <span className="capitalize font-semibold text-[#202124]">
              {t(`common.${route.operatingStatus}`)}
            </span>
          </div>
        </div>
      </div>

      {/* Route Alerts */}
      {affectingAlerts.length > 0 && (
        <section className="rounded-[18px] border border-[#FECDD3] bg-[#FFF0F1] p-4 space-y-2">
          <h2 className="text-sm font-bold text-[#B91F2C]">{t('routes.affectingAlerts')}</h2>
          {affectingAlerts.map((alert) => (
            <div key={alert.id} className="flex flex-wrap items-center gap-2 text-xs text-[#202124]">
              <AlertSeverityTag severity={alert.severity} />
              <Link to="/alerts" className="font-semibold hover:text-[#D92332] hover:underline">
                {getLocalizedAlertTitle(alert, lang)}
              </Link>
            </div>
          ))}
        </section>
      )}

      {/* Mobile Tab Switcher (Route Stops | Timetable | Map) */}
      <div
        role="tablist"
        aria-label="Route detail views"
        className="lg:hidden grid grid-cols-3 border-b border-[#E9E9EC] bg-white rounded-t-[16px] overflow-hidden"
      >
        {(
          [
            {id: 'stops', label: t('routes.orderedStops')},
            {id: 'timetable', label: t('routes.timetable')},
            {id: 'map', label: t('routes.mapTab')},
          ] as const
        ).map((tab) => {
          const active = mobileTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setMobileTab(tab.id)}
              className={`py-3 text-xs font-bold border-b-2 transition-colors min-h-[44px] ${
                active
                  ? 'border-[#D92332] text-[#D92332] bg-[#FFF0F1]/40'
                  : 'border-transparent text-[#6B7280] hover:text-[#202124]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Responsive Desktop Split & Mobile Tab Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section
          className={`lg:col-span-5 rounded-[18px] border border-[#E9E9EC] bg-white p-5 space-y-4 shadow-[0_1px_3px_rgba(32,33,36,0.04)] ${
            mobileTab === 'stops' ? 'block' : 'hidden lg:block'
          }`}
        >
          <h2 className="text-sm sm:text-base font-bold text-[#202124]">
            {t('routes.orderedStops')}
          </h2>
          <RouteTimeline stops={orderedStops} language={lang} showStartEndBadges />
        </section>

        <div className="lg:col-span-7 space-y-6">
          <div className={mobileTab === 'map' ? 'block' : 'hidden lg:block'}>
            <MapView
              stops={orderedStops}
              polylines={polyline}
              providerId={settings.mapProvider}
              isOnline={isOnline}
              language={lang}
              heightClass="h-[320px] sm:h-[360px]"
              ariaLabel={`Map of route ${route.routeNumber}`}
            />
          </div>

          <div className={mobileTab === 'timetable' || mobileTab === 'stops' ? 'block' : 'hidden lg:block'}>
            {renderTimetableSection()}
          </div>
        </div>
      </div>

      {/* Mobile Primary Track CTA */}
      <div className="sm:hidden pt-1">
        <Link
          to={`/track?route=${encodeURIComponent(route.id)}`}
          className="w-full inline-flex items-center justify-center gap-2 rounded-[14px] bg-[#D92332] px-5 py-3.5 text-sm font-bold text-white hover:bg-[#B91F2C] min-h-[48px]"
        >
          <Navigation className="w-4 h-4" aria-hidden="true" />
          {t('routes.trackRoute')}
        </Link>
      </div>
    </PageContainer>
  );
};
