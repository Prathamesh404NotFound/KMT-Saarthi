import React, {useState} from 'react';
import {Link, Navigate, useNavigate} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {ArrowLeft, Bus, Lock, ShieldCheck, Sparkles, User, Wrench} from 'lucide-react';
import {useAuth, type UserRole} from '../../context/AuthContext';
import {AppLogo, LoadingState} from '../../components/common/CommonComponents';

export const AdminLoginPage: React.FC = () => {
  const {t} = useTranslation();
  const navigate = useNavigate();
  const {admin, authStatus, isCheckingStatus, login, bootstrapAdmin, loginAsDemoRole} = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [demoLoadingRole, setDemoLoadingRole] = useState<UserRole | null>(null);

  if (admin) {
    const dest =
      admin.role === 'passenger' ? '/' : admin.role === 'driver' ? '/driver' : '/admin';
    return <Navigate to={dest} replace />;
  }

  const isUnclaimed = authStatus?.mode === 'unclaimed';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError('Enter both email address and password.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (isUnclaimed && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    const res = isUnclaimed
      ? await bootstrapAdmin(email.trim(), password)
      : await login(email.trim(), password);
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error || 'Authentication failed.');
      return;
    }
    navigate('/admin', {replace: true});
  };

  const handleDemoLogin = async (role: UserRole) => {
    setError(null);
    setDemoLoadingRole(role);
    const res = await loginAsDemoRole(role);
    setDemoLoadingRole(null);

    if (!res.ok) {
      setError(res.error || 'Demo login failed.');
      return;
    }
    const dest = role === 'passenger' ? '/' : role === 'driver' ? '/driver' : '/admin';
    navigate(dest, {replace: true});
  };

  const demoRoles: Array<{
    role: UserRole;
    title: string;
    badge: string;
    description: string;
    icon: React.ComponentType<{className?: string}>;
  }> = [
    {
      role: 'passenger',
      title: 'Demo Passenger',
      badge: 'Commuter Role',
      description: 'Explore live bus tracking, route finder, stops & schedules as a commuter.',
      icon: User,
    },
    {
      role: 'driver',
      title: 'Demo Bus Driver',
      badge: 'Bus Driver Role',
      description: 'Open dedicated Driver Console to view your assigned bus & broadcast live phone GPS.',
      icon: Bus,
    },
    {
      role: 'operator',
      title: 'Demo Operator',
      badge: 'Dispatcher Role',
      description: 'Manage driver-to-bus assignments, live telemetry, schedules & service alerts.',
      icon: Wrench,
    },
    {
      role: 'admin',
      title: 'Demo Administrator',
      badge: 'Full Admin Role',
      description: 'Full access to driver assignments, routes, stops, fleet, import/export & settings.',
      icon: ShieldCheck,
    },
  ];

  return (
    <div className="min-h-screen bg-[#FAFAFA] flex flex-col justify-center py-10 px-4">
      <div className="max-w-lg w-full mx-auto space-y-5">
        <div className="flex items-center justify-between">
          <AppLogo />
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B7280] hover:text-[#D92332] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            {t('admin.nav.passengerView')}
          </Link>
        </div>

        {/* Non-compulsory guest access notice banner */}
        <div className="rounded-[16px] border border-[#FECDD3] bg-[#FFF0F1]/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Bus className="w-4 h-4 text-[#D92332] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-xs text-[#202124]">
              <p className="font-bold text-[#D92332]">Passenger access requires no login</p>
              <p className="text-[#6B7280] mt-0.5">
                Commuters can use KMT Saarthi live tracking, routes, stops, and journey planner immediately as a guest.
              </p>
            </div>
          </div>
          <Link
            to="/"
            data-testid="continue-without-login"
            className="inline-flex items-center justify-center rounded-[10px] bg-white border border-[#D92332]/40 px-3 py-2 text-xs font-bold text-[#D92332] hover:bg-[#D92332] hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Continue as Guest
          </Link>
        </div>

        {/* Staff / Demo Access for All Roles */}
        <div className="rounded-[20px] border border-[#E9E9EC] bg-white p-5 sm:p-6 shadow-[0_6px_20px_rgba(32,33,36,0.06)] space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-[#FFF0F1] text-[#D92332] flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-[#202124]">Staff / Demo Access (All Roles)</h2>
                <p className="text-xs text-[#6B7280]">
                  One-click instant role preview for Bus Driver, Operator, Administrator, or Commuter
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5">
            {demoRoles.map((item) => {
              const Icon = item.icon;
              const isLoading = demoLoadingRole === item.role;
              return (
                <button
                  key={item.role}
                  type="button"
                  disabled={submitting || demoLoadingRole !== null}
                  onClick={() => void handleDemoLogin(item.role)}
                  data-testid={`demo-login-${item.role}`}
                  className="w-full text-left rounded-[14px] border border-[#E9E9EC] bg-[#FAFAFA] hover:bg-[#FFF0F1]/60 hover:border-[#D92332] p-3.5 transition-all flex items-center justify-between gap-3 group disabled:opacity-60"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="w-10 h-10 rounded-xl bg-white border border-[#E9E9EC] group-hover:border-[#FECDD3] group-hover:bg-[#FFF0F1] text-[#D92332] flex items-center justify-center shrink-0 transition-colors">
                      <Icon className="w-5 h-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#202124] group-hover:text-[#D92332] transition-colors">
                          {isLoading ? `Signing in as ${item.title}…` : item.title}
                        </span>
                        <span className="rounded-md bg-[#FFF0F1] border border-[#FECDD3] px-2 py-0.5 text-[10px] font-bold text-[#D92332]">
                          {item.badge}
                        </span>
                      </div>
                      <p className="text-xs text-[#6B7280] mt-0.5 leading-snug">
                        {item.description}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-[10px] bg-[#D92332] px-3 py-1.5 text-xs font-semibold text-white group-hover:bg-[#B91F2C] transition-colors">
                    {isLoading ? 'Loading…' : 'Demo Login'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Standard Email & Password Login Card */}
        <div className="rounded-[20px] border border-[#E9E9EC] bg-white p-6 sm:p-7 shadow-[0_6px_20px_rgba(32,33,36,0.06)] space-y-5">
          {isCheckingStatus ? (
            <LoadingState label="Checking authentication status…" />
          ) : (
            <>
              <div className="space-y-1.5">
                <div className="flex items-center gap-2.5 text-[#202124]">
                  <span className="w-9 h-9 rounded-full bg-[#FFF0F1] flex items-center justify-center shrink-0">
                    {isUnclaimed ? (
                      <ShieldCheck className="w-5 h-5 text-[#D92332]" aria-hidden="true" />
                    ) : (
                      <Lock className="w-5 h-5 text-[#D92332]" aria-hidden="true" />
                    )}
                  </span>
                  <h1 className="text-lg font-bold tracking-tight">
                    {isUnclaimed ? t('admin.bootstrapTitle') : 'Staff Access — Sign In'}
                  </h1>
                </div>
                <p className="text-xs text-[#6B7280] leading-relaxed">
                  {isUnclaimed
                    ? t('admin.bootstrapDesc')
                    : 'Authorised KMT staff can sign in with registered credentials, or use Staff / Demo Access above.'}
                </p>
              </div>

              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                <div>
                  <label
                    htmlFor="admin-email"
                    className="block text-xs font-semibold text-[#202124] mb-1.5"
                  >
                    {t('admin.emailLabel')}
                  </label>
                  <input
                    id="admin-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@kmt-saarthi.local"
                    className="w-full min-h-[44px] rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3.5 py-2 text-sm text-[#202124] focus:border-[#D92332] focus:outline-none transition-colors"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-password"
                    className="block text-xs font-semibold text-[#202124] mb-1.5"
                  >
                    {t('admin.passwordLabel')}
                  </label>
                  <input
                    id="admin-password"
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full min-h-[44px] rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3.5 py-2 text-sm text-[#202124] focus:border-[#D92332] focus:outline-none transition-colors"
                  />
                </div>

                {isUnclaimed && (
                  <div>
                    <label
                      htmlFor="admin-confirm-password"
                      className="block text-xs font-semibold text-[#202124] mb-1.5"
                    >
                      {t('admin.confirmPasswordLabel')}
                    </label>
                    <input
                      id="admin-confirm-password"
                      type="password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full min-h-[44px] rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3.5 py-2 text-sm text-[#202124] focus:border-[#D92332] focus:outline-none transition-colors"
                    />
                  </div>
                )}

                {error && (
                  <p
                    role="alert"
                    className="rounded-[12px] bg-[#FFF0F1] border border-[#F5C2C7] px-3 py-2.5 text-xs font-medium text-[#B91F2C]"
                  >
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting || demoLoadingRole !== null}
                  className="w-full rounded-[12px] bg-[#D92332] py-3 text-sm font-semibold text-white hover:bg-[#B91F2C] disabled:opacity-60 transition-colors min-h-[46px] shadow-xs"
                >
                  {submitting
                    ? 'Verifying…'
                    : isUnclaimed
                      ? t('admin.claimAdmin')
                      : t('admin.signIn')}
                </button>
              </form>
            </>
          )}
        </div>

        <p className="text-center text-xs text-[#6B7280]">
          {t('brand.disclaimer')}
        </p>
      </div>
    </div>
  );
};
