import React, {useState} from 'react';
import {Link, NavLink, Outlet, useLocation} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {MotionConfig} from 'motion/react';
import {
  Bell,
  ChevronRight,
  Compass,
  FlaskConical,
  Home,
  Info,
  LogIn,
  LogOut,
  MapPin,
  MoreHorizontal,
  Navigation,
  Route as RouteIcon,
  ShieldCheck,
  User,
} from 'lucide-react';
import {
  AppLogo,
  LanguageSwitcher,
  OfflineBanner,
  PWAInstallButton,
} from '../common/CommonComponents';
import {BottomSheet} from '../common/Overlays';
import {useTransit} from '../../context/TransitContext';
import {useAuth} from '../../context/AuthContext';
import {isAlertCurrentlyActive} from '../../lib/time';

export const AppShell: React.FC = () => {
  const {t} = useTranslation();
  const location = useLocation();
  const {alerts, isOnline, cachedAt, settings, refreshTransitData} = useTransit();
  const {admin, logout} = useAuth();
  const [moreOpen, setMoreOpen] = useState(false);

  const activeAlertsCount = alerts.filter((a) => isAlertCurrentlyActive(a)).length;

  const desktopNavItems = [
    {to: '/', label: t('nav.home'), icon: Home, end: true},
    {to: '/track', label: t('nav.track'), icon: Navigation, end: false},
    {to: '/plan', label: t('nav.plan'), icon: Compass, end: false},
    {to: '/stops', label: t('nav.stops'), icon: MapPin, end: false},
    {to: '/routes', label: t('nav.routes'), icon: RouteIcon, end: false},
  ];

  const mobilePrimaryTabs = [
    {to: '/', label: t('nav.home'), icon: Home, end: true},
    {to: '/track', label: t('nav.track'), icon: Navigation, end: false},
    {to: '/plan', label: t('nav.plan'), icon: Compass, end: false},
    {to: '/stops', label: t('nav.stops'), icon: MapPin, end: false},
  ];

  const isMoreRouteActive =
    location.pathname.startsWith('/routes') ||
    location.pathname.startsWith('/alerts') ||
    location.pathname.startsWith('/about');

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-[#202124]">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-xl focus:bg-[#D92332] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
        >
          Skip to main content
        </a>

        {/* Clean White Top Header */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E9E9EC]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-7 h-14 md:h-16 flex items-center justify-between gap-4">
            <Link to="/" aria-label={t('brand.name')} className="shrink-0">
              <AppLogo compact />
            </Link>

            <nav
              aria-label="Primary passenger navigation"
              className="hidden md:flex items-center gap-7 text-sm font-semibold text-[#6B7280]"
            >
              {desktopNavItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({isActive}) =>
                    `py-4 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                      isActive
                        ? 'text-[#D92332] border-[#D92332]'
                        : 'border-transparent hover:text-[#202124]'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>

            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              <LanguageSwitcher compact />

              {/* Login button / active session control on the left side of Alert */}
              {!admin ? (
                <Link
                  to="/login"
                  data-testid="header-login-button"
                  aria-label="Login"
                  className="inline-flex items-center justify-center gap-1.5 rounded-[10px] border border-[#D92332] bg-[#FFF0F1]/70 px-3 py-2 text-xs font-semibold text-[#D92332] hover:bg-[#D92332] hover:text-white transition-colors min-h-[38px] whitespace-nowrap shrink-0"
                >
                  <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Login</span>
                </Link>
              ) : (
                <div className="inline-flex items-center gap-1.5 shrink-0" data-testid="header-user-session">
                  {admin.role === 'admin' || admin.role === 'operator' ? (
                    <Link
                      to="/admin"
                      className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#D92332]/30 bg-[#FFF0F1] px-2.5 py-2 text-xs font-semibold text-[#D92332] hover:bg-[#D92332] hover:text-white transition-colors min-h-[38px] whitespace-nowrap"
                    >
                      <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="capitalize">{admin.role}</span>
                    </Link>
                  ) : admin.role === 'driver' ? (
                    <Link
                      to="/driver"
                      className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#D92332]/30 bg-[#FFF0F1] px-2.5 py-2 text-xs font-semibold text-[#D92332] hover:bg-[#D92332] hover:text-white transition-colors min-h-[38px] whitespace-nowrap"
                    >
                      <Navigation className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Driver Console</span>
                    </Link>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#E9E9EC] bg-[#FAFAFA] px-2.5 py-2 text-xs font-semibold text-[#202124] min-h-[38px] whitespace-nowrap">
                      <User className="w-4 h-4 text-[#D92332] shrink-0" aria-hidden="true" />
                      <span className="hidden sm:inline">{admin.displayName || 'Passenger'}</span>
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => void logout()}
                    data-testid="header-logout-button"
                    aria-label="Sign out"
                    title="Sign out"
                    className="inline-flex items-center justify-center rounded-[10px] border border-[#E9E9EC] bg-white px-2.5 py-2 text-xs font-semibold text-[#6B7280] hover:border-[#D92332]/50 hover:text-[#D92332] transition-colors min-h-[38px] min-w-[38px]"
                  >
                    <LogOut className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              )}

              <Link
                to="/alerts"
                data-testid="header-alerts-button"
                aria-label={`${t('nav.alerts')} (${activeAlertsCount})`}
                className="relative inline-flex items-center justify-center gap-1.5 rounded-[10px] border border-[#E9E9EC] bg-white px-2.5 py-2 text-xs font-semibold text-[#202124] hover:border-[#D92332]/50 hover:bg-[#FFF0F1]/40 transition-colors min-h-[38px] min-w-[38px] whitespace-nowrap shrink-0"
              >
                <Bell className="w-4 h-4 text-[#202124]" aria-hidden="true" />
                <span className="hidden sm:inline">{t('nav.alerts')}</span>
                {activeAlertsCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[#D92332] text-white font-mono-tabular text-[10px] font-bold">
                    {activeAlertsCount}
                  </span>
                )}
              </Link>
              <div className="hidden lg:block">
                <PWAInstallButton />
              </div>
            </div>
          </div>
        </header>

        {/* Honest Offline Banner */}
        <OfflineBanner
          isOnline={isOnline}
          cachedAt={cachedAt}
          onRetry={() => void refreshTransitData()}
        />

        {/* Transparent Non-Sticky Demo Notice */}
        {settings.demoModeEnabled && (
          <div className="bg-[#FFFBEB] border-b border-[#FDE68A] px-4 py-1.5 text-xs text-[#92400E]">
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FlaskConical className="w-3.5 h-3.5 text-[#D99022] shrink-0" aria-hidden="true" />
                <span>{t('brand.demoBanner')}</span>
              </div>
              <Link
                to="/about"
                className="font-semibold text-[#B45309] hover:underline whitespace-nowrap shrink-0"
              >
                {t('nav.about')}
              </Link>
            </div>
          </div>
        )}

        {settings.announcement && (
          <div className="bg-[#FFF0F1] border-b border-[#FECDD3] px-4 py-2 text-xs sm:text-sm text-[#B91F2C] font-medium">
            <div className="max-w-7xl mx-auto">{settings.announcement}</div>
          </div>
        )}

        <main id="main-content" className="flex-1 pb-24 md:pb-8">
          <Outlet />
        </main>

        {/* Clean Minimal Desktop Footer */}
        <footer className="hidden md:block border-t border-[#E9E9EC] bg-white">
          <div className="max-w-7xl mx-auto px-6 py-6 flex flex-wrap items-center justify-between gap-4 text-xs text-[#6B7280]">
            <div className="space-y-1">
              <p className="font-semibold text-[#202124]">{t('brand.disclaimer')}</p>
              <p>
                {t('brand.name')} · {t('brand.tagline')}
              </p>
            </div>
            <div className="flex items-center gap-6 font-medium">
              <Link to="/routes" className="hover:text-[#D92332] transition-colors">
                {t('nav.routes')}
              </Link>
              <Link to="/alerts" className="hover:text-[#D92332] transition-colors">
                {t('nav.alerts')}
              </Link>
              <Link to="/about" className="hover:text-[#D92332] transition-colors">
                {t('nav.about')}
              </Link>
              <Link to="/admin" className="hover:text-[#D92332] transition-colors">
                {t('nav.admin')}
              </Link>
            </div>
          </div>
        </footer>

        {/* Mobile Fixed Bottom Tab Bar: Home | Track | Plan | Stops | More */}
        <nav
          aria-label="Mobile bottom navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E9E9EC] pb-safe"
        >
          <div className="grid grid-cols-5 h-16">
            {mobilePrimaryTabs.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({isActive}) =>
                    `relative flex flex-col items-center justify-center gap-1 min-h-[44px] text-[11px] transition-colors ${
                      isActive
                        ? 'text-[#D92332] font-bold'
                        : 'text-[#6B7280] font-medium hover:text-[#202124]'
                    }`
                  }
                >
                  {({isActive}) => (
                    <>
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute top-0 w-8 h-0.5 rounded-full bg-[#D92332]"
                        />
                      )}
                      <Icon className="w-5 h-5" aria-hidden="true" />
                      <span className="truncate max-w-full px-1">{item.label}</span>
                    </>
                  )}
                </NavLink>
              );
            })}

            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-expanded={moreOpen}
              className={`relative flex flex-col items-center justify-center gap-1 min-h-[44px] text-[11px] transition-colors ${
                isMoreRouteActive || moreOpen
                  ? 'text-[#D92332] font-bold'
                  : 'text-[#6B7280] font-medium hover:text-[#202124]'
              }`}
            >
              {isMoreRouteActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 w-8 h-0.5 rounded-full bg-[#D92332]"
                />
              )}
              <MoreHorizontal className="w-5 h-5" aria-hidden="true" />
              <span className="truncate max-w-full px-1">{t('nav.more')}</span>
            </button>
          </div>
        </nav>

        {/* Mobile "More" Sheet */}
        <BottomSheet
          open={moreOpen}
          onClose={() => setMoreOpen(false)}
          title={t('nav.moreTitle')}
        >
          <div className="space-y-2">
            {[
              {
                to: '/routes',
                label: t('home.shortcutRoutesTitle'),
                desc: t('home.shortcutRoutesDesc'),
                icon: RouteIcon,
              },
              {
                to: '/alerts',
                label: t('alerts.title'),
                desc: t('home.shortcutAlertsDesc'),
                icon: Bell,
                badge: activeAlertsCount > 0 ? activeAlertsCount : undefined,
              },
              {
                to: '/about',
                label: t('about.title'),
                desc: t('brand.disclaimer'),
                icon: Info,
              },
              {
                to: '/admin',
                label: t('about.adminPortalLink'),
                desc: 'Authorised staff fleet, route & alert management',
                icon: ShieldCheck,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMoreOpen(false)}
                  className="flex items-center justify-between gap-3 rounded-[16px] border border-[#E9E9EC] bg-[#FAFAFA] hover:bg-[#FFF0F1]/60 hover:border-[#FECDD3] p-3.5 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-10 h-10 rounded-xl bg-[#FFF0F1] text-[#D92332] flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-bold text-[#202124] truncate">{item.label}</p>
                        {item.badge !== undefined && (
                          <span className="rounded-full bg-[#D92332] px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                            {item.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#6B7280] line-clamp-1">{item.desc}</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#9298A2] shrink-0" aria-hidden="true" />
                </Link>
              );
            })}

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <PWAInstallButton variant="primary" className="w-full justify-center" />
            </div>
          </div>
        </BottomSheet>
      </div>
    </MotionConfig>
  );
};
