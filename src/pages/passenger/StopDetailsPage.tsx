import React, {useEffect, useMemo, useState} from 'react';
import {Link, useParams} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import QRCode from 'qrcode';
import {Check, Clock, Copy, QrCode, Route as RouteIcon} from 'lucide-react';
import {useTransit} from '../../context/TransitContext';
import {
  AlertSeverityTag,
  DataSourceTag,
  EmptyState,
} from '../../components/common/CommonComponents';
import {ToastNotification} from '../../components/common/Overlays';
import {PageContainer, PageHeader} from '../../components/layout/PageContainer';
import {MapView} from '../../components/map/MapView';
import {
  formatLocalTimeDisplay,
  getCurrentKolhapurDayType,
  getCurrentKolhapurMinutes,
  isAlertCurrentlyActive,
  matchesServiceDayType,
  parseLocalTimeToMinutes,
} from '../../lib/time';
import {
  getLocalizedAlertTitle,
  getLocalizedRouteName,
  getLocalizedStopName,
} from '../../lib/localized';
import type {LanguageCode, ServiceDayType} from '../../models/types';

export const StopDetailsPage: React.FC = () => {
  const {stopId} = useParams<{stopId: string}>();
  const {t, i18n} = useTranslation();
  const lang = ((i18n.language || 'en').slice(0, 2) as LanguageCode) || 'en';
  const {stopsById, routes, schedules, alerts, settings, isOnline} = useTransit();

  const [dayType, setDayType] = useState<ServiceDayType>(() => getCurrentKolhapurDayType());
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [showQr, setShowQr] = useState(false);

  const stop = stopId ? stopsById.get(stopId) ?? null : null;

  useEffect(() => {
    if (!stop || !showQr) return;
    const shareUrl = `${window.location.origin}/stops/${encodeURIComponent(stop.id)}`;
    QRCode.toDataURL(shareUrl, {width: 180, margin: 1})
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(null));
  }, [stop, showQr]);

  const servingRoutes = useMemo(() => {
    if (!stop) return [];
    return routes.filter(
      (r) => r.operatingStatus !== 'archived' && r.orderedStopIds.includes(stop.id)
    );
  }, [stop, routes]);

  const stopSchedules = useMemo(() => {
    if (!stop) return [];
    return schedules
      .filter(
        (s) =>
          s.active &&
          s.stopId === stop.id &&
          matchesServiceDayType(s.serviceDayType, dayType)
      )
      .sort(
        (a, b) =>
          (parseLocalTimeToMinutes(a.departureTime) ?? 9999) -
          (parseLocalTimeToMinutes(b.departureTime) ?? 9999)
      );
  }, [stop, schedules, dayType]);

  const upcomingSchedules = useMemo(() => {
    const nowMins = getCurrentKolhapurMinutes();
    return stopSchedules
      .filter((s) => (parseLocalTimeToMinutes(s.departureTime) ?? -1) >= nowMins)
      .slice(0, 6);
  }, [stopSchedules]);

  const affectingAlerts = useMemo(() => {
    if (!stop) return [];
    return alerts.filter(
      (a) => isAlertCurrentlyActive(a) && a.affectedStopIds.includes(stop.id)
    );
  }, [stop, alerts]);

  if (!stop) {
    return (
      <PageContainer maxWidthClass="max-w-4xl" className="py-10">
        <EmptyState
          title="Stop not found"
          description={`No stop matching ID "${stopId ?? ''}" exists in the current directory.`}
          action={
            <Link
              to="/stops"
              className="rounded-[12px] bg-[#D92332] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#B91F2C]"
            >
              {t('nav.stops')}
            </Link>
          }
        />
      </PageContainer>
    );
  }

  const handleCopyShareLink = async () => {
    const shareUrl = `${window.location.origin}/stops/${encodeURIComponent(stop.id)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2600);
    } catch {
      // Clipboard blocked in non-HTTPS context
    }
  };

  return (
    <PageContainer className="py-5 sm:py-7 space-y-6">
      <PageHeader
        title={getLocalizedStopName(stop, lang)}
        subtitle={`${stop.name} · ${stop.nameMr} · ${stop.nameHi}`}
        backTo="/stops"
        backLabel={t('nav.stops')}
        badge={<DataSourceTag status={stop.verificationStatus} />}
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyShareLink()}
              className="inline-flex items-center gap-1.5 rounded-[12px] border border-[#E9E9EC] bg-white px-3.5 py-2 text-xs font-semibold text-[#202124] hover:border-[#D92332] hover:text-[#D92332] min-h-[40px]"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#218653]" aria-hidden="true" />
                  {t('stops.copiedLink')}
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  {t('stops.shareLink')}
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowQr((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-[12px] border px-3.5 py-2 text-xs font-semibold min-h-[40px] ${
                showQr
                  ? 'bg-[#D92332] text-white border-[#D92332]'
                  : 'border-[#E9E9EC] bg-white text-[#202124] hover:border-[#D92332] hover:text-[#D92332]'
              }`}
            >
              <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
              QR
            </button>
          </div>
        }
      />

      {/* Metadata & QR Card */}
      <div className="rounded-[18px] border border-[#E9E9EC] bg-white px-5 py-4 space-y-3 shadow-[0_1px_3px_rgba(32,33,36,0.04)]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#6B7280]">
          <span className="font-mono-tabular font-semibold text-[#202124]">ID: {stop.id}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular">
            {stop.latitude.toFixed(5)}, {stop.longitude.toFixed(5)}
          </span>
          {stop.address && (
            <>
              <span aria-hidden="true">·</span>
              <span>{stop.address}</span>
            </>
          )}
        </div>

        {showQr && qrDataUrl && (
          <div className="pt-3 border-t border-[#E9E9EC] flex items-center gap-4">
            <img
              src={qrDataUrl}
              alt={`QR code linking to ${stop.name}`}
              width={110}
              height={110}
              className="rounded-xl border border-[#E9E9EC] bg-white p-1.5"
            />
            <div className="text-xs text-[#6B7280] space-y-1">
              <p className="font-bold text-[#202124]">{t('stops.qrTitle')}</p>
              <p>{t('stops.qrSubtitle')}</p>
            </div>
          </div>
        )}
      </div>

      {/* Active Alerts Affecting Stop */}
      {affectingAlerts.length > 0 && (
        <section className="rounded-[18px] border border-[#FECDD3] bg-[#FFF0F1] p-4 sm:p-5 space-y-2.5">
          <h2 className="text-sm font-bold text-[#B91F2C]">{t('stops.affectingAlerts')}</h2>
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-6">
          {/* Serving Routes */}
          <section className="rounded-[18px] border border-[#E9E9EC] bg-white p-5 space-y-3 shadow-[0_1px_3px_rgba(32,33,36,0.04)]">
            <h2 className="text-sm font-bold text-[#202124]">
              {t('stops.servingRoutes')} ({servingRoutes.length})
            </h2>
            {servingRoutes.length === 0 ? (
              <p className="text-xs text-[#6B7280]">{t('common.noResults')}</p>
            ) : (
              <ul className="divide-y divide-[#E9E9EC]">
                {servingRoutes.map((route) => (
                  <li key={route.id} className="py-3 first:pt-0 last:pb-0">
                    <Link
                      to={`/routes/${route.id}`}
                      className="flex items-center justify-between gap-3 group"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <RouteIcon className="w-4 h-4 text-[#D92332] shrink-0" aria-hidden="true" />
                        <span className="font-mono-tabular text-xs font-bold bg-[#D92332] text-white px-2 py-0.5 rounded-md">
                          {route.routeNumber}
                        </span>
                        <span className="text-sm font-semibold text-[#202124] group-hover:text-[#D92332] truncate">
                          {getLocalizedRouteName(route, lang)}
                        </span>
                      </div>
                      <DataSourceTag status={route.verificationStatus} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Scheduled Departures & Full Timetable */}
          <section className="rounded-[18px] border border-[#E9E9EC] bg-white p-5 space-y-4 shadow-[0_1px_3px_rgba(32,33,36,0.04)]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-[#202124]">{t('stops.fullTimetable')}</h2>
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

            {stopSchedules.length === 0 ? (
              <p className="text-sm text-[#6B7280] py-4">{t('stops.noTimetable')}</p>
            ) : (
              <>
                {upcomingSchedules.length > 0 && (
                  <div className="space-y-2.5 pb-3 border-b border-[#E9E9EC]">
                    <h3 className="text-xs font-bold text-[#6B7280] uppercase tracking-wide">
                      {t('stops.nextDepartures')}
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {upcomingSchedules.map((sch) => {
                        const r = servingRoutes.find((rt) => rt.id === sch.routeId);
                        return (
                          <div
                            key={sch.id}
                            className="rounded-xl border border-[#FECDD3] bg-[#FFF0F1]/70 px-3 py-2 text-xs"
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-mono-tabular font-bold text-[#D92332]">
                                {formatLocalTimeDisplay(sch.departureTime)}
                              </span>
                              <span className="font-mono-tabular font-semibold text-[#202124]">
                                {r?.routeNumber || sch.routeId}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-[#E9E9EC] text-[#6B7280]">
                        <th className="py-2.5 pr-4 font-semibold">Departure (IST)</th>
                        <th className="py-2.5 pr-4 font-semibold">Route</th>
                        <th className="py-2.5 font-semibold">Trip</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E9E9EC]">
                      {stopSchedules.map((sch) => {
                        const r = servingRoutes.find((rt) => rt.id === sch.routeId);
                        return (
                          <tr key={sch.id}>
                            <td className="py-2.5 pr-4 font-mono-tabular font-semibold text-[#202124]">
                              <span className="inline-flex items-center gap-1.5">
                                <Clock className="w-3.5 h-3.5 text-[#D92332]" aria-hidden="true" />
                                {formatLocalTimeDisplay(sch.departureTime)}
                              </span>
                            </td>
                            <td className="py-2.5 pr-4">
                              <Link
                                to={`/routes/${sch.routeId}`}
                                className="font-semibold text-[#D92332] hover:underline"
                              >
                                {r?.routeNumber || sch.routeId}
                              </Link>
                            </td>
                            <td className="py-2.5 font-mono-tabular text-[#6B7280]">{sch.tripId}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        </div>

        {/* Stop Location Map */}
        <div className="lg:col-span-5">
          <MapView
            stops={[stop]}
            selectedStopId={stop.id}
            center={[stop.latitude, stop.longitude]}
            zoom={15}
            providerId={settings.mapProvider}
            isOnline={isOnline}
            language={lang}
            heightClass="h-[360px]"
            ariaLabel={`Map showing location of ${stop.name}`}
          />
        </div>
      </div>

      <ToastNotification
        open={copied}
        message={t('stops.copiedLink')}
        variant="success"
        onClose={() => setCopied(false)}
      />
    </PageContainer>
  );
};
