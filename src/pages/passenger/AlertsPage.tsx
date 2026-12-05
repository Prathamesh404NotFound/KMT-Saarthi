import React, {useMemo, useState} from 'react';
import {Link} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {Bell, BellOff, BellRing, CheckCheck, ChevronDown} from 'lucide-react';
import {useTransit} from '../../context/TransitContext';
import {
  AlertSeverityTag,
  DataSourceTag,
  EmptyState,
  SkeletonLoader,
} from '../../components/common/CommonComponents';
import {Modal} from '../../components/common/Overlays';
import {ServiceAlertCard} from '../../components/transit/TransitCards';
import {PageContainer, PageHeader} from '../../components/layout/PageContainer';
import {evaluateAlertEffectiveStatus, formatIstTimestamp} from '../../lib/time';
import {
  getLocalizedAlertDescription,
  getLocalizedAlertTitle,
  getLocalizedStopName,
} from '../../lib/localized';
import type {AlertSeverity, LanguageCode, ServiceAlert} from '../../models/types';

const READ_ALERTS_STORAGE_KEY = 'kmt_saarthi_read_alerts_v1';

function loadReadIds(): string[] {
  try {
    const raw = localStorage.getItem(READ_ALERTS_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export const AlertsPage: React.FC = () => {
  const {t, i18n} = useTranslation();
  const lang = ((i18n.language || 'en').slice(0, 2) as LanguageCode) || 'en';
  const {alerts, routesById, stopsById, isLoading} = useTransit();

  const [statusFilter, setStatusFilter] = useState<'active' | 'resolved' | 'all'>('active');
  const [severityFilter, setSeverityFilter] = useState<'all' | AlertSeverity>('all');
  const [readAlertIds, setReadAlertIds] = useState<string[]>(() => loadReadIds());
  const [inspectedAlert, setInspectedAlert] = useState<ServiceAlert | null>(null);
  const [notifPrefsOpen, setNotifPrefsOpen] = useState(false);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(
    () => {
      if (typeof window === 'undefined' || !('Notification' in window)) {
        return 'unsupported';
      }
      return Notification.permission;
    }
  );
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);

  const persistReadIds = (ids: string[]) => {
    setReadAlertIds(ids);
    try {
      localStorage.setItem(READ_ALERTS_STORAGE_KEY, JSON.stringify(ids));
    } catch {
      // Ignore storage quota errors
    }
  };

  const toggleReadState = (id: string) => {
    if (readAlertIds.includes(id)) {
      persistReadIds(readAlertIds.filter((item) => item !== id));
    } else {
      persistReadIds([...readAlertIds, id]);
    }
  };

  const markAllRead = () => {
    const allIds = Array.from(new Set([...readAlertIds, ...alerts.map((a) => a.id)]));
    persistReadIds(allIds);
  };

  const filteredAlerts = useMemo(() => {
    const nowMs = Date.now();
    return alerts.filter((alert) => {
      const effective = evaluateAlertEffectiveStatus(alert, nowMs);
      if (statusFilter === 'active' && effective !== 'active') return false;
      if (statusFilter === 'resolved' && effective !== 'resolved' && effective !== 'expired') {
        return false;
      }
      if (severityFilter !== 'all' && alert.severity !== severityFilter) return false;
      return true;
    });
  }, [alerts, statusFilter, severityFilter]);

  const handleInspect = (alert: ServiceAlert) => {
    setInspectedAlert(alert);
    if (!readAlertIds.includes(alert.id)) {
      persistReadIds([...readAlertIds, alert.id]);
    }
  };

  const handleRequestNotificationPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifPermission('unsupported');
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      setNotifPermission(perm);
      if (perm === 'granted') {
        setNotifFeedback(t('alerts.notificationsEnabled'));
      }
    } catch {
      setNotifFeedback('Unable to request notification permission in this browser context.');
    }
  };

  const handleSendLocalTestNotice = () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;
    new Notification('KMT Saarthi (Local Browser Notice)', {
      body: 'Browser alerts are enabled for this device. Note: server-side FCM push is not configured.',
      icon: '/pwa-192x192.png',
    });
    setNotifFeedback('Sent local browser notice (not a server-side FCM push).');
  };

  return (
    <PageContainer className="py-5 sm:py-7 space-y-6">
      <PageHeader
        title={t('alerts.title')}
        subtitle={t('alerts.subtitle')}
        actions={
          alerts.length > 0 ? (
            <button
              type="button"
              onClick={markAllRead}
              className="inline-flex items-center gap-1.5 rounded-[12px] border border-[#E9E9EC] bg-white px-3.5 py-2 text-xs font-semibold text-[#202124] hover:border-[#D92332] hover:text-[#D92332] transition-colors min-h-[38px]"
            >
              <CheckCheck className="w-3.5 h-3.5 text-[#D92332]" aria-hidden="true" />
              {t('alerts.markAllRead')}
            </button>
          ) : null
        }
      />

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Filter alerts by status"
          className="inline-flex rounded-[12px] bg-[#F4F5F7] p-1 border border-[#E9E9EC]"
        >
          {(
            [
              {id: 'active', label: t('alerts.filterActive')},
              {id: 'resolved', label: t('alerts.filterResolved')},
              {id: 'all', label: t('alerts.filterAll')},
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setStatusFilter(item.id)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-[9px] transition-colors min-h-[36px] ${
                statusFilter === item.id
                  ? 'bg-[#D92332] text-white shadow-xs'
                  : 'text-[#6B7280] hover:text-[#202124]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-[#6B7280]">
          <span className="font-semibold">Severity:</span>
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as 'all' | AlertSeverity)}
            className="rounded-[12px] border border-[#E9E9EC] bg-white px-3 py-2 text-xs font-semibold text-[#202124] min-h-[38px]"
          >
            <option value="all">{t('alerts.severityAll')}</option>
            <option value="critical">{t('alerts.severity.critical')}</option>
            <option value="major">{t('alerts.severity.major')}</option>
            <option value="minor">{t('alerts.severity.minor')}</option>
            <option value="information">{t('alerts.severity.information')}</option>
          </select>
        </label>
      </div>

      {/* Alert Feed */}
      {isLoading && alerts.length === 0 ? (
        <SkeletonLoader variant="alerts" />
      ) : filteredAlerts.length === 0 ? (
        <EmptyState
          title={t('common.noResults')}
          description="There are no service notices matching the selected filter."
          icon={<Bell className="w-5 h-5" />}
        />
      ) : (
        <div className="space-y-3.5">
          {filteredAlerts.map((alert, idx) => {
            const isHighlighted =
              idx === 0 &&
              evaluateAlertEffectiveStatus(alert) === 'active' &&
              (alert.severity === 'critical' || alert.severity === 'major');
            return (
              <ServiceAlertCard
                key={alert.id}
                alert={alert}
                language={lang}
                highlighted={isHighlighted}
                isRead={readAlertIds.includes(alert.id)}
                onInspect={() => handleInspect(alert)}
              />
            );
          })}

          <div className="rounded-[18px] border border-[#E9E9EC] bg-[#F4F5F7]/70 p-5 text-center space-y-1.5">
            <Bell className="w-5 h-5 text-[#9298A2] mx-auto" aria-hidden="true" />
            <p className="text-xs font-semibold text-[#6B7280]">{t('alerts.noMoreUpdates')}</p>
          </div>
        </div>
      )}

      {/* Secondary Expandable Browser Notification Preferences */}
      <section
        aria-label="Notification preferences"
        data-testid="notification-preferences-section"
        className="rounded-[18px] border border-[#E9E9EC] bg-white overflow-hidden shadow-[0_1px_3px_rgba(32,33,36,0.04)]"
      >
        <button
          type="button"
          onClick={() => setNotifPrefsOpen((prev) => !prev)}
          aria-expanded={notifPrefsOpen}
          data-testid="notification-preferences-toggle"
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#FAFAFA] transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            {notifPermission === 'granted' ? (
              <BellRing className="w-4 h-4 text-[#218653] shrink-0" aria-hidden="true" />
            ) : notifPermission === 'denied' ? (
              <BellOff className="w-4 h-4 text-[#6B7280] shrink-0" aria-hidden="true" />
            ) : (
              <Bell className="w-4 h-4 text-[#D92332] shrink-0" aria-hidden="true" />
            )}
            <div className="min-w-0">
              <h2 className="text-xs sm:text-sm font-bold text-[#202124]">
                {t('alerts.notificationsTitle')}
              </h2>
              <p className="text-xs text-[#6B7280] truncate">
                {notifPermission === 'granted'
                  ? t('alerts.notificationsEnabled')
                  : notifPermission === 'denied'
                    ? t('alerts.notificationsDenied')
                    : notifPermission === 'unsupported'
                      ? t('alerts.notificationsUnsupported')
                      : t('alerts.notificationsDesc')}
              </p>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-[#6B7280] shrink-0 transition-transform duration-150 ${
              notifPrefsOpen ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {notifPrefsOpen && (
          <div
            data-testid="notification-preferences-panel"
            className="px-5 pb-4 pt-3 border-t border-[#E9E9EC] bg-[#FAFAFA]/60 space-y-3"
          >
            <p className="text-xs text-[#6B7280] leading-relaxed">
              {t('alerts.notificationsDesc')}
            </p>

            <div className="flex flex-wrap items-center gap-3">
              {notifPermission === 'default' && (
                <button
                  type="button"
                  onClick={() => void handleRequestNotificationPermission()}
                  data-testid="enable-notifications-btn"
                  className="rounded-[10px] bg-[#D92332] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B91F2C] transition-colors min-h-[38px]"
                >
                  {t('alerts.enableNotifications')}
                </button>
              )}
              {notifPermission === 'granted' && (
                <>
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-[#ECFDF5] border border-[#BBF7D0] px-2.5 py-1 text-xs font-semibold text-[#218653]">
                    {t('alerts.notificationsEnabled')}
                  </span>
                  <button
                    type="button"
                    onClick={handleSendLocalTestNotice}
                    data-testid="test-local-notification-btn"
                    className="rounded-[10px] border border-[#E9E9EC] bg-white px-3.5 py-2 text-xs font-semibold text-[#6B7280] hover:border-[#D92332] hover:text-[#D92332] transition-colors min-h-[36px]"
                  >
                    {t('alerts.testLocalNotification')}
                  </button>
                </>
              )}
              {notifPermission === 'denied' && (
                <span className="text-xs text-[#6B7280]">{t('alerts.notificationsDenied')}</span>
              )}
              {notifPermission === 'unsupported' && (
                <span className="text-xs text-[#6B7280]">
                  {t('alerts.notificationsUnsupported')}
                </span>
              )}
            </div>

            {notifFeedback && (
              <p role="status" className="text-xs font-medium text-[#6B7280]">
                {notifFeedback}
              </p>
            )}
          </div>
        )}
      </section>

      {/* Alert Detail Inspection Modal */}
      <Modal
        open={Boolean(inspectedAlert)}
        onClose={() => setInspectedAlert(null)}
        title={inspectedAlert ? getLocalizedAlertTitle(inspectedAlert, lang) : ''}
      >
        {inspectedAlert && (
          <div className="space-y-4 text-xs sm:text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <AlertSeverityTag severity={inspectedAlert.severity} />
                <DataSourceTag status={inspectedAlert.source.verificationStatus} />
              </div>
              <span className="text-xs text-[#9298A2] tabular-nums">
                {formatIstTimestamp(inspectedAlert.publishedAt)}
              </span>
            </div>

            <p className="text-sm text-[#202124] leading-relaxed">
              {getLocalizedAlertDescription(inspectedAlert, lang)}
            </p>

            {(inspectedAlert.affectedRouteIds.length > 0 ||
              inspectedAlert.affectedStopIds.length > 0) && (
              <div className="rounded-xl border border-[#E9E9EC] bg-[#FAFAFA] p-3.5 space-y-2 text-xs">
                {inspectedAlert.affectedRouteIds.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-[#202124]">
                      {t('alerts.affectedRoutes')}:
                    </span>
                    {inspectedAlert.affectedRouteIds.map((rid) => {
                      const r = routesById.get(rid);
                      return (
                        <Link
                          key={rid}
                          to={`/routes/${rid}`}
                          onClick={() => setInspectedAlert(null)}
                          className="font-mono-tabular font-semibold text-[#D92332] hover:underline"
                        >
                          {r?.routeNumber || rid}
                        </Link>
                      );
                    })}
                  </div>
                )}
                {inspectedAlert.affectedStopIds.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-[#202124]">
                      {t('alerts.affectedStops')}:
                    </span>
                    {inspectedAlert.affectedStopIds.map((sid) => {
                      const s = stopsById.get(sid);
                      return (
                        <Link
                          key={sid}
                          to={`/stops/${sid}`}
                          onClick={() => setInspectedAlert(null)}
                          className="font-semibold text-[#D92332] hover:underline"
                        >
                          {s ? getLocalizedStopName(s, lang) : sid}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#E9E9EC]">
              <button
                type="button"
                onClick={() => toggleReadState(inspectedAlert.id)}
                className="text-xs font-semibold text-[#6B7280] hover:text-[#D92332]"
              >
                {readAlertIds.includes(inspectedAlert.id)
                  ? t('alerts.markUnread')
                  : t('alerts.markRead')}
              </button>
              <button
                type="button"
                onClick={() => setInspectedAlert(null)}
                className="rounded-[12px] bg-[#D92332] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B91F2C]"
              >
                {t('common.close')}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </PageContainer>
  );
};
