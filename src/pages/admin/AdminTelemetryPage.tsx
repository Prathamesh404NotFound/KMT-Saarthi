import React, {useEffect, useMemo, useState} from 'react';
import {Activity, Compass, Pause, Play, Radio, RefreshCw, ShieldCheck} from 'lucide-react';
import {useTransit} from '../../context/TransitContext';
import {TrackingStateTag} from '../../components/common/CommonComponents';
import {evaluatePositionFreshness, formatRelativeAge} from '../../lib/freshness';
import {formatCompassDirection} from '../../lib/geo';
import {formatIstTimestamp} from '../../lib/time';
import type {ProviderStatus} from '../../models/types';

export const AdminTelemetryPage: React.FC = () => {
  const {
    buses,
    positions,
    routesById,
    stopsById,
    settings,
    isOnline,
    providerStatus,
    demoPaused,
    toggleDemoPaused,
  } = useTransit();

  const [serverProviderStatus, setServerProviderStatus] = useState<ProviderStatus | null>(null);
  const [checkingServer, setCheckingServer] = useState(false);

  const checkServerProvider = async () => {
    setCheckingServer(true);
    try {
      const res = await fetch('/api/tracking/provider-status');
      if (res.ok) {
        const data = (await res.json()) as ProviderStatus;
        setServerProviderStatus(data);
      }
    } catch {
      setServerProviderStatus(null);
    } finally {
      setCheckingServer(false);
    }
  };

  useEffect(() => {
    void checkServerProvider();
  }, []);

  const posMap = useMemo(() => new Map(positions.map((p) => [p.busId, p])), [positions]);

  const summary = useMemo(() => {
    let activeCount = 0;
    let staleCount = 0;
    let offlineCount = 0;
    buses.forEach((b) => {
      const pos = posMap.get(b.id);
      const fresh = evaluatePositionFreshness(
        pos,
        settings.freshnessThresholds,
        Date.now(),
        isOnline
      );
      if (fresh.state === 'live' || fresh.state === 'demo') activeCount++;
      else if (fresh.state === 'stale' || fresh.state === 'delayed') staleCount++;
      else offlineCount++;
    });
    return {activeCount, staleCount, offlineCount};
  }, [buses, posMap, settings.freshnessThresholds, isOnline]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#202124] tracking-tight">Telemetry &amp; GPS Provider Monitor</h2>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Inspect active tracking provider health, signal freshness thresholds, and per-vehicle GPS heartbeats. Private GPS vendor secrets are never exposed to the browser.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {settings.demoModeEnabled && (
            <button
              type="button"
              onClick={toggleDemoPaused}
              className="inline-flex items-center gap-1.5 rounded-[12px] border border-[#E9E9EC] bg-white px-3.5 py-2 text-xs font-semibold text-[#202124] hover:border-[#D92332] hover:text-[#D92332] transition-colors min-h-[38px]"
            >
              {demoPaused ? (
                <>
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  Resume Demo Feed
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                  Pause Demo Feed
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => void checkServerProvider()}
            disabled={checkingServer}
            className="inline-flex items-center gap-1.5 rounded-[12px] bg-[#D92332] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#B91F2C] disabled:opacity-60 transition-colors min-h-[38px]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingServer ? 'animate-spin' : ''}`} aria-hidden="true" />
            Check Provider
          </button>
        </div>
      </div>

      {/* Provider Health Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-[18px] border border-[#E9E9EC] bg-white p-5 space-y-2 shadow-[0_1px_3px_rgba(32,33,36,0.04)]">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#6B7280]">
              <Radio className="w-4 h-4 text-[#D92332]" aria-hidden="true" />
              Active Client Tracking Adapter
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                providerStatus.mode === 'official'
                  ? 'bg-[#E9F7EF] text-[#218653] border border-[#B7E1CD]'
                  : providerStatus.mode === 'demo'
                  ? 'bg-[#FEF6E6] text-[#D99022] border border-[#F6D79A]'
                  : 'bg-[#FAFAFA] text-[#6B7280] border border-[#E9E9EC]'
              }`}
            >
              {providerStatus.mode.toUpperCase()}
            </span>
          </div>
          <p className="text-base font-bold text-[#202124]">{providerStatus.providerName}</p>
          <p className="text-xs text-[#6B7280]">{providerStatus.message}</p>
          <p className="text-xs text-[#6B7280] font-mono-tabular">
            Thresholds: Fresh ≤ {settings.freshnessThresholds.freshSeconds}s · Delayed ≤{' '}
            {settings.freshnessThresholds.delayedSeconds}s · Stale &gt;{' '}
            {settings.freshnessThresholds.delayedSeconds}s
          </p>
        </div>

        <div className="rounded-[18px] border border-[#E9E9EC] bg-white p-5 space-y-2 shadow-[0_1px_3px_rgba(32,33,36,0.04)]">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#6B7280]">
              <ShieldCheck className="w-4 h-4 text-[#202124]" aria-hidden="true" />
              Authorised KMT Server Proxy
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                serverProviderStatus?.configured
                  ? 'bg-[#E9F7EF] text-[#218653] border border-[#B7E1CD]'
                  : 'bg-[#FAFAFA] text-[#6B7280] border border-[#E9E9EC]'
              }`}
            >
              {serverProviderStatus?.configured ? 'CONFIGURED' : 'NOT CONFIGURED'}
            </span>
          </div>
          <p className="text-base font-bold text-[#202124]">
            {serverProviderStatus?.providerName || 'Official KMT GPS Proxy'}
          </p>
          <p className="text-xs text-[#6B7280]">
            {serverProviderStatus?.message ||
              'Configure OFFICIAL_GPS_API_BASE_URL and OFFICIAL_GPS_API_KEY in server environment variables to activate authorised live GPS telemetry.'}
          </p>
        </div>
      </div>

      {/* Telemetry Summary Counters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-[18px] border border-[#E9E9EC] bg-white p-4 shadow-[0_1px_3px_rgba(32,33,36,0.04)]">
          <p className="text-xs font-medium text-[#6B7280]">Fresh / Active Demo Signals</p>
          <p className="mt-1 text-2xl font-bold text-[#202124] tabular-nums">{summary.activeCount}</p>
        </div>
        <div className="rounded-[18px] border border-[#E9E9EC] bg-white p-4 shadow-[0_1px_3px_rgba(32,33,36,0.04)]">
          <p className="text-xs font-medium text-[#6B7280]">Delayed or Stale Signals</p>
          <p className="mt-1 text-2xl font-bold text-[#D99022] tabular-nums">{summary.staleCount}</p>
        </div>
        <div className="rounded-[18px] border border-[#E9E9EC] bg-white p-4 shadow-[0_1px_3px_rgba(32,33,36,0.04)]">
          <p className="text-xs font-medium text-[#6B7280]">Unavailable / Untracked</p>
          <p className="mt-1 text-2xl font-bold text-[#6B7280] tabular-nums">{summary.offlineCount}</p>
        </div>
      </div>

      {/* Vehicle Telemetry Table */}
      <div className="rounded-[18px] border border-[#E9E9EC] bg-white overflow-x-auto shadow-[0_1px_3px_rgba(32,33,36,0.04)]">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-[#E9E9EC] bg-[#FAFAFA] text-[#6B7280]">
              <th className="py-3 px-4 font-semibold">Vehicle</th>
              <th className="py-3 px-4 font-semibold">Route &amp; Next Stop</th>
              <th className="py-3 px-4 font-semibold">Freshness</th>
              <th className="py-3 px-4 font-semibold">Coordinates</th>
              <th className="py-3 px-4 font-semibold">Speed &amp; Bearing</th>
              <th className="py-3 px-4 font-semibold">Last Update (IST)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E9E9EC]">
            {buses.map((bus) => {
              const pos = posMap.get(bus.id);
              const fresh = evaluatePositionFreshness(
                pos,
                settings.freshnessThresholds,
                Date.now(),
                isOnline
              );
              const route = pos?.routeId ? routesById.get(pos.routeId) : undefined;
              const nextStop = pos?.nextStopId ? stopsById.get(pos.nextStopId) : undefined;

              return (
                <tr key={bus.id} className="hover:bg-[#FAFAFA]">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-[#202124]">{bus.displayName}</div>
                    <div className="text-[#6B7280] font-mono-tabular">
                      {bus.id} · {pos?.source ?? 'no-feed'}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-[#202124]">
                    <div className="font-mono-tabular font-medium">
                      {route ? `${route.routeNumber} · ${route.name}` : bus.routeIds.join(', ') || '—'}
                    </div>
                    {nextStop && <div className="text-[#6B7280]">Next: {nextStop.name}</div>}
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <TrackingStateTag state={fresh.state} />
                      <span className="text-[#6B7280] tabular-nums">
                        {formatRelativeAge(fresh.ageSeconds)}
                      </span>
                    </div>
                  </td>
                  <td className="py-3 px-4 font-mono-tabular text-[#6B7280]">
                    {pos ? `${pos.latitude.toFixed(5)}, ${pos.longitude.toFixed(5)}` : '—'}
                  </td>
                  <td className="py-3 px-4 font-mono-tabular text-[#6B7280]">
                    {pos ? (
                      <span className="inline-flex items-center gap-1.5">
                        <Activity className="w-3.5 h-3.5 text-[#9298A2]" aria-hidden="true" />
                        {typeof pos.speedKmh === 'number' ? `${pos.speedKmh} km/h` : '—'}
                        {typeof pos.bearing === 'number' && (
                          <>
                            <Compass className="w-3.5 h-3.5 text-[#9298A2] ml-1" aria-hidden="true" />
                            {formatCompassDirection(pos.bearing)}
                          </>
                        )}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="py-3 px-4 font-mono-tabular text-[#6B7280] whitespace-nowrap">
                    {pos ? formatIstTimestamp(pos.timestamp) : 'No signal'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
