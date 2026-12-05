import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Link, useNavigate} from 'react-router-dom';
import {
  ArrowLeft,
  Bus as BusIcon,
  CheckCircle2,
  Clock,
  LogOut,
  MapPin,
  Navigation,
  Radio,
  Route as RouteIcon,
  ShieldCheck,
  Smartphone,
  Square,
  UserCheck,
} from 'lucide-react';
import {AppLogo, LanguageSwitcher, LoadingState} from '../../components/common/CommonComponents';
import {MapView, type MapPolylineSegment} from '../../components/map/MapView';
import {useAuth} from '../../context/AuthContext';
import {useTransit} from '../../context/TransitContext';
import {DRIVER_UPLOAD_INTERVAL_MS} from '../../lib/driverBeacon';
import type {DriverProfile} from '../../lib/driverAssignment';
import {calculateBearingDegrees} from '../../lib/geo';
import type {Bus, BusPosition, Route, Stop} from '../../models/types';

interface DriverMeResponse {
  driver: DriverProfile;
  assignedBus: Bus | null;
  assignedRoute: Route | null;
  orderedStops: Stop[];
  livePosition: BusPosition | null;
  ttlSeconds: number;
}

export const DriverDashboardPage: React.FC = () => {
  const {admin, token, logout} = useAuth();
  const {positions, settings, isOnline} = useTransit();
  const navigate = useNavigate();

  const [data, setData] = useState<DriverMeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'overview' | 'location' | 'schedule'>('overview');

  // Location Broadcast State
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [gpsMode, setGpsMode] = useState<'corridor' | 'hardware' | 'manual'>('corridor');
  const [manualLat, setManualLat] = useState('16.704987');
  const [manualLng, setManualLng] = useState('74.243253');
  const [nextStopIndex, setNextStopIndex] = useState(1);
  const [uploadCount, setUploadCount] = useState(0);
  const [lastBroadcastSummary, setLastBroadcastSummary] = useState<string | null>(null);
  const stepRef = useRef<number>(0);
  const watchIdRef = useRef<number | null>(null);
  const hardwareCoordRef = useRef<{
    latitude: number;
    longitude: number;
    speedKmh?: number;
    bearing?: number;
    accuracyMeters?: number;
  } | null>(null);

  useEffect(() => {
    if (gpsMode !== 'hardware' || typeof navigator === 'undefined' || !navigator.geolocation) {
      if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      return;
    }

    const id = navigator.geolocation.watchPosition(
      (pos) => {
        hardwareCoordRef.current = {
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
          speedKmh:
            typeof pos.coords.speed === 'number' && pos.coords.speed >= 0
              ? Math.round(pos.coords.speed * 3.6)
              : 24,
          bearing:
            typeof pos.coords.heading === 'number' && !Number.isNaN(pos.coords.heading)
              ? Math.round(pos.coords.heading)
              : 90,
          accuracyMeters:
            typeof pos.coords.accuracy === 'number' ? Math.round(pos.coords.accuracy) : 8,
        };
        setManualLat(String(hardwareCoordRef.current.latitude));
        setManualLng(String(hardwareCoordRef.current.longitude));
      },
      () => {
        // Keep last valid or fallback coordinate if geolocation permission is denied
      },
      {enableHighAccuracy: true, maximumAge: 3000, timeout: 6000}
    );
    watchIdRef.current = id;

    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [gpsMode]);

  const loadDriverWorkspace = useCallback(async () => {
    try {
      const headers: Record<string, string> = {Accept: 'application/json'};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch('/api/driver/me', {headers});
      if (res.ok) {
        const json = (await res.json()) as DriverMeResponse;
        setData(json);
        if (json.orderedStops.length > 0 && json.livePosition) {
          setManualLat(String(json.livePosition.latitude));
          setManualLng(String(json.livePosition.longitude));
        }
      }
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadDriverWorkspace();
  }, [loadDriverWorkspace]);

  const sendLocationUpdate = useCallback(async () => {
    if (!data?.assignedBus) return;
    const stopsList = data.orderedStops;

    let latitude = Number(manualLat) || 16.704987;
    let longitude = Number(manualLng) || 74.243253;
    let bearing = 90;
    let speedKmh = 26;
    let accuracyMeters = 6;
    let nextStopId = stopsList[nextStopIndex]?.id;

    if (gpsMode === 'hardware' && hardwareCoordRef.current) {
      latitude = hardwareCoordRef.current.latitude;
      longitude = hardwareCoordRef.current.longitude;
      speedKmh = hardwareCoordRef.current.speedKmh ?? 24;
      bearing = hardwareCoordRef.current.bearing ?? 90;
      accuracyMeters = hardwareCoordRef.current.accuracyMeters ?? 8;
    } else if (gpsMode === 'corridor' && stopsList.length >= 2) {
      const totalSegs = stopsList.length - 1;
      const tick = stepRef.current;
      stepRef.current += 1;
      const segIdx = Math.floor(tick / 4) % totalSegs;
      const progress = ((tick % 4) + 1) / 4;
      const fromStop = stopsList[segIdx];
      const toStop = stopsList[segIdx + 1];

      latitude = Number(
        (fromStop.latitude + (toStop.latitude - fromStop.latitude) * progress).toFixed(6)
      );
      longitude = Number(
        (fromStop.longitude + (toStop.longitude - fromStop.longitude) * progress).toFixed(6)
      );
      bearing = Math.round(
        calculateBearingDegrees(
          fromStop.latitude,
          fromStop.longitude,
          toStop.latitude,
          toStop.longitude
        )
      );
      nextStopId = toStop.id;
      setNextStopIndex(segIdx + 1);
      setManualLat(String(latitude));
      setManualLng(String(longitude));
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch('/api/driver/location', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        latitude,
        longitude,
        speedKmh,
        bearing,
        nextStopId,
        accuracyMeters,
        timestamp: new Date().toISOString(),
      }),
    });

    if (res.ok) {
      setUploadCount((c) => c + 1);
      setLastBroadcastSummary(
        `Updated ${data.assignedBus.vehicleNumber} at (${latitude.toFixed(5)}, ${longitude.toFixed(5)}) · 120s RTDB TTL`
      );
      void loadDriverWorkspace();
    }
  }, [data, gpsMode, manualLat, manualLng, nextStopIndex, token, loadDriverWorkspace]);

  const sendLocationUpdateRef = useRef<() => Promise<void>>(async () => {});
  useEffect(() => {
    sendLocationUpdateRef.current = sendLocationUpdate;
  }, [sendLocationUpdate]);

  useEffect(() => {
    if (!isBroadcasting) return;
    void sendLocationUpdateRef.current();
    const id = window.setInterval(() => {
      void sendLocationUpdateRef.current();
    }, DRIVER_UPLOAD_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [isBroadcasting]);

  const handleStopBroadcast = async () => {
    setIsBroadcasting(false);
    if (data?.assignedBus) {
      await fetch(`/api/tracking/driver-beacon/${encodeURIComponent(data.assignedBus.id)}`, {
        method: 'DELETE',
      });
      setLastBroadcastSummary('Broadcast stopped & RTDB location node purged.');
      void loadDriverWorkspace();
    }
  };

  const handleSignOut = async () => {
    await handleStopBroadcast();
    await logout();
    navigate('/login', {replace: true});
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] p-6">
        <LoadingState label="Loading Bus Driver Console…" />
      </div>
    );
  }

  const driver = data?.driver;
  const bus = data?.assignedBus;
  const route = data?.assignedRoute;
  const orderedStops = data?.orderedStops ?? [];

  const polyline: MapPolylineSegment[] =
    route && orderedStops.length >= 2
      ? [
          {
            id: route.id,
            color: '#D92332',
            coordinates: orderedStops.map((s) => [s.latitude, s.longitude] as [number, number]),
          },
        ]
      : [];

  const myPositions = bus ? positions.filter((p) => p.busId === bus.id) : [];

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-[#202124]">
      {/* Driver Role Top Navigation Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E9E9EC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link to="/driver">
              <AppLogo compact />
            </Link>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFF0F1] border border-[#FECDD3] px-2.5 py-1 text-xs font-bold text-[#D92332]">
              <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Bus Driver Console
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <LanguageSwitcher compact />
            <Link
              to="/track"
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#E9E9EC] bg-white px-3 py-2 text-xs font-semibold text-[#202124] hover:border-[#D92332] hover:text-[#D92332] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Public Passenger Map</span>
            </Link>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              data-testid="driver-logout-btn"
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#E9E9EC] bg-white px-3 py-2 text-xs font-semibold text-[#6B7280] hover:border-[#D92332] hover:text-[#D92332] transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Driver Profile & Assigned Vehicle Summary Banner */}
        <section
          data-testid="driver-assigned-bus-banner"
          className="rounded-[20px] border border-[#E9E9EC] bg-white p-5 sm:p-6 shadow-[0_1px_3px_rgba(32,33,36,0.04)] flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        >
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-bold text-[#202124]">
                {driver?.name || admin?.displayName || 'KMT Bus Driver'}
              </h1>
              <span className="rounded-md bg-[#FAFAFA] border border-[#E9E9EC] px-2 py-0.5 font-mono-tabular text-xs font-semibold text-[#6B7280]">
                {driver?.employeeCode || 'KMT-DRV-101'}
              </span>
              {isBroadcasting ? (
                <span className="inline-flex items-center gap-1 rounded-md bg-[#218653] px-2.5 py-0.5 text-xs font-bold text-white">
                  <Radio className="w-3.5 h-3.5 animate-pulse" aria-hidden="true" />
                  LIVE GPS ACTIVE
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-md bg-[#FFF0F1] text-[#D92332] border border-[#FECDD3] px-2.5 py-0.5 text-xs font-bold">
                  ON DUTY · STANDBY
                </span>
              )}
            </div>
            <p className="text-xs text-[#6B7280]">
              Shift: {driver?.shiftWindow} · License: {driver?.licenseNumber}
            </p>
          </div>

          {bus && route ? (
            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-[14px] border border-[#FECDD3] bg-[#FFF0F1]/70 px-4 py-2.5">
                <p className="text-[11px] font-semibold text-[#6B7280]">Assigned Bus</p>
                <p className="text-sm font-bold text-[#D92332]">
                  {bus.displayName} ({bus.vehicleNumber})
                </p>
              </div>
              <div className="rounded-[14px] border border-[#E9E9EC] bg-[#FAFAFA] px-4 py-2.5">
                <p className="text-[11px] font-semibold text-[#6B7280]">Assigned Route</p>
                <p className="text-sm font-bold text-[#202124]">
                  {route.routeNumber} · {route.name}
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-[14px] border border-[#FDE68A] bg-[#FFFBEB] px-4 py-2.5 text-xs font-semibold text-[#92400E]">
              No bus is currently assigned to your profile. Contact Dispatch/Admin.
            </div>
          )}
        </section>

        {/* Dedicated Driver Role Sub-Panels Navigation */}
        <div
          role="tablist"
          aria-label="Driver console panels"
          className="flex items-center gap-2 border-b border-[#E9E9EC] pb-3 overflow-x-auto"
        >
          {[
            {id: 'overview', label: '1. Driver Dashboard & Assigned Bus', icon: BusIcon},
            {id: 'location', label: '2. Live Location Reporting (RTDB)', icon: Smartphone},
            {id: 'schedule', label: '3. Route Stop Sequence & Check-In', icon: RouteIcon},
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={active}
                type="button"
                data-testid={`driver-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id as 'overview' | 'location' | 'schedule')}
                className={`inline-flex items-center gap-2 rounded-[12px] px-4 py-2.5 text-xs font-bold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#D92332] text-white shadow-xs'
                    : 'bg-white border border-[#E9E9EC] text-[#6B7280] hover:border-[#D92332] hover:text-[#202124]'
                }`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Panel 1: Driver Dashboard & Assigned Bus Overview */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-[18px] border border-[#E9E9EC] bg-white p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#202124]">Assigned Vehicle Details</h2>
                  <span className="rounded-md bg-[#FFF0F1] px-2.5 py-0.5 text-xs font-bold text-[#D92332]">
                    {bus?.id || 'Unassigned'}
                  </span>
                </div>

                {bus ? (
                  <dl className="grid grid-cols-2 gap-3 text-xs border-t border-[#E9E9EC] pt-3">
                    <div>
                      <dt className="text-[#6B7280]">Vehicle Registration</dt>
                      <dd className="font-mono-tabular font-bold text-[#202124] mt-0.5">
                        {bus.vehicleNumber}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#6B7280]">Fleet Name</dt>
                      <dd className="font-bold text-[#202124] mt-0.5">{bus.displayName}</dd>
                    </div>
                    <div>
                      <dt className="text-[#6B7280]">Passenger Capacity</dt>
                      <dd className="font-bold text-[#202124] mt-0.5">
                        {bus.capacity || 42} seats
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#6B7280]">Next Scheduled Stop</dt>
                      <dd className="font-bold text-[#D92332] mt-0.5">
                        {orderedStops[nextStopIndex]?.name || orderedStops[0]?.name || 'CBS'}
                      </dd>
                    </div>
                  </dl>
                ) : (
                  <p className="text-xs text-[#6B7280]">No active vehicle assigned.</p>
                )}

                <div className="pt-2 flex flex-wrap gap-2">
                  {!isBroadcasting ? (
                    <button
                      type="button"
                      data-testid="driver-start-broadcast-btn"
                      onClick={() => setIsBroadcasting(true)}
                      disabled={!bus}
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-[12px] bg-[#D92332] px-4 py-3 text-xs font-bold text-white hover:bg-[#B91F2C] transition-colors disabled:opacity-50"
                    >
                      <Radio className="w-4 h-4" aria-hidden="true" />
                      <span>Start Live Phone GPS Broadcast (Every 4s)</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-testid="driver-stop-broadcast-btn"
                      onClick={() => void handleStopBroadcast()}
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-[12px] bg-[#202124] px-4 py-3 text-xs font-bold text-white hover:bg-[#374151] transition-colors"
                    >
                      <Square className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Stop Shift GPS &amp; Purge RTDB</span>
                    </button>
                  )}
                </div>

                {lastBroadcastSummary && (
                  <div
                    data-testid="driver-broadcast-status"
                    className="rounded-xl bg-[#FAFAFA] border border-[#E9E9EC] px-3 py-2.5 text-xs font-medium text-[#202124]"
                  >
                    {lastBroadcastSummary} (Uploads: {uploadCount})
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-7">
              <MapView
                stops={orderedStops}
                buses={bus ? [bus] : []}
                positions={myPositions}
                polylines={polyline}
                selectedBusId={bus?.id ?? null}
                providerId={settings.mapProvider}
                freshnessThresholds={settings.freshnessThresholds}
                isOnline={isOnline}
                language="en"
                heightClass="h-[380px]"
                ariaLabel="Driver assigned bus live map"
              />
            </div>
          </div>
        )}

        {/* Panel 2: Dedicated Location Update Panel */}
        {activeTab === 'location' && (
          <div className="rounded-[18px] border border-[#E9E9EC] bg-white p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#202124]">
                  Assigned Bus Location Transmitter
                </h2>
                <p className="text-xs text-[#6B7280]">
                  Transmit your smartphone’s live GPS or report an exact coordinate for{' '}
                  <strong>{bus?.displayName || 'your assigned bus'}</strong>.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#218653]">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                Bound to Bus ID: {bus?.id || 'None'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#202124] mb-1">
                  Location Input Mode
                </label>
                <select
                  value={gpsMode}
                  onChange={(e) =>
                    setGpsMode(e.target.value as 'corridor' | 'hardware' | 'manual')
                  }
                  className="w-full min-h-[42px] rounded-[10px] border border-[#E9E9EC] bg-[#FAFAFA] px-3 py-2 text-xs font-semibold text-[#202124]"
                >
                  <option value="corridor">Auto Phone GPS along Assigned Route</option>
                  <option value="hardware">Hardware Smartphone GPS (watchPosition)</option>
                  <option value="manual">Manual Coordinate Check-In</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#202124] mb-1">
                  Latitude
                </label>
                <input
                  type="number"
                  step="0.0001"
                  value={manualLat}
                  onChange={(e) => setManualLat(e.target.value)}
                  className="w-full min-h-[42px] rounded-[10px] border border-[#E9E9EC] bg-[#FAFAFA] px-3 py-2 text-xs font-mono-tabular text-[#202124]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#202124] mb-1">
                  Longitude
                </label>
                <input
                  type="number"
                  step="0.0001"
                  value={manualLng}
                  onChange={(e) => setManualLng(e.target.value)}
                  className="w-full min-h-[42px] rounded-[10px] border border-[#E9E9EC] bg-[#FAFAFA] px-3 py-2 text-xs font-mono-tabular text-[#202124]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                data-testid="driver-push-single-location-btn"
                onClick={() => void sendLocationUpdate()}
                disabled={!bus}
                className="inline-flex items-center gap-2 rounded-[12px] bg-[#D92332] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#B91F2C] transition-colors"
              >
                <Navigation className="w-4 h-4" aria-hidden="true" />
                <span>Send Immediate Location Update</span>
              </button>

              {!isBroadcasting ? (
                <button
                  type="button"
                  onClick={() => setIsBroadcasting(true)}
                  disabled={!bus}
                  className="inline-flex items-center gap-2 rounded-[12px] border border-[#D92332] bg-[#FFF0F1] px-4 py-2.5 text-xs font-bold text-[#D92332] hover:bg-[#D92332] hover:text-white transition-colors"
                >
                  <Radio className="w-4 h-4" aria-hidden="true" />
                  <span>Enable Continuous 4s Stream</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleStopBroadcast()}
                  className="inline-flex items-center gap-2 rounded-[12px] bg-[#202124] px-4 py-2.5 text-xs font-bold text-white"
                >
                  <Square className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Stop Stream &amp; Purge</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Panel 3: Assigned Route Stop Sequence & Check-In */}
        {activeTab === 'schedule' && (
          <div className="rounded-[18px] border border-[#E9E9EC] bg-white p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#202124]">
                  Assigned Route Stop Sequence ({orderedStops.length} Stops)
                </h2>
                <p className="text-xs text-[#6B7280]">
                  Tap any stop to check in your bus at that stop’s exact coordinates.
                </p>
              </div>
              {route && (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B7280]">
                  <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                  Est. Trip: {route.estimatedDurationMinutes} mins
                </span>
              )}
            </div>

            <div className="divide-y divide-[#E9E9EC]">
              {orderedStops.map((stop, idx) => {
                const isNext = idx === nextStopIndex;
                return (
                  <div
                    key={stop.id}
                    className={`py-3 px-3 rounded-xl flex items-center justify-between gap-3 ${
                      isNext ? 'bg-[#FFF0F1]/70' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center ${
                          isNext
                            ? 'bg-[#D92332] text-white'
                            : 'bg-[#FAFAFA] border border-[#E9E9EC] text-[#6B7280]'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <div>
                        <p className="text-sm font-bold text-[#202124]">{stop.name}</p>
                        <p className="text-xs text-[#6B7280] font-mono-tabular">
                          {stop.latitude.toFixed(5)}, {stop.longitude.toFixed(5)}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setGpsMode('manual');
                        setManualLat(String(stop.latitude));
                        setManualLng(String(stop.longitude));
                        setNextStopIndex(Math.min(orderedStops.length - 1, idx + 1));
                        void sendLocationUpdate();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#E9E9EC] bg-white px-3 py-1.5 text-xs font-semibold text-[#202124] hover:border-[#D92332] hover:text-[#D92332] transition-colors"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#D92332]" aria-hidden="true" />
                      <span>Check In at Stop</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
