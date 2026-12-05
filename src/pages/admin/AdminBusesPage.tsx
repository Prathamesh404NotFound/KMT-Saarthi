import React, {useMemo, useState} from 'react';
import {Edit2, Plus, PowerOff} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useTransit} from '../../context/TransitContext';
import {ConfirmDialog, TrackingStateTag} from '../../components/common/CommonComponents';
import {evaluatePositionFreshness, formatRelativeAge} from '../../lib/freshness';
import type {Bus} from '../../models/types';

export const AdminBusesPage: React.FC = () => {
  const {adminFetch} = useAuth();
  const {buses, routes, positions, settings, isOnline, refreshTransitData} = useTransit();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [id, setId] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [routeId, setRouteId] = useState('');
  const [active, setActive] = useState(true);
  const [trackingEnabled, setTrackingEnabled] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [feedback, setFeedback] = useState<{type: 'ok' | 'err'; text: string} | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<Bus | null>(null);

  const posMap = useMemo(() => new Map(positions.map((p) => [p.busId, p])), [positions]);

  const filteredBuses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return buses;
    return buses.filter((b) =>
      [b.id, b.vehicleNumber, b.displayName, ...b.routeIds].join(' ').toLowerCase().includes(q)
    );
  }, [buses, searchQuery]);

  const resetForm = () => {
    setEditingId(null);
    setId('');
    setVehicleNumber('');
    setDisplayName('');
    setRouteId('');
    setActive(true);
    setTrackingEnabled(true);
  };

  const handleEdit = (bus: Bus) => {
    setEditingId(bus.id);
    setId(bus.id);
    setVehicleNumber(bus.vehicleNumber);
    setDisplayName(bus.displayName);
    setRouteId(bus.routeIds[0] || '');
    setActive(bus.active);
    setTrackingEnabled(bus.trackingEnabled);
    setFeedback(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const payload = {
      id: id.trim(),
      vehicleNumber: vehicleNumber.trim(),
      displayName: displayName.trim(),
      routeIds: routeId ? [routeId] : [],
      active,
      trackingEnabled,
    };

    const url = editingId
      ? `/api/admin/buses/${encodeURIComponent(editingId)}`
      : '/api/admin/buses';
    const method = editingId ? 'PUT' : 'POST';

    const res = await adminFetch(url, {method, body: JSON.stringify(payload)});
    const data = (await res.json()) as {error?: string};
    if (!res.ok) {
      setFeedback({type: 'err', text: data.error || 'Failed to save bus.'});
      return;
    }

    await refreshTransitData();
    setFeedback({type: 'ok', text: editingId ? `Updated bus ${editingId}.` : `Added bus ${payload.id}.`});
    resetForm();
  };

  const handleConfirmDeactivate = async () => {
    if (!deactivateTarget) return;
    const res = await adminFetch(`/api/admin/buses/${encodeURIComponent(deactivateTarget.id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      await refreshTransitData();
      setFeedback({type: 'ok', text: `Deactivated bus ${deactivateTarget.id}.`});
    }
    setDeactivateTarget(null);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-[#202124] tracking-tight">Fleet &amp; Buses Management</h2>
        <p className="text-xs text-[#6B7280] mt-0.5">
          Register demo or authorised vehicles, assign routes, toggle tracking eligibility, and inspect live telemetry freshness.
        </p>
      </div>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-[18px] border border-[#E9E9EC] bg-white p-5 space-y-4 shadow-[0_1px_3px_rgba(32,33,36,0.04)]"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#202124]">
            {editingId ? `Edit Bus (${editingId})` : 'Add Bus'}
          </h3>
          {editingId && (
            <button type="button" onClick={resetForm} className="text-xs font-semibold text-[#D92332] hover:underline">
              New bus
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label htmlFor="bus-id" className="block text-xs font-semibold text-[#202124] mb-1">
              Bus ID
            </label>
            <input
              id="bus-id"
              type="text"
              required
              disabled={Boolean(editingId)}
              value={id}
              onChange={(e) => setId(e.target.value)}
              placeholder="DEMO-BUS-06"
              className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-2 text-xs font-mono-tabular text-[#202124] focus:border-[#D92332] focus:outline-none disabled:bg-[#F3F4F6]"
            />
          </div>

          <div>
            <label htmlFor="bus-veh" className="block text-xs font-semibold text-[#202124] mb-1">
              Vehicle Identifier
            </label>
            <input
              id="bus-veh"
              type="text"
              required
              value={vehicleNumber}
              onChange={(e) => setVehicleNumber(e.target.value)}
              placeholder="DEMO-VEH-06"
              className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-2 text-xs font-mono-tabular text-[#202124] focus:border-[#D92332] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="bus-name" className="block text-xs font-semibold text-[#202124] mb-1">
              Display Name
            </label>
            <input
              id="bus-name"
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Demo Bus 06 · Shuttle"
              className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-2 text-xs text-[#202124] focus:border-[#D92332] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="bus-route" className="block text-xs font-semibold text-[#202124] mb-1">
              Assigned Route
            </label>
            <select
              id="bus-route"
              value={routeId}
              onChange={(e) => setRouteId(e.target.value)}
              className="w-full rounded-[12px] border border-[#E9E9EC] bg-white px-3 py-2 text-xs text-[#202124] focus:border-[#D92332] focus:outline-none"
            >
              <option value="">Unassigned</option>
              {routes
                .filter((r) => r.operatingStatus !== 'archived')
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.routeNumber} · {r.name}
                  </option>
                ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap gap-5 text-xs text-[#202124]">
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              className="accent-[#D92332]"
            />
            Active vehicle
          </label>
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={trackingEnabled}
              onChange={(e) => setTrackingEnabled(e.target.checked)}
              className="accent-[#D92332]"
            />
            Tracking enabled
          </label>
        </div>

        {feedback && (
          <p
            role="status"
            className={`rounded-[12px] px-3 py-2 text-xs font-medium border ${
              feedback.type === 'ok'
                ? 'bg-[#E9F7EF] border-[#B7E1CD] text-[#218653]'
                : 'bg-[#FFF0F1] border-[#F5C2C7] text-[#B91F2C]'
            }`}
          >
            {feedback.text}
          </p>
        )}

        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-[12px] bg-[#D92332] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#B91F2C] transition-colors min-h-[42px]"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          {editingId ? 'Save Bus' : 'Add Bus'}
        </button>
      </form>

      <div className="space-y-3">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search buses by ID, vehicle code, or route…"
          aria-label="Search buses"
          className="w-full max-w-sm rounded-[12px] border border-[#E9E9EC] bg-white px-3.5 py-2 text-xs text-[#202124] focus:border-[#D92332] focus:outline-none min-h-[40px]"
        />

        <div className="rounded-[18px] border border-[#E9E9EC] bg-white overflow-x-auto shadow-[0_1px_3px_rgba(32,33,36,0.04)]">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#E9E9EC] bg-[#FAFAFA] text-[#6B7280]">
                <th className="py-3 px-4 font-semibold">Bus</th>
                <th className="py-3 px-4 font-semibold">Assigned Route</th>
                <th className="py-3 px-4 font-semibold">Latest Telemetry</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E9E9EC]">
              {filteredBuses.map((bus) => {
                const pos = posMap.get(bus.id);
                const fresh = evaluatePositionFreshness(
                  pos,
                  settings.freshnessThresholds,
                  Date.now(),
                  isOnline
                );
                return (
                  <tr key={bus.id} className="hover:bg-[#FAFAFA]">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#202124]">{bus.displayName}</div>
                      <div className="text-[#6B7280] font-mono-tabular">
                        {bus.id} · {bus.vehicleNumber}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-[#202124]">
                      {bus.routeIds.join(', ') || '—'}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <TrackingStateTag state={fresh.state} />
                        <span className="text-[#6B7280] tabular-nums">
                          {formatRelativeAge(fresh.ageSeconds)}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-[#202124]">
                      {bus.active ? 'Active' : 'Inactive'}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleEdit(bus)}
                        className="inline-flex items-center gap-1 rounded-[10px] border border-[#E9E9EC] px-2.5 py-1.5 text-xs font-medium text-[#202124] hover:border-[#D92332] hover:text-[#D92332] mr-2 transition-colors"
                      >
                        <Edit2 className="w-3 h-3" aria-hidden="true" />
                        Edit
                      </button>
                      {bus.active && (
                        <button
                          type="button"
                          onClick={() => setDeactivateTarget(bus)}
                          className="inline-flex items-center gap-1 rounded-[10px] border border-[#F5C2C7] px-2.5 py-1.5 text-xs font-medium text-[#D92332] hover:bg-[#FFF0F1] transition-colors"
                        >
                          <PowerOff className="w-3 h-3" aria-hidden="true" />
                          Deactivate
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deactivateTarget)}
        title="Deactivate vehicle?"
        description={`Deactivating "${deactivateTarget?.displayName}" stops it from appearing on the passenger tracking map.`}
        confirmLabel="Deactivate"
        destructive
        onConfirm={() => void handleConfirmDeactivate()}
        onCancel={() => setDeactivateTarget(null)}
      />
    </div>
  );
};
