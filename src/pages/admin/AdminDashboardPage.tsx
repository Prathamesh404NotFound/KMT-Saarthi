import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {Link} from 'react-router-dom';
import {RefreshCw} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useTransit} from '../../context/TransitContext';
import {DataSourceTag, LoadingState} from '../../components/common/CommonComponents';
import {evaluatePositionFreshness} from '../../lib/freshness';
import {formatIstTimestamp} from '../../lib/time';
import type {AuditLogEntry, ImportRecord} from '../../models/types';

interface OverviewResponse {
  stats: {
    totalBuses: number;
    activeBuses: number;
    trackingEnabledBuses: number;
    totalRoutes: number;
    activeRoutes: number;
    totalStops: number;
    activeStops: number;
    totalSchedules: number;
    activeAlerts: number;
    unverifiedRecords: number;
  };
  latestImport: ImportRecord | null;
  recentAudit: AuditLogEntry[];
  demoMode: boolean;
}

export const AdminDashboardPage: React.FC = () => {
  const {adminFetch} = useAuth();
  const {positions, settings, isOnline} = useTransit();

  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminFetch('/api/admin/overview');
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as OverviewResponse;
      setOverview(data);
    } catch {
      setError('Failed to load administration overview.');
    } finally {
      setLoading(false);
    }
  }, [adminFetch]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const telemetryCounts = useMemo(() => {
    let recent = 0;
    let stale = 0;
    const now = Date.now();
    for (const pos of positions) {
      const evalRes = evaluatePositionFreshness(pos, settings.freshnessThresholds, now, isOnline);
      if (evalRes.state === 'live' || evalRes.state === 'demo' || evalRes.state === 'delayed') {
        recent++;
      } else {
        stale++;
      }
    }
    return {recent, stale};
  }, [positions, settings.freshnessThresholds, isOnline]);

  if (loading) {
    return <LoadingState label="Loading operational overview…" />;
  }

  if (error || !overview) {
    return (
      <div className="rounded-[16px] border border-[#F5C2C7] bg-[#FFF0F1] p-5 text-sm text-[#B91F2C]">
        {error || 'Unable to load dashboard overview.'}
      </div>
    );
  }

  const statCards = [
    {label: 'Total registered buses', value: overview.stats.totalBuses, sub: `${overview.stats.activeBuses} active`},
    {label: 'Recent telemetry signals', value: telemetryCounts.recent, sub: `${telemetryCounts.stale} stale / unavailable`},
    {label: 'Total routes', value: overview.stats.totalRoutes, sub: `${overview.stats.activeRoutes} active`},
    {label: 'Total stops', value: overview.stats.totalStops, sub: `${overview.stats.activeStops} active`},
    {label: 'Active service alerts', value: overview.stats.activeAlerts, sub: `${overview.stats.totalSchedules} schedule rows`},
    {label: 'Unverified records', value: overview.stats.unverifiedRecords, sub: 'Awaiting staff verification'},
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-xl font-bold text-[#202124] tracking-tight">Operations Overview</h2>
            <DataSourceTag status={overview.demoMode ? 'demo' : 'verified'} />
          </div>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Derived strictly from stored transit records and active telemetry feeds.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadOverview()}
          className="inline-flex items-center gap-1.5 rounded-[12px] border border-[#E9E9EC] bg-white px-3.5 py-2 text-xs font-semibold text-[#202124] hover:border-[#D92332] hover:text-[#D92332] transition-colors min-h-[38px]"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          Refresh
        </button>
      </div>

      {/* Derived KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        {statCards.map((item) => (
          <div
            key={item.label}
            className="rounded-[18px] border border-[#E9E9EC] bg-white p-4 shadow-[0_1px_3px_rgba(32,33,36,0.04)]"
          >
            <p className="text-xs font-medium text-[#6B7280]">{item.label}</p>
            <p className="mt-1.5 text-2xl font-bold text-[#202124] tabular-nums">{item.value}</p>
            <p className="mt-1 text-xs text-[#6B7280]">{item.sub}</p>
          </div>
        ))}
      </div>

      {/* Latest Import & Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 rounded-[18px] border border-[#E9E9EC] bg-white p-5 space-y-3 shadow-[0_1px_3px_rgba(32,33,36,0.04)]">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#202124]">Latest Data Import</h3>
            <Link to="/admin/import" className="text-xs font-semibold text-[#D92332] hover:underline">
              Import / Export
            </Link>
          </div>
          {overview.latestImport ? (
            <dl className="space-y-2 text-xs text-[#202124] border-t border-[#E9E9EC] pt-3">
              <div className="flex justify-between gap-2">
                <dt className="text-[#6B7280]">File</dt>
                <dd className="font-mono-tabular font-medium">{overview.latestImport.fileName}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#6B7280]">Type</dt>
                <dd className="capitalize">{overview.latestImport.importType}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#6B7280]">Imported / Rejected</dt>
                <dd className="font-mono-tabular">
                  {overview.latestImport.importedCount} / {overview.latestImport.rejectedCount}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#6B7280]">Imported at</dt>
                <dd>{formatIstTimestamp(overview.latestImport.importedAt)}</dd>
              </div>
            </dl>
          ) : (
            <p className="text-xs text-[#6B7280]">No import records yet.</p>
          )}
        </section>

        <section className="lg:col-span-7 rounded-[18px] border border-[#E9E9EC] bg-white p-5 space-y-3 shadow-[0_1px_3px_rgba(32,33,36,0.04)]">
          <h3 className="text-sm font-bold text-[#202124]">Recent Administrative Audit Trail</h3>
          {overview.recentAudit.length === 0 ? (
            <p className="text-xs text-[#6B7280] py-3">
              No administrative actions recorded in this session yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#E9E9EC] bg-[#FAFAFA] text-[#6B7280]">
                    <th className="py-2.5 px-3 font-semibold">Action</th>
                    <th className="py-2.5 px-3 font-semibold">Summary</th>
                    <th className="py-2.5 px-3 font-semibold">Admin</th>
                    <th className="py-2.5 px-3 font-semibold">Time (IST)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9E9EC]">
                  {overview.recentAudit.slice(0, 8).map((entry) => (
                    <tr key={entry.id} className="hover:bg-[#FAFAFA]">
                      <td className="py-2.5 px-3 font-mono-tabular font-medium text-[#202124] whitespace-nowrap">
                        {entry.actionType}
                      </td>
                      <td className="py-2.5 px-3 text-[#202124]">{entry.summary}</td>
                      <td className="py-2.5 px-3 text-[#6B7280]">{entry.adminEmail}</td>
                      <td className="py-2.5 px-3 text-[#6B7280] whitespace-nowrap tabular-nums">
                        {formatIstTimestamp(entry.timestamp)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
