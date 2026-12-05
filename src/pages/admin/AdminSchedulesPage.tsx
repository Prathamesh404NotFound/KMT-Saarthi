import React, {useMemo, useState} from 'react';
import {Clock, Plus, Trash2} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useTransit} from '../../context/TransitContext';
import {ConfirmDialog} from '../../components/common/CommonComponents';
import {formatLocalTimeDisplay, parseLocalTimeToMinutes} from '../../lib/time';
import type {ScheduleEntry, ServiceDayType} from '../../models/types';

export const AdminSchedulesPage: React.FC = () => {
  const {adminFetch} = useAuth();
  const {routes, stops, schedules, stopsById, routesById, refreshTransitData} = useTransit();

  const [filterRouteId, setFilterRouteId] = useState<string>(routes[0]?.id ?? '');
  const [filterDayType, setFilterDayType] = useState<ServiceDayType | 'all'>('all');

  const [id, setId] = useState('');
  const [routeId, setRouteId] = useState(routes[0]?.id ?? '');
  const [stopId, setStopId] = useState('');
  const [tripId, setTripId] = useState('');
  const [departureTime, setDepartureTime] = useState('08:30');
  const [arrivalTime, setArrivalTime] = useState('');
  const [serviceDayType, setServiceDayType] = useState<ServiceDayType>('weekday');
  const [effectiveFrom, setEffectiveFrom] = useState('2026-01-01');
  const [effectiveUntil, setEffectiveUntil] = useState('2027-12-31');
  const [active, setActive] = useState(true);

  const [feedback, setFeedback] = useState<{type: 'ok' | 'err'; text: string} | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ScheduleEntry | null>(null);

  const selectedFormRoute = routesById.get(routeId);
  const routeStops = useMemo(() => {
    if (!selectedFormRoute) return stops;
    return selectedFormRoute.orderedStopIds
      .map((sid) => stopsById.get(sid))
      .filter((s): s is NonNullable<typeof s> => Boolean(s));
  }, [selectedFormRoute, stops, stopsById]);

  const filteredSchedules = useMemo(() => {
    return schedules
      .filter((s) => (!filterRouteId || s.routeId === filterRouteId))
      .filter((s) => (filterDayType === 'all' ? true : s.serviceDayType === filterDayType))
      .sort((a, b) => {
        const ta = parseLocalTimeToMinutes(a.departureTime) ?? 0;
        const tb = parseLocalTimeToMinutes(b.departureTime) ?? 0;
        return ta - tb;
      });
  }, [schedules, filterRouteId, filterDayType]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const chosenStop = stopId || routeStops[0]?.id || '';
    if (!chosenStop) {
      setFeedback({type: 'err', text: 'Select a valid stop along the route.'});
      return;
    }

    const generatedId =
      id.trim() || `SCH-${routeId.replace(/[^A-Z0-9]/gi, '').slice(-4)}-${Date.now().toString().slice(-4)}`;

    const payload = {
      id: generatedId,
      routeId,
      stopId: chosenStop,
      tripId: tripId.trim() || `TRIP-${departureTime.replace(':', '')}`,
      departureTime: departureTime.trim(),
      arrivalTime: arrivalTime.trim() || undefined,
      serviceDayType,
      effectiveFrom,
      effectiveUntil,
      active,
    };

    const res = await adminFetch('/api/admin/schedules', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {error?: string};
    if (!res.ok) {
      setFeedback({type: 'err', text: data.error || 'Failed to add schedule entry.'});
      return;
    }

    await refreshTransitData();
    setFeedback({
      type: 'ok',
      text: `Added ${payload.departureTime} IST departure (${payload.id}) on ${payload.routeId}.`,
    });
    setId('');
    setTripId('');
    setArrivalTime('');
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const res = await adminFetch(`/api/admin/schedules/${encodeURIComponent(deleteTarget.id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      await refreshTransitData();
      setFeedback({type: 'ok', text: `Deleted schedule entry ${deleteTarget.id}.`});
    }
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-[#202124] tracking-tight">Timetables &amp; Schedules</h2>
        <p className="text-xs text-[#6B7280] mt-0.5">
          Manage route departures stored strictly in Indian Standard Time (IST, 24-hour HH:mm). Never converted to UTC.
        </p>
      </div>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-[18px] border border-[#E9E9EC] bg-white p-5 space-y-4 shadow-[0_1px_3px_rgba(32,33,36,0.04)]"
      >
        <h3 className="text-sm font-bold text-[#202124]">Add Schedule Entry</h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label htmlFor="sch-route" className="block text-xs font-semibold text-[#202124] mb-1">
              Route
            </label>
            <select
              id="sch-route"
              required
              value={routeId}
              onChange={(e) => {
                setRouteId(e.target.value);
                setStopId('');
              }}
              className="w-full rounded-[12px] border border-[#E9E9EC] bg-white px-3 py-2 text-xs text-[#202124] focus:border-[#D92332] focus:outline-none"
            >
              {routes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.routeNumber} · {r.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="sch-stop" className="block text-xs font-semibold text-[#202124] mb-1">
              Stop on Route
            </label>
            <select
              id="sch-stop"
              required
              value={stopId || routeStops[0]?.id || ''}
              onChange={(e) => setStopId(e.target.value)}
              className="w-full rounded-[12px] border border-[#E9E9EC] bg-white px-3 py-2 text-xs text-[#202124] focus:border-[#D92332] focus:outline-none"
            >
              {routeStops.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.id})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="sch-dep" className="block text-xs font-semibold text-[#202124] mb-1">
              Departure Time (IST HH:mm)
            </label>
            <input
              id="sch-dep"
              type="text"
              required
              pattern="^([01]\d|2[0-3]):([0-5]\d)$"
              value={departureTime}
              onChange={(e) => setDepartureTime(e.target.value)}
              placeholder="08:30"
              className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-2 text-xs font-mono-tabular text-[#202124] focus:border-[#D92332] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="sch-day" className="block text-xs font-semibold text-[#202124] mb-1">
              Service Day Type
            </label>
            <select
              id="sch-day"
              value={serviceDayType}
              onChange={(e) => setServiceDayType(e.target.value as ServiceDayType)}
              className="w-full rounded-[12px] border border-[#E9E9EC] bg-white px-3 py-2 text-xs text-[#202124] focus:border-[#D92332] focus:outline-none"
            >
              <option value="weekday">Weekday</option>
              <option value="weekend">Weekend</option>
              <option value="holiday">Holiday</option>
              <option value="daily">Daily</option>
            </select>
          </div>

          <div>
            <label htmlFor="sch-id" className="block text-xs font-semibold text-[#202124] mb-1">
              Entry ID (optional)
            </label>
            <input
              id="sch-id"
              type="text"
              value={id}
              onChange={(e) => setId(e.target.value)}
              placeholder="Auto-generated if blank"
              className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-2 text-xs font-mono-tabular text-[#202124] focus:border-[#D92332] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="sch-trip" className="block text-xs font-semibold text-[#202124] mb-1">
              Trip Code
            </label>
            <input
              id="sch-trip"
              type="text"
              value={tripId}
              onChange={(e) => setTripId(e.target.value)}
              placeholder="TRIP-R1-0830"
              className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-2 text-xs font-mono-tabular text-[#202124] focus:border-[#D92332] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="sch-from" className="block text-xs font-semibold text-[#202124] mb-1">
              Effective From
            </label>
            <input
              id="sch-from"
              type="date"
              required
              value={effectiveFrom}
              onChange={(e) => setEffectiveFrom(e.target.value)}
              className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-2 text-xs font-mono-tabular text-[#202124] focus:border-[#D92332] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="sch-until" className="block text-xs font-semibold text-[#202124] mb-1">
              Effective Until
            </label>
            <input
              id="sch-until"
              type="date"
              required
              value={effectiveUntil}
              onChange={(e) => setEffectiveUntil(e.target.value)}
              className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-2 text-xs font-mono-tabular text-[#202124] focus:border-[#D92332] focus:outline-none"
            />
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-[#202124]">
          <input
            type="checkbox"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
            className="accent-[#D92332]"
          />
          Active schedule entry
        </label>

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

        <div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-[12px] bg-[#D92332] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#B91F2C] transition-colors min-h-[42px]"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Add Schedule Entry
          </button>
        </div>
      </form>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Filter schedules by route"
            value={filterRouteId}
            onChange={(e) => setFilterRouteId(e.target.value)}
            className="rounded-[12px] border border-[#E9E9EC] bg-white px-3 py-2 text-xs text-[#202124] focus:border-[#D92332] focus:outline-none min-h-[38px]"
          >
            <option value="">All Routes</option>
            {routes.map((r) => (
              <option key={r.id} value={r.id}>
                {r.routeNumber} · {r.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter schedules by day type"
            value={filterDayType}
            onChange={(e) => setFilterDayType(e.target.value as ServiceDayType | 'all')}
            className="rounded-[12px] border border-[#E9E9EC] bg-white px-3 py-2 text-xs text-[#202124] focus:border-[#D92332] focus:outline-none min-h-[38px]"
          >
            <option value="all">All Day Types</option>
            <option value="weekday">Weekday</option>
            <option value="weekend">Weekend</option>
            <option value="holiday">Holiday</option>
            <option value="daily">Daily</option>
          </select>

          <span className="text-xs text-[#6B7280] tabular-nums">
            Showing {filteredSchedules.length} scheduled departures
          </span>
        </div>

        <div className="rounded-[18px] border border-[#E9E9EC] bg-white overflow-x-auto shadow-[0_1px_3px_rgba(32,33,36,0.04)]">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#E9E9EC] bg-[#FAFAFA] text-[#6B7280]">
                <th className="py-3 px-4 font-semibold">Departure (IST)</th>
                <th className="py-3 px-4 font-semibold">Route</th>
                <th className="py-3 px-4 font-semibold">Stop</th>
                <th className="py-3 px-4 font-semibold">Trip / Day</th>
                <th className="py-3 px-4 font-semibold">Effective Window</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E9E9EC]">
              {filteredSchedules.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 px-4 text-center text-[#6B7280]">
                    <Clock className="w-5 h-5 mx-auto mb-1.5 text-[#9298A2]" aria-hidden="true" />
                    No timetable entries match this filter. Routes without entries honestly display an unavailable schedule notice to passengers.
                  </td>
                </tr>
              ) : (
                filteredSchedules.slice(0, 120).map((sch) => {
                  const r = routesById.get(sch.routeId);
                  const s = stopsById.get(sch.stopId);
                  return (
                    <tr key={sch.id} className="hover:bg-[#FAFAFA]">
                      <td className="py-2.5 px-4 font-mono-tabular font-semibold text-[#202124] whitespace-nowrap">
                        {sch.departureTime}{' '}
                        <span className="font-normal text-[#6B7280]">
                          ({formatLocalTimeDisplay(sch.departureTime)})
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-mono-tabular text-[#202124]">
                        {r ? r.routeNumber : sch.routeId}
                      </td>
                      <td className="py-2.5 px-4 text-[#202124]">{s ? s.name : sch.stopId}</td>
                      <td className="py-2.5 px-4 text-[#6B7280]">
                        <span className="font-mono-tabular">{sch.tripId}</span> · {sch.serviceDayType}
                      </td>
                      <td className="py-2.5 px-4 font-mono-tabular text-[#6B7280] whitespace-nowrap">
                        {sch.effectiveFrom} → {sch.effectiveUntil}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(sch)}
                          className="inline-flex items-center gap-1 rounded-[10px] border border-[#F5C2C7] px-2.5 py-1.5 text-xs font-medium text-[#D92332] hover:bg-[#FFF0F1] transition-colors"
                        >
                          <Trash2 className="w-3 h-3" aria-hidden="true" />
                          Delete
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete schedule entry?"
        description={`Remove ${deleteTarget?.departureTime} IST (${deleteTarget?.id}) from passenger timetables?`}
        confirmLabel="Delete entry"
        destructive
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
