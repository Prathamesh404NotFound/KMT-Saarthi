import React, {useState} from 'react';
import {Link, NavLink, Outlet, useLocation, useNavigate} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {AnimatePresence, MotionConfig, motion, useReducedMotion} from 'motion/react';
import {
  Activity,
  Bell,
  Bus,
  CalendarClock,
  ExternalLink,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Route as RouteIcon,
  Settings,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import {AppLogo, LanguageSwitcher} from '../common/CommonComponents';
import {useAuth} from '../../context/AuthContext';
import {useTransit} from '../../context/TransitContext';

export const AdminLayout: React.FC = () => {
  const {t} = useTranslation();
  const {admin, logout} = useAuth();
  const {settings} = useTransit();
  const navigate = useNavigate();
  const location = useLocation();
  const prefersReducedMotion = useReducedMotion();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const navGroups = [
    {
      id: 'fleet',
      heading: 'Fleet Management',
      items: [
        {to: '/admin/buses', label: t('admin.nav.buses'), icon: Bus, end: false},
        {to: '/admin/routes', label: t('admin.nav.routes'), icon: RouteIcon, end: false},
        {to: '/admin/stops', label: t('admin.nav.stops'), icon: MapPin, end: false},
        {to: '/admin/assignments', label: 'Driver Assignments', icon: UserCheck, end: false},
      ],
    },
    {
      id: 'operations',
      heading: 'Operations',
      items: [
        {to: '/admin/schedules', label: t('admin.nav.schedules'), icon: CalendarClock, end: false},
        {to: '/admin/alerts', label: t('admin.nav.alerts'), icon: Bell, end: false},
      ],
    },
    {
      id: 'data-settings',
      heading: 'Data & Settings',
      items: [
        {to: '/admin/telemetry', label: t('admin.nav.telemetry'), icon: Activity, end: false},
        {to: '/admin/import', label: t('admin.nav.importExport'), icon: Upload, end: false},
        {to: '/admin/settings', label: t('admin.nav.settings'), icon: Settings, end: false},
      ],
    },
  ];

  const handleSignOut = async () => {
    await logout();
    navigate('/admin/login', {replace: true});
  };

  const renderLinks = (onSelect?: () => void) => (
    <nav aria-label="Administration navigation" data-testid="admin-grouped-nav" className="space-y-4">
      <div>
        <NavLink
          to="/admin"
          end
          onClick={onSelect}
          className={({isActive}) =>
            `flex items-center gap-3 rounded-[12px] px-3.5 py-2.5 text-sm font-semibold transition-colors ${
              isActive
                ? 'bg-[#D92332] text-white shadow-xs'
                : 'text-[#6B7280] hover:bg-[#FFF0F1]/70 hover:text-[#D92332]'
            }`
          }
        >
          <LayoutDashboard className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{t('admin.nav.overview')}</span>
        </NavLink>
      </div>

      {navGroups.map((group) => (
        <div key={group.id} data-testid={`admin-nav-group-${group.id}`} className="space-y-1">
          <p className="px-3.5 pt-1 pb-0.5 text-[11px] font-bold uppercase tracking-wider text-[#9298A2]">
            {group.heading}
          </p>
          {group.items.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onSelect}
                className={({isActive}) =>
                  `flex items-center gap-3 rounded-[12px] px-3.5 py-2 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-[#D92332] text-white shadow-xs'
                      : 'text-[#6B7280] hover:bg-[#FFF0F1]/70 hover:text-[#D92332]'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      ))}
    </nav>
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex bg-[#FAFAFA] text-[#202124]">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex lg:w-64 lg:flex-col border-r border-[#E9E9EC] bg-white shrink-0">
          <div className="h-16 px-5 flex items-center border-b border-[#E9E9EC]">
            <Link to="/admin">
              <AppLogo compact />
            </Link>
          </div>

          <div className="flex-1 overflow-y-auto p-4">{renderLinks()}</div>

          <div className="p-4 border-t border-[#E9E9EC] space-y-3">
            <Link
              to="/"
              className="flex items-center justify-between rounded-[12px] border border-[#E9E9EC] px-3 py-2.5 text-xs font-semibold text-[#202124] hover:border-[#D92332] hover:text-[#D92332] transition-colors"
            >
              <span>{t('admin.nav.passengerView')}</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
            <div className="text-xs text-[#6B7280] truncate px-1" title={admin?.email}>
              {admin?.email}
            </div>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-[12px] border border-[#E9E9EC] bg-white px-3 py-2.5 text-xs font-semibold text-[#202124] hover:bg-[#FFF0F1] hover:text-[#D92332] hover:border-[#FECDD3] transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              {t('admin.signOut')}
            </button>
          </div>
        </aside>

        {/* Mobile Drawer */}
        <AnimatePresence>
          {drawerOpen && (
            <div className="fixed inset-0 z-50 lg:hidden flex">
              <motion.div
                initial={{opacity: 0}}
                animate={{opacity: 1}}
                exit={{opacity: 0}}
                transition={{duration: 0.16, ease: 'easeOut'}}
                className="fixed inset-0 bg-[#202124]/45 backdrop-blur-[1px]"
                onClick={() => setDrawerOpen(false)}
              />
              <motion.div
                initial={prefersReducedMotion ? {opacity: 0} : {x: '-100%'}}
                animate={{x: 0, opacity: 1}}
                exit={prefersReducedMotion ? {opacity: 0} : {x: '-100%'}}
                transition={{duration: 0.2, ease: [0.16, 1, 0.3, 1]}}
                className="relative z-10 w-72 max-w-[85vw] bg-white h-full flex flex-col border-r border-[#E9E9EC] shadow-xl"
              >
                <div className="h-14 px-4 flex items-center justify-between border-b border-[#E9E9EC]">
                  <AppLogo compact />
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    aria-label={t('common.close')}
                    className="p-2 rounded-xl text-[#6B7280] hover:bg-[#FAFAFA]"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto p-4">
                  {renderLinks(() => setDrawerOpen(false))}
                </div>
                <div className="p-4 border-t border-[#E9E9EC] space-y-2">
                  <Link
                    to="/"
                    className="flex items-center justify-between rounded-[12px] border border-[#E9E9EC] px-3 py-2.5 text-xs font-semibold text-[#202124]"
                  >
                    <span>{t('admin.nav.passengerView')}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-[12px] border border-[#E9E9EC] px-3 py-2.5 text-xs font-semibold text-[#202124]"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    {t('admin.signOut')}
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Main Content */}
        <div className="flex-1 flex flex-col min-w-0">
          <header className="sticky top-0 z-20 h-14 lg:h-16 bg-white/95 backdrop-blur-md border-b border-[#E9E9EC] px-4 lg:px-6 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open admin menu"
                className="lg:hidden p-2 rounded-xl border border-[#E9E9EC] text-[#202124] hover:bg-[#FAFAFA]"
              >
                <Menu className="w-5 h-5" />
              </button>
              <h1 className="text-sm sm:text-base font-bold text-[#202124] truncate">
                {t('admin.title')}
              </h1>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {settings.demoModeEnabled && (
                <span className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A] whitespace-nowrap">
                  <FlaskConical className="w-3.5 h-3.5" aria-hidden="true" />
                  Demo Dataset
                </span>
              )}
              <LanguageSwitcher compact />
            </div>
          </header>

          <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
            <motion.div
              key={location.pathname}
              initial={prefersReducedMotion ? false : {opacity: 0, y: 6}}
              animate={{opacity: 1, y: 0}}
              transition={{duration: 0.16, ease: 'easeOut'}}
            >
              <Outlet />
            </motion.div>
          </main>
        </div>
      </div>
    </MotionConfig>
  );
};
