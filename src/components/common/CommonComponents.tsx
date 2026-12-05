import React, {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  FlaskConical,
  Info,
  Radio,
  RefreshCw,
  ShieldAlert,
  WifiOff,
  X,
} from 'lucide-react';
import type {AlertSeverity, LanguageCode, TrackingState, VerificationStatus} from '../../models/types';
import {persistLanguage} from '../../i18n';
import {usePWAInstall} from '../../hooks/usePWAInstall';
import {formatIstTimestamp} from '../../lib/time';

export const AppLogo: React.FC<{compact?: boolean}> = ({compact = false}) => {
  return (
    <span className="inline-flex items-center gap-1.5 sm:gap-2.5 whitespace-nowrap shrink-0">
      <svg
        width={compact ? 28 : 34}
        height={compact ? 28 : 34}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="64" height="64" rx="16" fill="#D92332" />
        <rect x="14" y="13" width="36" height="31" rx="7" fill="#FFFFFF" />
        <rect x="23" y="16" width="18" height="3" rx="1.5" fill="#FDE8EA" />
        <rect x="19" y="21" width="26" height="12" rx="3" fill="#B91F2C" />
        <circle cx="22" cy="38" r="2.8" fill="#D92332" />
        <circle cx="42" cy="38" r="2.8" fill="#D92332" />
        <rect x="19" y="44" width="6" height="5" rx="2" fill="#FFFFFF" />
        <rect x="39" y="44" width="6" height="5" rx="2" fill="#FFFFFF" />
        <path d="M16 53 H48" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" opacity="0.9" />
      </svg>
      <span className="font-bold tracking-tight text-sm sm:text-lg leading-none">
        <span className="text-[#D92332]">KMT</span>{' '}
        <span className="text-[#202124]">Saarthi</span>
      </span>
    </span>
  );
};

export const LanguageSwitcher: React.FC<{compact?: boolean}> = ({compact = false}) => {
  const {i18n} = useTranslation();
  const current = (i18n.language?.slice(0, 2) as LanguageCode) || 'en';

  const handleChange = (lang: LanguageCode) => {
    void i18n.changeLanguage(lang);
    persistLanguage(lang);
  };

  const options: {code: LanguageCode; label: string; short: string}[] = [
    {code: 'en', label: 'English', short: 'EN'},
    {code: 'mr', label: 'मराठी', short: 'मर'},
    {code: 'hi', label: 'हिन्दी', short: 'हि'},
  ];

  return (
    <div
      role="group"
      aria-label="Language selection"
      className="inline-flex items-center rounded-[10px] bg-[#F4F5F7] p-0.5 border border-[#E9E9EC] shrink-0"
    >
      {options.map((opt) => {
        const active = current === opt.code;
        return (
          <button
            key={opt.code}
            type="button"
            onClick={() => handleChange(opt.code)}
            aria-pressed={active}
            className={`px-1.5 sm:px-2.5 py-1 text-[11px] sm:text-xs font-semibold rounded-[8px] transition-colors whitespace-nowrap shrink-0 min-h-[30px] sm:min-h-[32px] ${
              active
                ? 'bg-white text-[#D92332] shadow-xs border border-[#E9E9EC]'
                : 'text-[#6B7280] hover:text-[#202124]'
            }`}
          >
            {compact ? opt.short : opt.label}
          </button>
        );
      })}
    </div>
  );
};

export const DataSourceTag: React.FC<{status: VerificationStatus}> = ({status}) => {
  const {t} = useTranslation();
  if (status === 'verified') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold bg-[#ECFDF5] text-[#218653] border border-[#BBF7D0] whitespace-nowrap shrink-0">
        <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
        {t('common.verified')}
      </span>
    );
  }
  if (status === 'unverified') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold bg-[#F4F5F7] text-[#6B7280] border border-[#E9E9EC] whitespace-nowrap shrink-0">
        <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
        {t('common.unverified')}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A] whitespace-nowrap shrink-0">
      <FlaskConical className="w-3 h-3 shrink-0" aria-hidden="true" />
      {t('common.demo')}
    </span>
  );
};

export const TrackingStateTag: React.FC<{state: TrackingState}> = ({state}) => {
  const {t} = useTranslation();
  const styles: Record<TrackingState, {cls: string; icon: React.ReactNode; label: string}> = {
    live: {
      cls: 'bg-[#ECFDF5] text-[#218653] border-[#BBF7D0]',
      icon: <Radio className="w-3 h-3 shrink-0" aria-hidden="true" />,
      label: t('tracking.status.live'),
    },
    demo: {
      cls: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
      icon: <FlaskConical className="w-3 h-3 shrink-0" aria-hidden="true" />,
      label: t('tracking.status.demo'),
    },
    delayed: {
      cls: 'bg-[#FFF7ED] text-[#C2410C] border-[#FED7AA]',
      icon: <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />,
      label: t('tracking.status.delayed'),
    },
    stale: {
      cls: 'bg-[#F4F5F7] text-[#6B7280] border-[#E9E9EC]',
      icon: <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />,
      label: t('tracking.status.stale'),
    },
    unavailable: {
      cls: 'bg-[#F4F5F7] text-[#6B7280] border-[#E9E9EC]',
      icon: <WifiOff className="w-3 h-3 shrink-0" aria-hidden="true" />,
      label: t('tracking.status.unavailable'),
    },
  };

  const cfg = styles[state];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold border whitespace-nowrap shrink-0 ${cfg.cls}`}
    >
      {cfg.icon}
      {cfg.label}
    </span>
  );
};

export const AlertSeverityTag: React.FC<{severity: AlertSeverity}> = ({severity}) => {
  const {t} = useTranslation();
  const config: Record<AlertSeverity, {cls: string; icon: React.ReactNode}> = {
    information: {
      cls: 'bg-[#EFF6FF] text-[#3978C6] border-[#BFDBFE]',
      icon: <Info className="w-3 h-3 shrink-0" aria-hidden="true" />,
    },
    minor: {
      cls: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
      icon: <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />,
    },
    major: {
      cls: 'bg-[#FFF0F1] text-[#B91F2C] border-[#FECDD3]',
      icon: <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />,
    },
    critical: {
      cls: 'bg-[#D92332] text-white border-[#B91F2C]',
      icon: <ShieldAlert className="w-3 h-3 shrink-0" aria-hidden="true" />,
    },
  };
  const cfg = config[severity];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold border whitespace-nowrap shrink-0 ${cfg.cls}`}
    >
      {cfg.icon}
      {t(`alerts.severity.${severity}`)}
    </span>
  );
};

export const OfflineBanner: React.FC<{
  isOnline: boolean;
  cachedAt: string | null;
  onRetry?: () => void;
}> = ({isOnline, cachedAt, onRetry}) => {
  const {t} = useTranslation();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-[#FFFBEB] border-b border-[#FDE68A] text-[#92400E] px-4 py-2 text-xs"
    >
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <WifiOff className="w-4 h-4 text-[#D99022] shrink-0" aria-hidden="true" />
          <span className="font-medium">
            {t('common.offlineNotice')}
            {cachedAt ? ` ${t('common.cachedAt')}: ${formatIstTimestamp(cachedAt)}.` : ''}
          </span>
        </div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-[#FCD34D] px-2.5 py-1 text-xs font-semibold text-[#92400E] hover:bg-[#FEF3C7] transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            {t('common.retry')}
          </button>
        )}
      </div>
    </div>
  );
};

export const PWAInstallButton: React.FC<{className?: string; variant?: 'primary' | 'outline'}> = ({
  className = '',
  variant = 'outline',
}) => {
  const {t} = useTranslation();
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIosGuide, setShowIosGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center gap-1.5 rounded-[10px] px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[38px] ${
          variant === 'primary'
            ? 'bg-[#D92332] text-white hover:bg-[#B91F2C]'
            : 'border border-[#E9E9EC] bg-white text-[#202124] hover:border-[#D92332] hover:text-[#D92332]'
        } ${className}`}
      >
        <Download className="w-3.5 h-3.5" aria-hidden="true" />
        {t('common.installApp')}
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIosGuide(true)}
          className={`inline-flex items-center gap-1.5 rounded-[10px] border border-[#E9E9EC] bg-white px-3.5 py-2 text-xs font-semibold text-[#202124] hover:border-[#D92332] hover:text-[#D92332] transition-colors whitespace-nowrap shrink-0 min-h-[38px] ${className}`}
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          {t('common.installIos')}
        </button>

        {showIosGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#202124]/50 p-4"
          >
            <div className="w-full max-w-sm rounded-[20px] bg-white p-6 border border-[#E9E9EC] shadow-xl">
              <div className="flex items-start justify-between gap-4">
                <h3 id="ios-install-title" className="text-base font-bold text-[#202124]">
                  {t('common.installIos')}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIosGuide(false)}
                  aria-label={t('common.close')}
                  className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#202124] hover:bg-[#FAFAFA]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-sm text-[#6B7280] list-decimal list-inside">
                <li>Tap the Share button in the Safari toolbar.</li>
                <li>Scroll down and choose Add to Home Screen.</li>
                <li>Tap Add to launch KMT Saarthi offline anytime.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                className="mt-5 w-full rounded-[12px] bg-[#D92332] py-2.5 text-sm font-semibold text-white hover:bg-[#B91F2C]"
              >
                {t('common.close')}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const EmptyState: React.FC<{
  title: string;
  description?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}> = ({title, description, icon, action}) => (
  <div className="rounded-[18px] border border-[#E9E9EC] bg-white p-7 sm:p-9 text-center">
    {icon && (
      <div className="w-11 h-11 rounded-2xl bg-[#FFF0F1] text-[#D92332] mx-auto mb-3 flex items-center justify-center">
        {icon}
      </div>
    )}
    <p className="text-base font-bold text-[#202124]">{title}</p>
    {description && (
      <p className="mt-1.5 text-xs sm:text-sm text-[#6B7280] max-w-md mx-auto leading-relaxed">
        {description}
      </p>
    )}
    {action && <div className="mt-4 flex justify-center">{action}</div>}
  </div>
);

export const ErrorState: React.FC<{
  title?: string;
  description: string;
  onRetry?: () => void;
}> = ({title, description, onRetry}) => {
  const {t} = useTranslation();
  return (
    <div
      role="alert"
      className="rounded-[18px] border border-[#FECDD3] bg-[#FFF0F1] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-[#D92D3A] shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <p className="text-sm font-bold text-[#991B1B]">
            {title || t('common.errorTitle')}
          </p>
          <p className="mt-0.5 text-xs text-[#B91F2C] leading-relaxed">{description}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center justify-center gap-1.5 rounded-[10px] bg-[#D92332] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B91F2C] shrink-0 min-h-[40px]"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          {t('common.retry')}
        </button>
      )}
    </div>
  );
};

export const SkeletonLoader: React.FC<{variant?: 'list' | 'cards' | 'map'; label?: string}> = ({
  variant = 'list',
  label,
}) => {
  const {t} = useTranslation();
  return (
    <div role="status" aria-live="polite" className="space-y-3 py-4">
      <p className="text-xs font-medium text-[#6B7280]">{label || t('common.loading')}</p>
      {variant === 'cards' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-32 rounded-[18px] bg-[#E9E9EC]/70 animate-pulse" />
          ))}
        </div>
      ) : variant === 'map' ? (
        <div className="h-[380px] rounded-[20px] bg-[#E9E9EC]/70 animate-pulse" />
      ) : (
        <>
          <div className="h-24 rounded-[18px] bg-[#E9E9EC]/70 animate-pulse" />
          <div className="h-24 rounded-[18px] bg-[#E9E9EC]/50 animate-pulse" />
        </>
      )}
    </div>
  );
};

export const LoadingState: React.FC<{label?: string}> = ({label}) => (
  <SkeletonLoader variant="list" label={label} />
);

export const ConfirmDialog: React.FC<{
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({open, title, description, confirmLabel, destructive = false, onConfirm, onCancel}) => {
  const {t} = useTranslation();
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#202124]/50 p-4"
    >
      <div className="w-full max-w-md rounded-[20px] bg-white border border-[#E9E9EC] p-6 shadow-xl">
        <h3 id="confirm-dialog-title" className="text-base font-bold text-[#202124]">
          {title}
        </h3>
        <p className="mt-2 text-sm text-[#6B7280] leading-relaxed">{description}</p>
        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-[12px] border border-[#E9E9EC] bg-white px-4 py-2.5 text-sm font-semibold text-[#202124] hover:bg-[#FAFAFA] min-h-[42px]"
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`rounded-[12px] px-4 py-2.5 text-sm font-semibold text-white min-h-[42px] ${
              destructive
                ? 'bg-[#D92D3A] hover:bg-[#B91F2C]'
                : 'bg-[#D92332] hover:bg-[#B91F2C]'
            }`}
          >
            {confirmLabel || t('common.confirm')}
          </button>
        </div>
      </div>
    </div>
  );
};
