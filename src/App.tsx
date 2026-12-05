import React, {Component, Suspense, lazy} from 'react';
import {BrowserRouter, Navigate, Route, Routes, useLocation} from 'react-router-dom';
import {AuthProvider, useAuth} from './context/AuthContext';
import {TransitProvider} from './context/TransitContext';
import {AppShell} from './components/layout/AppShell';
import {AdminLayout} from './components/layout/AdminLayout';
import {LoadingState} from './components/common/CommonComponents';

// Lazy-loaded Passenger Pages
const HomePage = lazy(() =>
  import('./pages/passenger/HomePage').then((m) => ({default: m.HomePage}))
);
const LiveTrackingPage = lazy(() =>
  import('./pages/passenger/LiveTrackingPage').then((m) => ({default: m.LiveTrackingPage}))
);
const JourneyPlannerPage = lazy(() =>
  import('./pages/passenger/JourneyPlannerPage').then((m) => ({default: m.JourneyPlannerPage}))
);
const StopsPage = lazy(() =>
  import('./pages/passenger/StopsPage').then((m) => ({default: m.StopsPage}))
);
const StopDetailsPage = lazy(() =>
  import('./pages/passenger/StopDetailsPage').then((m) => ({default: m.StopDetailsPage}))
);
const RoutesPage = lazy(() =>
  import('./pages/passenger/RoutesPage').then((m) => ({default: m.RoutesPage}))
);
const RouteDetailsPage = lazy(() =>
  import('./pages/passenger/RouteDetailsPage').then((m) => ({default: m.RouteDetailsPage}))
);
const AlertsPage = lazy(() =>
  import('./pages/passenger/AlertsPage').then((m) => ({default: m.AlertsPage}))
);
const AboutPage = lazy(() =>
  import('./pages/passenger/AboutPage').then((m) => ({default: m.AboutPage}))
);
const NotFoundPage = lazy(() =>
  import('./pages/passenger/AboutPage').then((m) => ({default: m.NotFoundPage}))
);

// Lazy-loaded Admin Pages
const AdminLoginPage = lazy(() =>
  import('./pages/admin/AdminLoginPage').then((m) => ({default: m.AdminLoginPage}))
);
const AdminDashboardPage = lazy(() =>
  import('./pages/admin/AdminDashboardPage').then((m) => ({default: m.AdminDashboardPage}))
);
const AdminBusesPage = lazy(() =>
  import('./pages/admin/AdminBusesPage').then((m) => ({default: m.AdminBusesPage}))
);
const AdminRoutesPage = lazy(() =>
  import('./pages/admin/AdminRoutesPage').then((m) => ({default: m.AdminRoutesPage}))
);
const AdminStopsPage = lazy(() =>
  import('./pages/admin/AdminStopsPage').then((m) => ({default: m.AdminStopsPage}))
);
const AdminSchedulesPage = lazy(() =>
  import('./pages/admin/AdminSchedulesPage').then((m) => ({default: m.AdminSchedulesPage}))
);
const AdminAlertsPage = lazy(() =>
  import('./pages/admin/AdminAlertsPage').then((m) => ({default: m.AdminAlertsPage}))
);
const AdminTelemetryPage = lazy(() =>
  import('./pages/admin/AdminTelemetryPage').then((m) => ({default: m.AdminTelemetryPage}))
);
const AdminDataImportPage = lazy(() =>
  import('./pages/admin/AdminDataImportPage').then((m) => ({default: m.AdminDataImportPage}))
);
const AdminSettingsPage = lazy(() =>
  import('./pages/admin/AdminSettingsPage').then((m) => ({default: m.AdminSettingsPage}))
);
const AdminAssignmentsPage = lazy(() =>
  import('./pages/admin/AdminAssignmentsPage').then((m) => ({default: m.AdminAssignmentsPage}))
);
const DriverDashboardPage = lazy(() =>
  import('./pages/driver/DriverDashboardPage').then((m) => ({default: m.DriverDashboardPage}))
);

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<{children: React.ReactNode}, ErrorBoundaryState> {
  constructor(props: {children: React.ReactNode}) {
    super(props);
    this.state = {hasError: false, message: ''};
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred while rendering KMT Saarthi.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#FAFAFA] p-6">
          <div className="max-w-md w-full rounded-[20px] border border-[#E9E9EC] bg-white p-6 space-y-4 text-center shadow-sm">
            <h1 className="text-lg font-bold text-[#202124]">Unable to display this screen</h1>
            <p className="text-sm text-[#6B7280]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-[12px] bg-[#D92332] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#B91F2C] transition-colors"
            >
              Reload KMT Saarthi
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const RequireAdmin: React.FC<{children: React.ReactNode}> = ({children}) => {
  const {admin, token} = useAuth();
  const location = useLocation();

  if (!admin || !token) {
    return <Navigate to="/admin/login" replace state={{from: location.pathname}} />;
  }

  if (admin.role === 'passenger') {
    return <Navigate to="/" replace />;
  }
  if (admin.role === 'driver') {
    return <Navigate to="/driver" replace />;
  }

  return <>{children}</>;
};

export default function App() {
  return (
    <AppErrorBoundary>
      <AuthProvider>
        <TransitProvider>
          <BrowserRouter>
            <Suspense
              fallback={
                <div className="max-w-5xl mx-auto px-4 py-8">
                  <LoadingState />
                </div>
              }
            >
              <Routes>
                {/* Public Passenger Application (Login is completely optional) */}
                <Route element={<AppShell />}>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/track" element={<LiveTrackingPage />} />
                  <Route path="/plan" element={<JourneyPlannerPage />} />
                  <Route path="/stops" element={<StopsPage />} />
                  <Route path="/stops/:stopId" element={<StopDetailsPage />} />
                  <Route path="/routes" element={<RoutesPage />} />
                  <Route path="/routes/:routeId" element={<RouteDetailsPage />} />
                  <Route path="/alerts" element={<AlertsPage />} />
                  <Route path="/about" element={<AboutPage />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Route>

                {/* Dedicated Bus Driver Console */}
                <Route path="/driver" element={<DriverDashboardPage />} />

                {/* Optional Sign-In & Protected Administration Portal */}
                <Route path="/login" element={<AdminLoginPage />} />
                <Route path="/admin/login" element={<AdminLoginPage />} />
                <Route
                  path="/admin"
                  element={
                    <RequireAdmin>
                      <AdminLayout />
                    </RequireAdmin>
                  }
                >
                  <Route index element={<AdminDashboardPage />} />
                  <Route path="assignments" element={<AdminAssignmentsPage />} />
                  <Route path="buses" element={<AdminBusesPage />} />
                  <Route path="routes" element={<AdminRoutesPage />} />
                  <Route path="stops" element={<AdminStopsPage />} />
                  <Route path="schedules" element={<AdminSchedulesPage />} />
                  <Route path="alerts" element={<AdminAlertsPage />} />
                  <Route path="telemetry" element={<AdminTelemetryPage />} />
                  <Route path="import" element={<AdminDataImportPage />} />
                  <Route path="settings" element={<AdminSettingsPage />} />
                </Route>
              </Routes>
            </Suspense>
          </BrowserRouter>
        </TransitProvider>
      </AuthProvider>
    </AppErrorBoundary>
  );
}
