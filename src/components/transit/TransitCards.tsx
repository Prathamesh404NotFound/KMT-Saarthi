import React from 'react';
import {Link} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {
  AlertTriangle,
  ArrowRight,
  Bus as BusIcon,
  ChevronRight,
  Clock,
  Info,
  MapPin,
  Repeat,
  ShieldAlert,
} from 'lucide-react';
import type {JourneyOption, LanguageCode, Route, ServiceAlert, Stop} from '../../models/types';
import {
  getLocalizedAlertDescription,
  getLocalizedAlertTitle,
  getLocalizedRouteName,
  getLocalizedStopName,
} from '../../lib/localized';
import {
  evaluateAlertEffectiveStatus,
  formatDurationMinutes,
  formatIstTimestamp,
  formatLocalTimeDisplay,
} from '../../lib/time';
import {
  AlertSeverityTag,
  DataSourceTag,
  OperatingStatusBadge,
  RouteBadge,
} from '../common/CommonComponents';

/** Subtle Kolhapur palace silhouette accent SVG */
export const KolhapurHeroAccentSvg: React.FC<{className?: string}> = ({className = ''}) => (
  <svg
    viewBox="0 0 260 140"
    fill="none"
    aria-hidden="true"
    className={className}
  >
    <path
      d="M12 132 H248"
      stroke="#E9E9EC"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <rect x="26" y="76" width="66" height="56" rx="4" fill="#FFF0F1" stroke="#F8C8CD" strokeWidth="1.5" />
    <path d="M40 132 V102 C40 94 52 94 52 102 V132" fill="#FFFFFF" stroke="#F5B4BA" strokeWidth="1.2" />
    <path d="M64 132 V102 C64 94 76 94 76 102 V132" fill="#FFFFFF" stroke="#F5B4BA" strokeWidth="1.2" />
    <path d="M36 76 L46 62 L56 76" fill="#FDE8EA" stroke="#F5B4BA" strokeWidth="1.2" />
    <rect x="92" y="42" width="54" height="90" rx="4" fill="#FFFFFF" stroke="#F3A6AE" strokeWidth="1.6" />
    <path d="M92 42 L119 16 L146 42 Z" fill="#FFF0F1" stroke="#D92332" strokeWidth="1.6" strokeLinejoin="round" />
    <circle cx="119" cy="60" r="10" fill="#FFF0F1" stroke="#D92332" strokeWidth="1.5" />
    <path d="M119 55 V60 L123 62" stroke="#D92332" strokeWidth="1.5" strokeLinecap="round" />
    <path d="M107 132 V96 C107 86 131 86 131 96 V132" fill="#FFF0F1" stroke="#F3A6AE" strokeWidth="1.4" />
    <rect x="146" y="76" width="84" height="56" rx="4" fill="#FFF0F1" stroke="#F8C8CD" strokeWidth="1.5" />
    <path d="M162 132 V102 C162 94 174 94 174 102 V132" fill="#FFFFFF" stroke="#F5B4BA" strokeWidth="1.2" />
    <path d="M188 132 V102 C188 94 200 94 200 102 V132" fill="#FFFFFF" stroke="#F5B4BA" strokeWidth="1.2" />
    <path d="M196 76 L208 60 L220 76" fill="#FDE8EA" stroke="#F5B4BA" strokeWidth="1.2" />
  </svg>
);

/** Crisp Red & White KMT Bus illustration for Route Details header card */
export const KmtBusIllustrationSvg: React.FC<{routeNumber?: string; className?: string}> = ({
  className = '',
}) => (
  <svg viewBox="0 0 180 104" fill="none" aria-hidden="true" className={className}>
    <rect x="4" y="4" width="172" height="96" rx="14" fill="#FFF0F1" stroke="#FDE8EA" strokeWidth="1.5" />
    <path d="M16 86 H164" stroke="#E9E9EC" strokeWidth="4" strokeLinecap="round" />
    <rect x="28" y="20" width="124" height="54" rx="10" fill="#D92332" />
    <rect x="28" y="56" width="124" height="8" fill="#FFFFFF" opacity="0.95" />
    <rect x="36" y="28" width="24" height="20" rx="4" fill="#FFFFFF" />
    <rect x="65" y="28" width="24" height="20" rx="4" fill="#FFFFFF" />
    <rect x="94" y="28" width="24" height="20" rx="4" fill="#FFFFFF" />
    <rect x="123" y="28" width="21" height="26" rx="4" fill="#FFE4E6" />
    <rect x="44" y="22" width="54" height="4.5" rx="2.2" fill="#202124" />
    <path d="M128 33 L139 33 M128 38 L136 38" stroke="#D92332" strokeWidth="1.6" strokeLinecap="round" opacity="0.55" />
    <circle cx="54" cy="76" r="10" fill="#202124" />
    <circle cx="54" cy="76" r="4.5" fill="#E9E9EC" />
    <circle cx="124" cy="76" r="10" fill="#202124" />
    <circle cx="124" cy="76" r="4.5" fill="#E9E9EC" />
  </svg>
);

export const RouteTimeline: React.FC<{
  stops: Stop[];
  language: LanguageCode;
  showStartEndBadges?: boolean;
}> = ({stops, language, showStartEndBadges = true}) => {
  const {t} = useTranslation();

  return (
    <ol className="relative pl-6 space-y-1 before:content-[''] before:absolute before:left-[9px] before:top-4 before:bottom-4 before:w-[2.5px] before:bg-[#D92332]/85">
      {stops.map((stop, idx) => {
        const isFirst = idx === 0;
        const isLast = idx === stops.length - 1;
        const isEndpoint = isFirst || isLast;
        return (
          <li key={stop.id} className="relative">
            <span
              aria-hidden="true"
              className={`absolute -left-6 top-3 w-[18px] h-[18px] rounded-full border-[3px] flex items-center justify-center ${
                isEndpoint
                  ? 'bg-[#D92332] border-[#FFF0F1] ring-2 ring-[#D92332]'
                  : 'bg-white border-[#D92332]'
              }`}
            />
            <Link
              to={`/stops/${stop.id}`}
              className="flex items-center justify-between gap-3 rounded-xl px-2.5 py-2.5 -mx-1 hover:bg-[#FFF0F1]/60 transition-colors duration-150 min-h-[44px]"
            >
              <div className="min-w-0">
                <p
                  className={`text-sm leading-snug truncate ${
                    isEndpoint ? 'font-bold text-[#202124]' : 'font-medium text-[#202124]'
                  }`}
                >
                  {getLocalizedStopName(stop, language)}
                </p>
                <p className="text-[11px] text-[#9298A2] font-mono-tabular truncate">
                  {stop.id}
                  {language !== 'en' ? ` · ${stop.name}` : ` · ${stop.nameMr}`}
                </p>
              </div>
              {showStartEndBadges && isFirst && (
                <span className="rounded-[8px] bg-[#D92332] px-2.5 py-0.5 text-[11px] font-bold text-white shrink-0">
                  {t('routes.startBadge')}
                </span>
              )}
              {showStartEndBadges && isLast && stops.length > 1 && (
                <span className="rounded-[8px] bg-[#D92332] px-2.5 py-0.5 text-[11px] font-bold text-white shrink-0">
                  {t('routes.endBadge')}
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ol>
  );
};

interface JourneyCardProps {
  option: JourneyOption;
  selected: boolean;
  onSelect: () => void;
  getStopLabel: (stopId: string) => string;
}

export const JourneyCard: React.FC<JourneyCardProps> = ({
  option,
  selected,
  onSelect,
  getStopLabel,
}) => {
  const {t} = useTranslation();

  return (
    <div
      className={`rounded-[18px] border bg-white p-4 sm:p-5 transition-all duration-150 space-y-3.5 ${
        selected
          ? 'border-[#D92332] ring-2 ring-[#FFF0F1] shadow-[0_3px_12px_rgba(217,35,50,0.09)]'
          : 'border-[#E9E9EC] hover:border-[#D92332]/45 hover:shadow-[0_3px_10px_rgba(32,33,36,0.06)] shadow-[0_1px_3px_rgba(32,33,36,0.04)]'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        {/* Visual vertical origin -> route badges -> destination indicator */}
        <div className="relative pl-5 space-y-1.5 min-w-0 flex-1 before:content-[''] before:absolute before:left-[6px] before:top-2 before:bottom-2 before:w-[2px] before:bg-[#D92332]">
          <span
            aria-hidden="true"
            className="absolute left-[1px] top-1.5 w-3 h-3 rounded-full border-2 border-[#D92332] bg-white"
          />
          <p className="text-sm font-bold text-[#202124] truncate">
            {getStopLabel(option.originStopId)}
          </p>

          <div className="flex flex-wrap items-center gap-1.5 py-0.5">
            {option.legs.map((leg, idx) => (
              <React.Fragment key={`${leg.routeId}-${idx}`}>
                {idx > 0 && <ArrowRight className="w-3 h-3 text-[#9298A2]" aria-hidden="true" />}
                <RouteBadge routeNumber={leg.routeNumber} size="sm" />
              </React.Fragment>
            ))}
          </div>

          <span
            aria-hidden="true"
            className="absolute left-[1px] bottom-1 w-3 h-3 rounded-full bg-[#D92332]"
          />
          <p className="text-sm font-bold text-[#202124] truncate">
            {getStopLabel(option.destinationStopId)}
          </p>
        </div>

        {/* Right side schedule times + duration + transfer badge */}
        <div className="text-right shrink-0 space-y-1">
          {option.departureTime && option.arrivalTime ? (
            <div className="font-mono-tabular tabular-nums text-xs sm:text-sm font-bold text-[#202124] space-y-0.5">
              <div>{formatLocalTimeDisplay(option.departureTime)}</div>
              <div className="text-[#6B7280]">{formatLocalTimeDisplay(option.arrivalTime)}</div>
            </div>
          ) : (
            <div className="text-xs font-semibold text-[#6B7280]">{t('common.estimated')}</div>
          )}

          <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6B7280] tabular-nums">
            <Clock className="w-3 h-3 text-[#9298A2]" aria-hidden="true" />
            <span>{formatDurationMinutes(option.totalEstimatedMinutes)}</span>
          </div>
          <div className="text-[11px] font-medium text-[#6B7280] flex items-center justify-end gap-1">
            {option.transferCount === 0 ? (
              <span>{t('planner.noTransfers')}</span>
            ) : (
              <>
                <Repeat className="w-3 h-3 text-[#D99022]" aria-hidden="true" />
                <span>{t('planner.oneTransfer')}</span>
              </>
            )}
          </div>
        </div>
      </div>

      {option.transferStopId && (
        <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] px-3 py-1.5 text-xs text-[#92400E] flex items-center justify-between gap-2">
          <span className="truncate font-medium">
            {t('planner.transferAt', {stop: getStopLabel(option.transferStopId)})}
          </span>
          {option.transferWaitMinutes !== null && (
            <span className="font-mono-tabular tabular-nums shrink-0">
              {t('planner.transferWait', {minutes: option.transferWaitMinutes})}
            </span>
          )}
        </div>
      )}

      <div className="flex items-center justify-between gap-3 pt-1 border-t border-[#E9E9EC]/80">
        <DataSourceTag status={option.verificationStatus} />
        <button
          type="button"
          onClick={onSelect}
          className={`rounded-[10px] px-4 py-2 text-xs font-semibold transition-all duration-150 active:scale-[0.98] min-h-[38px] ${
            selected
              ? 'bg-[#B91F2C] text-white shadow-xs'
              : 'bg-[#D92332] text-white hover:bg-[#B91F2C]'
          }`}
        >
          {t('planner.viewRoute')}
        </button>
      </div>
    </div>
  );
};

export const RouteCard: React.FC<{
  route: Route;
  originName: string;
  destName: string;
  language: LanguageCode;
}> = ({route, originName, destName, language}) => {
  const {t} = useTranslation();

  return (
    <Link
      to={`/routes/${route.id}`}
      className="group block kmt-card-interactive p-4 sm:p-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
        <div className="space-y-2 min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <RouteBadge routeNumber={route.routeNumber} size="md" />
            <h2 className="text-[15px] sm:text-base font-bold text-[#202124] group-hover:text-[#D92332] transition-colors duration-150 truncate">
              {getLocalizedRouteName(route, language)}
            </h2>
          </div>

          <p className="text-xs sm:text-[13px] text-[#6B7280] flex flex-wrap items-center gap-1.5">
            <span className="font-semibold text-[#202124]">{originName}</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#D92332] shrink-0" aria-hidden="true" />
            <span className="font-semibold text-[#202124]">{destName}</span>
          </p>

          <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B7280]">
            <span className="font-semibold text-[#202124] tabular-nums">
              {t('common.stopsCount', {count: route.orderedStopIds.length})}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Clock className="w-3.5 h-3.5 text-[#9298A2]" aria-hidden="true" />
              {formatDurationMinutes(route.estimatedDurationMinutes)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 shrink-0">
          <OperatingStatusBadge status={route.operatingStatus} />
          <DataSourceTag status={route.verificationStatus} />
          <ChevronRight
            className="w-4 h-4 text-[#9298A2] group-hover:text-[#D92332] transition-colors duration-150"
            aria-hidden="true"
          />
        </div>
      </div>
    </Link>
  );
};

export const BusStopCard: React.FC<{
  stop: Stop;
  language: LanguageCode;
  distanceLabel?: string | null;
  highlighted?: boolean;
}> = ({stop, language, distanceLabel, highlighted = false}) => {
  const {t} = useTranslation();

  return (
    <Link
      to={`/stops/${stop.id}`}
      className={`group rounded-[18px] border p-4 sm:p-5 transition-all duration-150 flex flex-col justify-between gap-3 ${
        highlighted
          ? 'bg-[#FFF0F1] border-[#D92332]/60 shadow-xs hover:border-[#D92332]'
          : 'bg-white border-[#E9E9EC] hover:border-[#D92332]/50 hover:bg-[#FFF0F1]/15 hover:shadow-[0_3px_10px_rgba(32,33,36,0.06)] shadow-[0_1px_3px_rgba(32,33,36,0.04)]'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <span className="w-9 h-9 rounded-xl bg-[#FFF0F1] text-[#D92332] flex items-center justify-center shrink-0 mt-0.5">
            <MapPin className="w-4 h-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 space-y-0.5">
            <h2 className="text-[15px] font-bold text-[#202124] group-hover:text-[#D92332] transition-colors duration-150 truncate">
              {getLocalizedStopName(stop, language)}
            </h2>
            <p className="text-xs text-[#6B7280] truncate">
              {language !== 'mr' ? stop.nameMr : stop.name}
            </p>
            {stop.address && <p className="text-[11px] text-[#9298A2] truncate">{stop.address}</p>}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {distanceLabel && (
            <span className="text-xs font-bold text-[#202124] font-mono-tabular tabular-nums">
              {distanceLabel}
            </span>
          )}
          <ChevronRight
            className="w-4 h-4 text-[#9298A2] group-hover:text-[#D92332] transition-colors duration-150"
            aria-hidden="true"
          />
        </div>
      </div>

      <div className="pt-2.5 border-t border-[#E9E9EC] flex flex-wrap items-center justify-between gap-2 text-xs text-[#6B7280]">
        <span className="tabular-nums font-medium">
          {t('common.routesCount', {count: stop.servedRouteIds.length})}
          <span className="text-[#9298A2] font-mono-tabular ml-1.5">· {stop.id}</span>
        </span>
        <DataSourceTag status={stop.verificationStatus} />
      </div>
    </Link>
  );
};

export const ServiceAlertCard: React.FC<{
  alert: ServiceAlert;
  language: LanguageCode;
  highlighted?: boolean;
  isRead?: boolean;
  onInspect?: () => void;
}> = ({alert, language, highlighted = false, isRead = false, onInspect}) => {
  const {t} = useTranslation();
  const effectiveStatus = evaluateAlertEffectiveStatus(alert);

  const iconEl =
    alert.severity === 'critical' ? (
      <ShieldAlert className="w-4 h-4" aria-hidden="true" />
    ) : alert.severity === 'major' ? (
      <AlertTriangle className="w-4 h-4" aria-hidden="true" />
    ) : alert.severity === 'minor' ? (
      <BusIcon className="w-4 h-4" aria-hidden="true" />
    ) : (
      <Info className="w-4 h-4" aria-hidden="true" />
    );

  return (
    <article
      className={`rounded-[18px] border p-4 sm:p-5 transition-all duration-150 ${
        highlighted
          ? 'bg-[#FFF0F1] border-[#FECDD3] hover:border-[#D92332]/60'
          : 'bg-white border-[#E9E9EC] hover:border-[#D92332]/40 hover:shadow-[0_3px_10px_rgba(32,33,36,0.06)] shadow-[0_1px_3px_rgba(32,33,36,0.04)]'
      } ${isRead ? 'opacity-80' : ''}`}
    >
      <div className="flex items-start gap-3.5">
        <span
          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
            alert.severity === 'critical' || alert.severity === 'major' || highlighted
              ? 'bg-[#D92332] text-white'
              : alert.severity === 'minor'
                ? 'bg-[#FFFBEB] text-[#D99022] border border-[#FDE68A]'
                : 'bg-[#F4F5F7] text-[#6B7280]'
          }`}
        >
          {iconEl}
        </span>

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <AlertSeverityTag severity={alert.severity} />
              <DataSourceTag status={alert.source.verificationStatus} />
            </div>
            <span className="text-[11px] text-[#9298A2] font-mono-tabular tabular-nums">
              {formatIstTimestamp(alert.publishedAt)}
            </span>
          </div>

          <h2 className="text-[15px] sm:text-base font-bold text-[#202124]">
            {getLocalizedAlertTitle(alert, language)}
          </h2>
          <p className="text-xs sm:text-sm text-[#6B7280] leading-relaxed">
            {getLocalizedAlertDescription(alert, language)}
          </p>

          <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[#9298A2] capitalize">
              {effectiveStatus} ·{' '}
              {alert.affectedRouteIds.length > 0
                ? alert.affectedRouteIds.join(', ')
                : 'Network-wide'}
            </span>
            {onInspect && (
              <button
                type="button"
                onClick={onInspect}
                className="inline-flex items-center gap-1 font-semibold text-[#D92332] hover:text-[#B91F2C] min-h-[32px]"
              >
                <span>{t('common.viewDetails')}</span>
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
};
