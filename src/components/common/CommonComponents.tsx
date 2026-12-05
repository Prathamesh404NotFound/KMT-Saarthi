import React, {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {AnimatePresence, motion, useReducedMotion} from 'motion/react';
import {
  AlertCircle,
  AlertTriangle,
  Archive,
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
import type {
  AlertSeverity,
  LanguageCode,
  OperatingStatus,
  TrackingState,
  VerificationStatus,
} from '../../models/types';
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
            className={`px-1.5 sm:px-2.5 py-1 text-[11px] sm:text-xs font-semibold rounded-[8px] transition-colors duration-150 whitespace-nowrap shrink-0 min-h-[30px] sm:min-h-[32px] ${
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

/** Standardized compact red route number indicator */
export const RouteBadge: React.FC<{
  routeNumber: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}> = ({routeNumber, size = 'md', className = ''}) => {
  const sizeClasses =
    size === 'sm'
      ? 'px-2 py-0.5 text-[11px] rounded-[6px]'
      : size === 'lg'
        ? 'px-3 py-1.5 text-sm rounded-[9px]'
        : 'px-2.5 py-1 text-xs rounded-[8px]';
  return (
    <span
      className={`inline-flex items-center justify-center font-mono-tabular font-bold bg-[#D92332] text-white shrink-0 whitespace-nowrap tracking-tight ${sizeClasses} ${className}`}
    >
      {routeNumber}
    </span>
  );
};

/** Standardized operating status badge with icon + readable text + semantic colour */
export const OperatingStatusBadge: React.FC<{status: OperatingStatus}> = ({status}) => {
  const {t} = useTranslation();
  const styles: Record<OperatingStatus, {cls: string; icon: React.ReactNode; label: string}> = {
    active: {
      cls: 'bg-[#ECFDF5] text-[#218653] border-[#BBF7D0]',
      icon: <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />,
      label: t('common.active'),
    },
    partial: {
      cls: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
      icon: <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />,
      label: t('common.partial'),
    },
    suspended: {
      cls: 'bg-[#FFF0F1] text-[#B91F2C] border-[#FECDD3]',
      icon: <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />,
      label: t('common.suspended'),
    },
    archived: {
      cls: 'bg-[#F4F5F7] text-[#6B7280] border-[#E9E9EC]',
      icon: <Archive className="w-3 h-3 shrink-0" aria-hidden="true" />,
      label: t('common.archived'),
    },
  };
  const cfg = styles[status] || styles.active;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1 text-[11px] font-bold border whitespace-nowrap shrink-0 capitalize ${cfg.cls}`}
    >
      {cfg.icon}
      <span>{cfg.label}</span>
    </span>
  );
};

export const DataSourceTag: React.FC<{status: VerificationStatus}> = ({status}) => {
  const {t} = useTranslation();
  if (status === 'verified') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1 text-[11px] font-bold bg-[#ECFDF5] text-[#218653] border border-[#BBF7D0] whitespace-nowrap shrink-0">
        <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>{t('common.verified')}</span>
      </span>
    );
  }
  if (status === 'unverified') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1 text-[11px] font-bold bg-[#F4F5F7] text-[#6B7280] border border-[#E9E9EC] whitespace-nowrap shrink-0">
        <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>{t('common.unverified')}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1 text-[11px] font-bold bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A] whitespace-nowrap shrink-0">
      <FlaskConical className="w-3 h-3 shrink-0" aria-hidden="true" />
      <span>{t('common.demo')}</span>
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
      className={`inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1 text-[11px] font-bold border whitespace-nowrap shrink-0 ${cfg.cls}`}
    >
      {cfg.icon}
      <span>{cfg.label}</span>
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
      className={`inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1 text-[11px] font-bold border whitespace-nowrap shrink-0 ${cfg.cls}`}
    >
      {cfg.icon}
      <span>{t(`alerts.severity.${severity}`)}</span>
    </span>
  );
};

/** Standardized Button Primitive with subtle hover & press-scale feedback */
export const Button: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'primary' | 'secondary' | 'outline' | 'destructive';
    size?: 'sm' | 'md' | 'lg';
  }
> = ({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  type = 'button',
  disabled,
  ...rest
}) => {
  const prefersReducedMotion = useReducedMotion();
  const variantClasses: Record<string, string> = {
    primary:
      'bg-[#D92332] text-white border border-[#D92332] hover:bg-[#B91F2C] hover:border-[#B91F2C] shadow-xs',
    secondary:
      'bg-[#F4F5F7] text-[#202124] border border-[#E9E9EC] hover:bg-[#E9E9EC]/70 hover:border-[#D4D4D8]',
    outline:
      'bg-white text-[#202124] border border-[#E9E9EC] hover:border-[#D92332] hover:text-[#D92332] hover:bg-[#FFF0F1]/40',
    destructive:
      'bg-[#FFF0F1] text-[#D92332] border border-[#FECDD3] hover:bg-[#D92332] hover:text-white hover:border-[#D92332]',
  };
  const sizeClasses: Record<string, string> = {
    sm: 'min-h-[38px] px-3.5 py-2 text-xs rounded-[10px]',
    md: 'min-h-[44px] px-4 py-2.5 text-xs sm:text-sm rounded-[12px]',
    lg: 'min-h-[48px] px-6 py-3 text-sm sm:text-base rounded-[14px]',
  };
  return (
    <motion.button
      type={type}
      disabled={disabled}
      whileHover={prefersReducedMotion || disabled ? undefined : {scale: 1.015}}
      whileTap={prefersReducedMotion || disabled ? undefined : {scale: 0.975}}
      transition={{duration: 0.15}}
      className={`inline-flex items-center justify-center gap-2 font-semibold transition-colors duration-150 disabled:opacity-55 disabled:pointer-events-none disabled:cursor-not-allowed whitespace-nowrap shrink-0 ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      {...(rest as React.ComponentProps<typeof motion.button>)}
    >
      {children}
    </motion.button>
  );
};

/** Standardized Segmented Filter / Tab Control */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className = '',
}: {
  options: Array<{id: T; label: string; icon?: React.ReactNode}>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`inline-flex items-center rounded-[12px] bg-[#F4F5F7] p-1 border border-[#E9E9EC] ${className}`}
    >
      {options.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.id)}
            className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-[9px] text-xs font-semibold transition-colors duration-150 min-h-[36px] whitespace-nowrap ${
              active
                ? 'bg-[#D92332] text-white shadow-xs'
                : 'text-[#6B7280] hover:text-[#202124]'
            }`}
          >
            {opt.icon}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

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

export type SkeletonVariant =
  | 'list'
  | 'cards'
  | 'map'
  | 'stops'
  | 'routes'
  | 'journey'
  | 'bus-panel'
  | 'alerts';

export const SkeletonLoader: React.FC<{
  variant?: SkeletonVariant;
  label?: string;
  count?: number;
}> = ({variant = 'list', label, count}) => {
  const {t} = useTranslation();

  if (variant === 'stops') {
    const items = Array.from({length: count ?? 6}, (_, i) => i);
    return (
      <div role="status" aria-live="polite" data-testid="skeleton-stops" className="space-y-3">
        <span className="sr-only">{label || t('common.loading')}</span>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((n) => (
            <div
              key={n}
              className="rounded-[18px] border border-[#E9E9EC] bg-white p-4 sm:p-5 space-y-3.5"
            >
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#E9E9EC]/70 shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-3/4 rounded-md bg-[#E9E9EC]/80" />
                  <div className="h-3 w-1/2 rounded-md bg-[#E9E9EC]/60" />
                </div>
              </div>
              <div className="pt-2.5 border-t border-[#E9E9EC] flex items-center justify-between">
                <div className="h-3 w-24 rounded-md bg-[#E9E9EC]/60" />
                <div className="h-5 w-16 rounded-md bg-[#E9E9EC]/60" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (variant === 'routes') {
    const items = Array.from({length: count ?? 4}, (_, i) => i);
    return (
      <div role="status" aria-live="polite" data-testid="skeleton-routes" className="space-y-3">
        <span className="sr-only">{label || t('common.loading')}</span>
        {items.map((n) => (
          <div
            key={n}
            className="rounded-[18px] border border-[#E9E9EC] bg-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5"
          >
            <div className="space-y-2.5 flex-1">
              <div className="flex items-center gap-2.5">
                <div className="h-6 w-12 rounded-[8px] bg-[#E9E9EC]/80" />
                <div className="h-4 w-48 rounded-md bg-[#E9E9EC]/80" />
              </div>
              <div className="h-3.5 w-60 rounded-md bg-[#E9E9EC]/60" />
              <div className="h-3 w-32 rounded-md bg-[#E9E9EC]/50" />
            </div>
            <div className="flex items-center gap-2">
              <div className="h-6 w-16 rounded-[8px] bg-[#E9E9EC]/60" />
              <div className="h-6 w-20 rounded-[8px] bg-[#E9E9EC]/60" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'journey') {
    const items = Array.from({length: count ?? 2}, (_, i) => i);
    return (
      <div role="status" aria-live="polite" data-testid="skeleton-journey" className="space-y-3.5">
        <span className="sr-only">{label || t('common.loading')}</span>
        {items.map((n) => (
          <div
            key={n}
            className="rounded-[18px] border border-[#E9E9EC] bg-white p-4 sm:p-5 space-y-3.5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-2 flex-1">
                <div className="h-4 w-40 rounded-md bg-[#E9E9EC]/80" />
                <div className="h-5 w-16 rounded-md bg-[#E9E9EC]/70" />
                <div className="h-4 w-44 rounded-md bg-[#E9E9EC]/80" />
              </div>
              <div className="space-y-1.5 text-right">
                <div className="h-4 w-16 rounded-md bg-[#E9E9EC]/80 ml-auto" />
                <div className="h-3 w-12 rounded-md bg-[#E9E9EC]/60 ml-auto" />
              </div>
            </div>
            <div className="pt-2.5 border-t border-[#E9E9EC] flex items-center justify-between">
              <div className="h-5 w-20 rounded-md bg-[#E9E9EC]/60" />
              <div className="h-9 w-24 rounded-[10px] bg-[#E9E9EC]/70" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'bus-panel') {
    return (
      <div
        role="status"
        aria-live="polite"
        data-testid="skeleton-bus-panel"
        className="space-y-4 py-1"
      >
        <span className="sr-only">{label || t('common.loading')}</span>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="h-7 w-12 rounded-lg bg-[#E9E9EC]/80" />
            <div className="space-y-1.5">
              <div className="h-4 w-32 rounded-md bg-[#E9E9EC]/80" />
              <div className="h-3 w-24 rounded-md bg-[#E9E9EC]/60" />
            </div>
          </div>
          <div className="h-6 w-16 rounded-[8px] bg-[#E9E9EC]/70" />
        </div>
        <div className="grid grid-cols-2 gap-3 border-t border-[#E9E9EC] pt-3">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="space-y-1.5">
              <div className="h-3 w-16 rounded bg-[#E9E9EC]/60" />
              <div className="h-4 w-24 rounded bg-[#E9E9EC]/80" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (variant === 'alerts') {
    const items = Array.from({length: count ?? 3}, (_, i) => i);
    return (
      <div role="status" aria-live="polite" data-testid="skeleton-alerts" className="space-y-3.5">
        <span className="sr-only">{label || t('common.loading')}</span>
        {items.map((n) => (
          <div
            key={n}
            className="rounded-[18px] border border-[#E9E9EC] bg-white p-4 sm:p-5 flex items-start gap-3.5"
          >
            <div className="w-9 h-9 rounded-xl bg-[#E9E9EC]/75 shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="flex items-center justify-between">
                <div className="h-5 w-24 rounded-md bg-[#E9E9EC]/70" />
                <div className="h-3 w-20 rounded-md bg-[#E9E9EC]/50" />
              </div>
              <div className="h-4 w-3/4 rounded-md bg-[#E9E9EC]/80" />
              <div className="h-3.5 w-full rounded-md bg-[#E9E9EC]/60" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div role="status" aria-live="polite" className="space-y-3 py-4">
      <p className="text-xs font-medium text-[#6B7280]">{label || t('common.loading')}</p>
      {variant === 'cards' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-32 rounded-[18px] bg-[#E9E9EC]/65" />
          ))}
        </div>
      ) : variant === 'map' ? (
        <div className="h-[380px] rounded-[20px] bg-[#E9E9EC]/65" />
      ) : (
        <>
          <div className="h-24 rounded-[18px] bg-[#E9E9EC]/65" />
          <div className="h-24 rounded-[18px] bg-[#E9E9EC]/45" />
        </>
      )}
    </div>
  );
};

export const LoadingState: React.FC<{label?: string; variant?: SkeletonVariant}> = ({
  label,
  variant = 'list',
}) => <SkeletonLoader variant={variant} label={label} />;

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
  const prefersReducedMotion = useReducedMotion();

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <motion.div
            initial={{opacity: 0}}
            animate={{opacity: 1}}
            exit={{opacity: 0}}
            transition={{duration: 0.16, ease: 'easeOut'}}
            className="fixed inset-0 bg-[#202124]/45 backdrop-blur-[1px]"
            onClick={onCancel}
          />
          <motion.div
            initial={prefersReducedMotion ? {opacity: 0} : {opacity: 0, scale: 0.96, y: 8}}
            animate={{opacity: 1, scale: 1, y: 0}}
            exit={prefersReducedMotion ? {opacity: 0} : {opacity: 0, scale: 0.97, y: 6}}
            transition={{duration: 0.18, ease: 'easeOut'}}
            className="relative z-10 w-full max-w-md rounded-[20px] bg-white border border-[#E9E9EC] p-6 shadow-xl"
          >
            <h3 id="confirm-dialog-title" className="text-base font-bold text-[#202124]">
              {title}
            </h3>
            <p className="mt-2 text-sm text-[#6B7280] leading-relaxed">{description}</p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onCancel}
                className="rounded-[12px] border border-[#E9E9EC] bg-white px-4 py-2.5 text-sm font-semibold text-[#202124] hover:bg-[#FAFAFA] transition-colors min-h-[42px]"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={onConfirm}
                className={`rounded-[12px] px-4 py-2.5 text-sm font-semibold text-white transition-colors min-h-[42px] ${
                  destructive
                    ? 'bg-[#D92D3A] hover:bg-[#B91F2C]'
                    : 'bg-[#D92332] hover:bg-[#B91F2C]'
                }`}
              >
                {confirmLabel || t('common.confirm')}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
