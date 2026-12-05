import React, {useState} from 'react';
import {Archive, ArrowDown, ArrowUp, Edit2, Plus, X} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useTransit} from '../../context/TransitContext';
import {ConfirmDialog, DataSourceTag} from '../../components/common/CommonComponents';
import type {OperatingStatus, Route, ServiceDayType, VerificationStatus} from '../../models/types';

export const AdminRoutesPage: React.FC = () => {
  const {adminFetch} = useAuth();
  const {routes, stops, stopsById, refreshTransitData} = useTransit();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [id, setId] = useState('');
  const [routeNumber, setRouteNumber] = useState('');
  const [name, setName] = useState('');
  const [nameMr, setNameMr] = useState('');
  const [nameHi, setNameHi] = useState('');
  const [orderedStopIds, setOrderedStopIds] = useState<string[]>([]);
  const [stopToAdd, setStopToAdd] = useState('');
  const [estimatedDurationMinutes, setEstimatedDurationMinutes] = useState('25');
  const [serviceDays, setServiceDays] = useState<ServiceDayType[]>(['weekday', 'weekend']);
  const [operatingStatus, setOperatingStatus] = useState<OperatingStatus>('active');
  const [verificationStatus, setVerificationStatus] = useState<VerificationStatus>('demo');
  const [feedback, setFeedback] = useState<{type: 'ok' | 'err'; text: string} | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Route | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setId('');
    setRouteNumber('');
    setName('');
    setNameMr('');
    setNameHi('');
    setOrderedStopIds([]);
    setEstimatedDurationMinutes('25');
    setServiceDays(['weekday', 'weekend']);
    setOperatingStatus('active');
    setVerificationStatus('demo');
  };

  const handleEdit = (route: Route) => {
    setEditingId(route.id);
    setId(route.id);
    setRouteNumber(route.routeNumber);
    setName(route.name);
    setNameMr(route.nameMr);
    setNameHi(route.nameHi);
    setOrderedStopIds([...route.orderedStopIds]);
    setEstimatedDurationMinutes(String(route.estimatedDurationMinutes));
    setServiceDays([...route.serviceDays]);
    setOperatingStatus(route.operatingStatus);
    setVerificationStatus(route.verificationStatus);
    setFeedback(null);
  };

  const handleAddStop = () => {
    if (!stopToAdd || orderedStopIds.includes(stopToAdd)) return;
    setOrderedStopIds((prev) => [...prev, stopToAdd]);
    setStopToAdd('');
  };

  const moveStop = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= orderedStopIds.length) return;
    const copy = [...orderedStopIds];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    setOrderedStopIds(copy);
  };

  const toggleServiceDay = (day: ServiceDayType) => {
    setServiceDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (orderedStopIds.length < 2) {
      setFeedback({type: 'err', text: 'A route must include at least 2 distinct ordered stops.'});
      return;
    }

    const payload = {
      id: id.trim(),
      routeNumber: routeNumber.trim(),
      name: name.trim(),
      nameMr: nameMr.trim(),
      nameHi: nameHi.trim(),
      originStopId: orderedStopIds[0],
      destinationStopId: orderedStopIds[orderedStopIds.length - 1],
      orderedStopIds,
      estimatedDurationMinutes: Number(estimatedDurationMinutes),
      serviceDays,
      operatingStatus,
      verificationStatus,
    };

    const url = editingId
      ? `/api/admin/routes/${encodeURIComponent(editingId)}`
      : '/api/admin/routes';
    const method = editingId ? 'PUT' : 'POST';

    const res = await adminFetch(url, {method, body: JSON.stringify(payload)});
    const data = (await res.json()) as {error?: string};
    if (!res.ok) {
      setFeedback({type: 'err', text: data.error || 'Failed to save route.'});
      return;
    }

    await refreshTransitData();
    setFeedback({type: 'ok', text: editingId ? `Updated route ${editingId}.` : `Created route ${payload.id}.`});
    resetForm();
  };

  const handleConfirmArchive = async () => {
    if (!archiveTarget) return;
    const res = await adminFetch(`/api/admin/routes/${encodeURIComponent(archiveTarget.id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      await refreshTransitData();
      setFeedback({type: 'ok', text: `Archived route ${archiveTarget.routeNumber}.`});
    }
    setArchiveTarget(null);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-[#202124] tracking-tight">Routes Management</h2>
        <p className="text-xs text-[#6B7280] mt-0.5">
          Configure multilingual route names, ordered stop sequences, service days, and operational status.
        </p>
      </div>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-[18px] border border-[#E9E9EC] bg-white p-5 space-y-4 shadow-[0_1px_3px_rgba(32,33,36,0.04)]"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#202124]">
            {editingId ? `Edit Route (${editingId})` : 'Create Route'}
          </h3>
          {editingId && (
            <button type="button" onClick={resetForm} className="text-xs font-semibold text-[#D92332] hover:underline">
              New route
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="route-id" className="block text-xs font-semibold text-[#202124] mb-1">
              Route ID
            </label>
            <input
              id="route-id"
              type="text"
              required
              disabled={Boolean(editingId)}
              value={id}
              onChange={(e) => setId(e.target.value)}
              placeholder="DEMO-ROUTE-06"
              className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-2 text-xs font-mono-tabular text-[#202124] focus:border-[#D92332] focus:outline-none disabled:bg-[#F3F4F6]"
            />
          </div>
          <div>
            <label htmlFor="route-num" className="block text-xs font-semibold text-[#202124] mb-1">
              Route Number
            </label>
            <input
              id="route-num"
              type="text"
              required
              value={routeNumber}
              onChange={(e) => setRouteNumber(e.target.value)}
              placeholder="DEMO-06"
              className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-2 text-xs font-mono-tabular text-[#202124] focus:border-[#D92332] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="route-dur" className="block text-xs font-semibold text-[#202124] mb-1">
              Est. Duration (minutes)
            </label>
            <input
              id="route-dur"
              type="number"
              min={1}
              max={360}
              required
              value={estimatedDurationMinutes}
              onChange={(e) => setEstimatedDurationMinutes(e.target.value)}
              className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-2 text-xs font-mono-tabular text-[#202124] focus:border-[#D92332] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="route-name" className="block text-xs font-semibold text-[#202124] mb-1">
              English Name
            </label>
            <input
              id="route-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-2 text-xs text-[#202124] focus:border-[#D92332] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="route-name-mr" className="block text-xs font-semibold text-[#202124] mb-1">
              Marathi Name (मराठी)
            </label>
            <input
              id="route-name-mr"
              type="text"
              required
              value={nameMr}
              onChange={(e) => setNameMr(e.target.value)}
              className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-2 text-xs text-[#202124] focus:border-[#D92332] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="route-name-hi" className="block text-xs font-semibold text-[#202124] mb-1">
              Hindi Name (हिन्दी)
            </label>
            <input
              id="route-name-hi"
              type="text"
              required
              value={nameHi}
              onChange={(e) => setNameHi(e.target.value)}
              className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-2 text-xs text-[#202124] focus:border-[#D92332] focus:outline-none"
            />
          </div>
        </div>

        {/* Ordered Stop Sequence Builder */}
        <div className="space-y-2 border-t border-[#E9E9EC] pt-3">
          <label htmlFor="route-add-stop" className="block text-xs font-semibold text-[#202124]">
            Ordered Stop Sequence ({orderedStopIds.length} stops — first = origin, last = destination)
          </label>
          <div className="flex gap-2">
            <select
              id="route-add-stop"
              value={stopToAdd}
              onChange={(e) => setStopToAdd(e.target.value)}
              className="flex-1 rounded-[12px] border border-[#E9E9EC] bg-white px-3 py-2 text-xs text-[#202124] focus:border-[#D92332] focus:outline-none"
            >
              <option value="">Select a stop to append…</option>
              {stops
                .filter((s) => s.active && !orderedStopIds.includes(s.id))
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.id})
                  </option>
                ))}
            </select>
            <button
              type="button"
              onClick={handleAddStop}
              className="rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] px-3.5 py-2 text-xs font-semibold text-[#202124] hover:border-[#D92332] hover:text-[#D92332] transition-colors"
            >
              Add Stop
            </button>
          </div>

          {orderedStopIds.length > 0 && (
            <ol className="divide-y divide-[#E9E9EC] rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA]">
              {orderedStopIds.map((sid, idx) => {
                const stop = stopsById.get(sid);
                return (
                  <li key={sid} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                    <span>
                      <span className="font-mono-tabular font-semibold text-[#6B7280] mr-2">
                        {idx + 1}.
                      </span>
                      <span className="font-medium text-[#202124]">{stop?.name || sid}</span>
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveStop(idx, -1)}
                        disabled={idx === 0}
                        aria-label={`Move ${stop?.name || sid} up`}
                        className="p-1 rounded-[8px] border border-[#E9E9EC] bg-white text-[#202124] disabled:opacity-40"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveStop(idx, 1)}
                        disabled={idx === orderedStopIds.length - 1}
                        aria-label={`Move ${stop?.name || sid} down`}
                        className="p-1 rounded-[8px] border border-[#E9E9EC] bg-white text-[#202124] disabled:opacity-40"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setOrderedStopIds((prev) => prev.filter((item) => item !== sid))
                        }
                        aria-label={`Remove ${stop?.name || sid}`}
                        className="p-1 rounded-[8px] border border-[#F5C2C7] bg-white text-[#D92332] hover:bg-[#FFF0F1]"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <span className="block text-xs font-semibold text-[#202124] mb-1">Service Days</span>
            <div className="flex flex-wrap gap-3 text-xs text-[#202124]">
              {(['weekday', 'weekend', 'holiday'] as const).map((day) => (
                <label key={day} className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={serviceDays.includes(day)}
                    onChange={() => toggleServiceDay(day)}
                    className="accent-[#D92332]"
                  />
                  <span className="capitalize">{day}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="route-op-status" className="block text-xs font-semibold text-[#202124] mb-1">
              Operating Status
            </label>
            <select
              id="route-op-status"
              value={operatingStatus}
              onChange={(e) => setOperatingStatus(e.target.value as OperatingStatus)}
              className="w-full rounded-[12px] border border-[#E9E9EC] bg-white px-3 py-2 text-xs text-[#202124] focus:border-[#D92332] focus:outline-none"
            >
              <option value="active">Active</option>
              <option value="partial">Partial</option>
              <option value="suspended">Suspended</option>
              <option value="archived">Archived</option>
            </select>
          </div>

          <div>
            <label htmlFor="route-verif" className="block text-xs font-semibold text-[#202124] mb-1">
              Verification Status
            </label>
            <select
              id="route-verif"
              value={verificationStatus}
              onChange={(e) => setVerificationStatus(e.target.value as VerificationStatus)}
              className="w-full rounded-[12px] border border-[#E9E9EC] bg-white px-3 py-2 text-xs text-[#202124] focus:border-[#D92332] focus:outline-none"
            >
              <option value="demo">Demo</option>
              <option value="unverified">Unverified</option>
              <option value="verified">Verified</option>
            </select>
          </div>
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
          {editingId ? 'Save Route' : 'Create Route'}
        </button>
      </form>

      {/* Routes Table */}
      <div className="rounded-[18px] border border-[#E9E9EC] bg-white overflow-x-auto shadow-[0_1px_3px_rgba(32,33,36,0.04)]">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-[#E9E9EC] bg-[#FAFAFA] text-[#6B7280]">
              <th className="py-3 px-4 font-semibold">Route</th>
              <th className="py-3 px-4 font-semibold">Stops</th>
              <th className="py-3 px-4 font-semibold">Status</th>
              <th className="py-3 px-4 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E9E9EC]">
            {routes.map((route) => (
              <tr key={route.id} className="hover:bg-[#FAFAFA]">
                <td className="py-3 px-4">
                  <div className="font-semibold text-[#202124]">
                    <span className="inline-block font-mono-tabular mr-2 px-1.5 py-0.5 rounded bg-[#D92332] text-white text-[11px]">
                      {route.routeNumber}
                    </span>
                    {route.name}
                  </div>
                  <div className="text-[#6B7280] font-mono-tabular mt-0.5">{route.id}</div>
                </td>
                <td className="py-3 px-4 tabular-nums text-[#202124]">
                  {route.orderedStopIds.length} stops · {route.estimatedDurationMinutes} min
                </td>
                <td className="py-3 px-4">
                  <div className="flex items-center gap-2">
                    <DataSourceTag status={route.verificationStatus} />
                    <span className="capitalize text-[#202124]">{route.operatingStatus}</span>
                  </div>
                </td>
                <td className="py-3 px-4 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleEdit(route)}
                    className="inline-flex items-center gap-1 rounded-[10px] border border-[#E9E9EC] px-2.5 py-1.5 text-xs font-medium text-[#202124] hover:border-[#D92332] hover:text-[#D92332] mr-2 transition-colors"
                  >
                    <Edit2 className="w-3 h-3" aria-hidden="true" />
                    Edit
                  </button>
                  {route.operatingStatus !== 'archived' && (
                    <button
                      type="button"
                      onClick={() => setArchiveTarget(route)}
                      className="inline-flex items-center gap-1 rounded-[10px] border border-[#F5C2C7] px-2.5 py-1.5 text-xs font-medium text-[#D92332] hover:bg-[#FFF0F1] transition-colors"
                    >
                      <Archive className="w-3 h-3" aria-hidden="true" />
                      Archive
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title="Archive route?"
        description={`Archiving route "${archiveTarget?.routeNumber}" removes it from active journey search while retaining timetable history.`}
        confirmLabel="Archive Route"
        destructive
        onConfirm={() => void handleConfirmArchive()}
        onCancel={() => setArchiveTarget(null)}
      />
    </div>
  );
};
