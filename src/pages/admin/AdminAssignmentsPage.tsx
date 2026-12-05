import React, {useCallback, useEffect, useState} from 'react';
import {Bus as BusIcon, CheckCircle2, Link2Off, Radio, UserCheck, Users} from 'lucide-react';
import {LoadingState} from '../../components/common/CommonComponents';
import {useAuth} from '../../context/AuthContext';
import type {DriverBusAssignment, DriverProfile} from '../../lib/driverAssignment';
import type {Bus, BusPosition, Route} from '../../models/types';

interface AssignmentsPayload {
  drivers: DriverProfile[];
  assignments: DriverBusAssignment[];
  buses: Bus[];
  routes: Route[];
  livePositions: BusPosition[];
}

export const AdminAssignmentsPage: React.FC = () => {
  const {token} = useAuth();
  const [data, setData] = useState<AssignmentsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedDriverId, setSelectedDriverId] = useState('');
  const [selectedBusId, setSelectedBusId] = useState('');
  const [selectedRouteId, setSelectedRouteId] = useState('');
  const [feedback, setFeedback] = useState<{type: 'ok' | 'err'; text: string} | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const fetchAssignments = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/assignments', {
        headers: {
          Accept: 'application/json',
          ...(token ? {Authorization: `Bearer ${token}`} : {}),
        },
      });
      if (res.ok) {
        const json = (await res.json()) as AssignmentsPayload;
        setData(json);
        if (json.drivers[0]) {
          setSelectedDriverId((prev) => prev || json.drivers[0].id);
        }
        const activeBuses = json.buses.filter((b) => b.active);
        if (activeBuses[0]) {
          setSelectedBusId((prev) => prev || activeBuses[0].id);
          setSelectedRouteId(
            (prev) => prev || activeBuses[0].routeIds[0] || json.routes[0]?.id || ''
          );
        }
      }
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void fetchAssignments();
  }, [fetchAssignments]);

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDriverId || !selectedBusId) return;
    setSubmitting(true);
    setFeedback(null);

    try {
      const res = await fetch('/api/admin/assignments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...(token ? {Authorization: `Bearer ${token}`} : {}),
        },
        body: JSON.stringify({
          driverId: selectedDriverId,
          busId: selectedBusId,
          routeId: selectedRouteId,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        driver?: DriverProfile;
      };
      if (!res.ok || !json.ok) {
        setFeedback({type: 'err', text: json.error || 'Assignment failed.'});
      } else {
        setFeedback({
          type: 'ok',
          text: `Assigned ${json.driver?.name} to bus ${json.driver?.assignedBusId} on route ${json.driver?.assignedRouteId}.`,
        });
        await fetchAssignments();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnassign = async (driverId: string) => {
    setFeedback(null);
    const res = await fetch(`/api/admin/assignments/${encodeURIComponent(driverId)}`, {
      method: 'DELETE',
      headers: {
        Accept: 'application/json',
        ...(token ? {Authorization: `Bearer ${token}`} : {}),
      },
    });
    if (res.ok) {
      setFeedback({type: 'ok', text: `Released bus assignment for driver ${driverId}.`});
      await fetchAssignments();
    }
  };

  if (loading || !data) {
    return <LoadingState label="Loading driver-to-bus assignments…" />;
  }

  const activeBuses = data.buses.filter((b) => b.active);
  const activeRoutes = data.routes.filter((r) => r.operatingStatus === 'active');
  const busMap = new Map(data.buses.map((b) => [b.id, b]));
  const routeMap = new Map(data.routes.map((r) => [r.id, r]));
  const livePosSet = new Set(data.livePositions.map((p) => p.busId));

  return (
    <div className="space-y-6" data-testid="admin-assignments-page">
      <div>
        <h2 className="text-lg font-bold text-[#202124]">
          Driver-to-Bus Assignments &amp; Role Management
        </h2>
        <p className="text-xs text-[#6B7280] mt-0.5">
          Assign KMT drivers to active fleet vehicles and routes. One-to-one conflict resolution automatically releases prior assignments.
        </p>
      </div>

      {/* Assign Driver to Bus Form */}
      <form
        onSubmit={(e) => void handleAssign(e)}
        className="rounded-[18px] border border-[#E9E9EC] bg-white p-5 shadow-[0_1px_3px_rgba(32,33,36,0.04)] space-y-4"
      >
        <div className="flex items-center gap-2 text-sm font-bold text-[#202124]">
          <UserCheck className="w-4 h-4 text-[#D92332]" aria-hidden="true" />
          <span>Assign Driver to Bus &amp; Route</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div>
            <label
              htmlFor="assign-driver-select"
              className="block text-xs font-semibold text-[#202124] mb-1"
            >
              Select Driver
            </label>
            <select
              id="assign-driver-select"
              data-testid="assign-driver-select"
              value={selectedDriverId}
              onChange={(e) => setSelectedDriverId(e.target.value)}
              className="w-full min-h-[42px] rounded-[10px] border border-[#E9E9EC] bg-[#FAFAFA] px-3 py-2 text-xs font-semibold text-[#202124]"
            >
              {data.drivers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.employeeCode} · {d.status.toUpperCase()})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="assign-bus-select"
              className="block text-xs font-semibold text-[#202124] mb-1"
            >
              Select Active Bus
            </label>
            <select
              id="assign-bus-select"
              data-testid="assign-bus-select"
              value={selectedBusId}
              onChange={(e) => {
                const nextBusId = e.target.value;
                setSelectedBusId(nextBusId);
                const matchedBus = busMap.get(nextBusId);
                if (matchedBus?.routeIds[0]) {
                  setSelectedRouteId(matchedBus.routeIds[0]);
                }
              }}
              className="w-full min-h-[42px] rounded-[10px] border border-[#E9E9EC] bg-[#FAFAFA] px-3 py-2 text-xs font-semibold text-[#202124]"
            >
              {activeBuses.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.displayName} ({b.vehicleNumber})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="assign-route-select"
              className="block text-xs font-semibold text-[#202124] mb-1"
            >
              Select Route
            </label>
            <select
              id="assign-route-select"
              data-testid="assign-route-select"
              value={selectedRouteId}
              onChange={(e) => setSelectedRouteId(e.target.value)}
              className="w-full min-h-[42px] rounded-[10px] border border-[#E9E9EC] bg-[#FAFAFA] px-3 py-2 text-xs font-semibold text-[#202124]"
            >
              {activeRoutes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.routeNumber} · {r.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={submitting}
            data-testid="assign-submit-btn"
            className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-[10px] bg-[#D92332] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#B91F2C] transition-colors disabled:opacity-60"
          >
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            <span>{submitting ? 'Assigning…' : 'Assign Driver to Bus'}</span>
          </button>
        </div>

        {feedback && (
          <div
            data-testid="assign-feedback-banner"
            className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold border ${
              feedback.type === 'ok'
                ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                : 'bg-[#FFF0F1] border-[#FECDD3] text-[#B91F2C]'
            }`}
          >
            {feedback.text}
          </div>
        )}
      </form>

      {/* Driver Roster & Active Bus Links */}
      <div className="rounded-[18px] border border-[#E9E9EC] bg-white overflow-hidden shadow-[0_1px_3px_rgba(32,33,36,0.04)]">
        <div className="px-5 py-4 border-b border-[#E9E9EC] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#D92332]" aria-hidden="true" />
            <h3 className="text-sm font-bold text-[#202124]">
              KMT Driver Roster ({data.drivers.length})
            </h3>
          </div>
        </div>

        <div className="divide-y divide-[#E9E9EC]">
          {data.drivers.map((drv) => {
            const bus = drv.assignedBusId ? busMap.get(drv.assignedBusId) : null;
            const route = drv.assignedRouteId ? routeMap.get(drv.assignedRouteId) : null;
            const isStreamingLive = drv.assignedBusId ? livePosSet.has(drv.assignedBusId) : false;

            return (
              <div
                key={drv.id}
                className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[#202124]">{drv.name}</span>
                    <span className="rounded-md bg-[#FAFAFA] border border-[#E9E9EC] px-2 py-0.5 font-mono-tabular text-[11px] font-semibold text-[#6B7280]">
                      {drv.employeeCode}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                        drv.status === 'assigned'
                          ? 'bg-[#FFF0F1] text-[#D92332] border border-[#FECDD3]'
                          : 'bg-[#F3F4F6] text-[#6B7280]'
                      }`}
                    >
                      {drv.status}
                    </span>
                    {isStreamingLive && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#218653] px-2 py-0.5 text-[10px] font-bold text-white">
                        <Radio className="w-3 h-3 animate-pulse" aria-hidden="true" />
                        LIVE PHONE GPS
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#6B7280]">
                    {drv.email} · {drv.phone} · {drv.shiftWindow}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {bus ? (
                    <>
                      <span className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#E9E9EC] bg-[#FAFAFA] px-3 py-1.5 text-xs font-semibold text-[#202124]">
                        <BusIcon className="w-3.5 h-3.5 text-[#D92332]" aria-hidden="true" />
                        <span>
                          {bus.displayName} ({bus.vehicleNumber})
                          {route ? ` · ${route.routeNumber}` : ''}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleUnassign(drv.id)}
                        className="inline-flex items-center gap-1 rounded-[10px] border border-[#E9E9EC] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#6B7280] hover:border-[#D92332] hover:text-[#D92332] transition-colors"
                      >
                        <Link2Off className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Unassign</span>
                      </button>
                    </>
                  ) : (
                    <span className="text-xs font-medium text-[#6B7280]">
                      Available for assignment
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
