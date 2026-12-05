import React, {useState} from 'react';
import {AlertTriangle, CheckCircle2, Edit2, Eye, Plus} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useTransit} from '../../context/TransitContext';
import {AlertSeverityTag, ConfirmDialog} from '../../components/common/CommonComponents';
import {evaluateAlertEffectiveStatus, formatIstTimestamp} from '../../lib/time';
import type {AlertSeverity, AlertStatus, ServiceAlert} from '../../models/types';

export const AdminAlertsPage: React.FC = () => {
  const {adminFetch} = useAuth();
  const {alerts, routes, stops, refreshTransitData} = useTransit();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [id, setId] = useState('');
  const [title, setTitle] = useState('');
  const [titleMr, setTitleMr] = useState('');
  const [titleHi, setTitleHi] = useState('');
  const [description, setDescription] = useState('');
  const [descriptionMr, setDescriptionMr] = useState('');
  const [descriptionHi, setDescriptionHi] = useState('');
  const [severity, setSeverity] = useState<AlertSeverity>('minor');
  const [status, setStatus] = useState<AlertStatus>('active');
  const [affectedRouteIds, setAffectedRouteIds] = useState<string[]>([]);
  const [affectedStopIds, setAffectedStopIds] = useState<string[]>([]);
  const [startAt, setStartAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [endAt, setEndAt] = useState(() =>
    new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 16)
  );

  const [pendingConfirm, setPendingConfirm] = useState(false);
  const [resolveTarget, setResolveTarget] = useState<ServiceAlert | null>(null);
  const [feedback, setFeedback] = useState<{type: 'ok' | 'err'; text: string} | null>(null);

  const toggleSelection = (list: string[], value: string, setter: (v: string[]) => void) => {
    if (list.includes(value)) setter(list.filter((item) => item !== value));
    else setter([...list, value]);
  };

  const resetForm = () => {
    setEditingId(null);
    setId('');
    setTitle('');
    setTitleMr('');
    setTitleHi('');
    setDescription('');
    setDescriptionMr('');
    setDescriptionHi('');
    setSeverity('minor');
    setStatus('active');
    setAffectedRouteIds([]);
    setAffectedStopIds([]);
    setStartAt(new Date().toISOString().slice(0, 16));
    setEndAt(new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 16));
  };

  const handleEdit = (alert: ServiceAlert) => {
    setEditingId(alert.id);
    setId(alert.id);
    setTitle(alert.title);
    setTitleMr(alert.titleMr);
    setTitleHi(alert.titleHi);
    setDescription(alert.description);
    setDescriptionMr(alert.descriptionMr);
    setDescriptionHi(alert.descriptionHi);
    setSeverity(alert.severity);
    setStatus(alert.status);
    setAffectedRouteIds(alert.affectedRouteIds);
    setAffectedStopIds(alert.affectedStopIds);
    setStartAt(alert.startAt.slice(0, 16));
    setEndAt(alert.endAt.slice(0, 16));
    setFeedback(null);
  };

  const handleRequestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!title.trim() || !description.trim()) {
      setFeedback({type: 'err', text: 'Title and description are required.'});
      return;
    }
    setPendingConfirm(true);
  };

  const handleConfirmedSave = async () => {
    setPendingConfirm(false);
    const alertId = id.trim() || `ALERT-${Date.now().toString().slice(-6)}`;
    const payload = {
      id: alertId,
      title: title.trim(),
      titleMr: titleMr.trim() || title.trim(),
      titleHi: titleHi.trim() || title.trim(),
      description: description.trim(),
      descriptionMr: descriptionMr.trim() || description.trim(),
      descriptionHi: descriptionHi.trim() || description.trim(),
      severity,
      status,
      affectedRouteIds,
      affectedStopIds,
      startAt: new Date(startAt).toISOString(),
      endAt: new Date(endAt).toISOString(),
    };

    const url = editingId
      ? `/api/admin/alerts/${encodeURIComponent(editingId)}`
      : '/api/admin/alerts';
    const method = editingId ? 'PUT' : 'POST';

    const res = await adminFetch(url, {method, body: JSON.stringify(payload)});
    const data = (await res.json()) as {error?: string};
    if (!res.ok) {
      setFeedback({type: 'err', text: data.error || 'Failed to save service alert.'});
      return;
    }

    await refreshTransitData();
    setFeedback({
      type: 'ok',
      text: editingId ? `Updated alert ${editingId}.` : `Published alert ${alertId}.`,
    });
    resetForm();
  };

  const handleConfirmResolve = async () => {
    if (!resolveTarget) return;
    const payload = {
      id: resolveTarget.id,
      title: resolveTarget.title,
      titleMr: resolveTarget.titleMr,
      titleHi: resolveTarget.titleHi,
      description: resolveTarget.description,
      descriptionMr: resolveTarget.descriptionMr,
      descriptionHi: resolveTarget.descriptionHi,
      severity: resolveTarget.severity,
      affectedRouteIds: resolveTarget.affectedRouteIds,
      affectedStopIds: resolveTarget.affectedStopIds,
      startAt: resolveTarget.startAt,
      endAt: resolveTarget.endAt,
      status: 'resolved' as const,
    };

    const res = await adminFetch(`/api/admin/alerts/${encodeURIComponent(resolveTarget.id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      await refreshTransitData();
      setFeedback({type: 'ok', text: `Marked alert ${resolveTarget.id} as resolved.`});
    }
    setResolveTarget(null);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-[#202124] tracking-tight">Service Alerts &amp; Notices</h2>
        <p className="text-xs text-[#6B7280] mt-0.5">
          Author multilingual passenger advisories with live passenger preview and mandatory confirmation before publication.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <form
          onSubmit={handleRequestSubmit}
          className="xl:col-span-2 rounded-[18px] border border-[#E9E9EC] bg-white p-5 space-y-4 shadow-[0_1px_3px_rgba(32,33,36,0.04)]"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#202124]">
              {editingId ? `Edit Alert (${editingId})` : 'Publish New Service Alert'}
            </h3>
            {editingId && (
              <button type="button" onClick={resetForm} className="text-xs font-semibold text-[#D92332] hover:underline">
                New alert
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="al-id" className="block text-xs font-semibold text-[#202124] mb-1">
                Alert ID
              </label>
              <input
                id="al-id"
                type="text"
                disabled={Boolean(editingId)}
                value={id}
                onChange={(e) => setId(e.target.value)}
                placeholder="DEMO-ALERT-05"
                className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-2 text-xs font-mono-tabular text-[#202124] focus:border-[#D92332] focus:outline-none disabled:bg-[#F3F4F6]"
              />
            </div>

            <div>
              <label htmlFor="al-sev" className="block text-xs font-semibold text-[#202124] mb-1">
                Severity
              </label>
              <select
                id="al-sev"
                value={severity}
                onChange={(e) => setSeverity(e.target.value as AlertSeverity)}
                className="w-full rounded-[12px] border border-[#E9E9EC] bg-white px-3 py-2 text-xs text-[#202124] focus:border-[#D92332] focus:outline-none"
              >
                <option value="information">Information</option>
                <option value="minor">Minor Delay</option>
                <option value="major">Major Disruption</option>
                <option value="critical">Critical Service Notice</option>
              </select>
            </div>

            <div>
              <label htmlFor="al-status" className="block text-xs font-semibold text-[#202124] mb-1">
                Status
              </label>
              <select
                id="al-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as AlertStatus)}
                className="w-full rounded-[12px] border border-[#E9E9EC] bg-white px-3 py-2 text-xs text-[#202124] focus:border-[#D92332] focus:outline-none"
              >
                <option value="active">Active</option>
                <option value="scheduled">Scheduled</option>
                <option value="draft">Draft (Hidden from passengers)</option>
                <option value="resolved">Resolved</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="al-title-en" className="block text-xs font-semibold text-[#202124] mb-1">
                Title (English)
              </label>
              <input
                id="al-title-en"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Diversion near Bindu Chowk"
                className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-2 text-xs text-[#202124] focus:border-[#D92332] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="al-title-mr" className="block text-xs font-semibold text-[#202124] mb-1">
                Title (Marathi)
              </label>
              <input
                id="al-title-mr"
                type="text"
                value={titleMr}
                onChange={(e) => setTitleMr(e.target.value)}
                placeholder="बिंदू चौक येथे मार्ग बदल"
                className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-2 text-xs text-[#202124] focus:border-[#D92332] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="al-title-hi" className="block text-xs font-semibold text-[#202124] mb-1">
                Title (Hindi)
              </label>
              <input
                id="al-title-hi"
                type="text"
                value={titleHi}
                onChange={(e) => setTitleHi(e.target.value)}
                placeholder="बिंदु चौक पर मार्ग परिवर्तन"
                className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-2 text-xs text-[#202124] focus:border-[#D92332] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="al-desc-en" className="block text-xs font-semibold text-[#202124] mb-1">
                Description (English)
              </label>
              <textarea
                id="al-desc-en"
                rows={3}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-2 text-xs text-[#202124] focus:border-[#D92332] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="al-desc-mr" className="block text-xs font-semibold text-[#202124] mb-1">
                Description (Marathi)
              </label>
              <textarea
                id="al-desc-mr"
                rows={3}
                value={descriptionMr}
                onChange={(e) => setDescriptionMr(e.target.value)}
                className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-2 text-xs text-[#202124] focus:border-[#D92332] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="al-desc-hi" className="block text-xs font-semibold text-[#202124] mb-1">
                Description (Hindi)
              </label>
              <textarea
                id="al-desc-hi"
                rows={3}
                value={descriptionHi}
                onChange={(e) => setDescriptionHi(e.target.value)}
                className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-2 text-xs text-[#202124] focus:border-[#D92332] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="al-start" className="block text-xs font-semibold text-[#202124] mb-1">
                Effective Start
              </label>
              <input
                id="al-start"
                type="datetime-local"
                required
                value={startAt}
                onChange={(e) => setStartAt(e.target.value)}
                className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-2 text-xs font-mono-tabular text-[#202124] focus:border-[#D92332] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="al-end" className="block text-xs font-semibold text-[#202124] mb-1">
                Effective Expiry
              </label>
              <input
                id="al-end"
                type="datetime-local"
                required
                value={endAt}
                onChange={(e) => setEndAt(e.target.value)}
                className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-2 text-xs font-mono-tabular text-[#202124] focus:border-[#D92332] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <p className="text-xs font-semibold text-[#202124] mb-1.5">Affected Routes</p>
              <div className="max-h-32 overflow-y-auto rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] p-2.5 space-y-1">
                {routes.map((r) => (
                  <label key={r.id} className="flex items-center gap-2 text-xs text-[#202124]">
                    <input
                      type="checkbox"
                      checked={affectedRouteIds.includes(r.id)}
                      onChange={() => toggleSelection(affectedRouteIds, r.id, setAffectedRouteIds)}
                      className="accent-[#D92332]"
                    />
                    <span className="font-mono-tabular font-medium">{r.routeNumber}</span> {r.name}
                  </label>
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold text-[#202124] mb-1.5">Affected Stops</p>
              <div className="max-h-32 overflow-y-auto rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] p-2.5 space-y-1">
                {stops.map((s) => (
                  <label key={s.id} className="flex items-center gap-2 text-xs text-[#202124]">
                    <input
                      type="checkbox"
                      checked={affectedStopIds.includes(s.id)}
                      onChange={() => toggleSelection(affectedStopIds, s.id, setAffectedStopIds)}
                      className="accent-[#D92332]"
                    />
                    {s.name}
                  </label>
                ))}
              </div>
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
            {editingId ? 'Review & Update Alert' : 'Review & Publish Alert'}
          </button>
        </form>

        {/* Live Passenger Preview */}
        <aside className="rounded-[18px] border border-[#F5C2C7] bg-[#FFF0F1]/60 p-5 space-y-3 h-fit">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#D92332]">
            <Eye className="w-4 h-4" aria-hidden="true" />
            Passenger-Facing Preview
          </div>
          <div className="rounded-[16px] border border-[#E9E9EC] bg-white p-4 space-y-2.5 shadow-[0_1px_3px_rgba(32,33,36,0.04)]">
            <div className="flex items-center justify-between gap-2">
              <AlertSeverityTag severity={severity} />
              <span className="text-[11px] font-mono-tabular text-[#6B7280] uppercase">{status}</span>
            </div>
            <h4 className="text-sm font-bold text-[#202124]">
              {title.trim() || 'Alert headline appears here'}
            </h4>
            <p className="text-xs text-[#6B7280] leading-relaxed">
              {description.trim() || 'Clear, actionable passenger guidance will render here in the selected language.'}
            </p>
            {(affectedRouteIds.length > 0 || affectedStopIds.length > 0) && (
              <div className="pt-2 border-t border-[#E9E9EC] text-[11px] text-[#6B7280] space-y-1">
                {affectedRouteIds.length > 0 && (
                  <p>
                    <span className="font-semibold text-[#202124]">Routes:</span> {affectedRouteIds.join(', ')}
                  </p>
                )}
                {affectedStopIds.length > 0 && (
                  <p>
                    <span className="font-semibold text-[#202124]">Stops:</span> {affectedStopIds.join(', ')}
                  </p>
                )}
              </div>
            )}
          </div>
          <p className="text-[11px] text-[#6B7280] leading-relaxed">
            Alerts with status &ldquo;Draft&rdquo; are hidden from passengers. Active alerts automatically transition to &ldquo;Expired&rdquo; once the expiry timestamp passes.
          </p>
        </aside>
      </div>

      <div className="rounded-[18px] border border-[#E9E9EC] bg-white overflow-x-auto shadow-[0_1px_3px_rgba(32,33,36,0.04)]">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-[#E9E9EC] bg-[#FAFAFA] text-[#6B7280]">
              <th className="py-3 px-4 font-semibold">Alert</th>
              <th className="py-3 px-4 font-semibold">Severity</th>
              <th className="py-3 px-4 font-semibold">Effective Status</th>
              <th className="py-3 px-4 font-semibold">Validity (IST)</th>
              <th className="py-3 px-4 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E9E9EC]">
            {alerts.map((al) => {
              const eff = evaluateAlertEffectiveStatus(al);
              return (
                <tr key={al.id} className="hover:bg-[#FAFAFA]">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-[#202124]">{al.title}</div>
                    <div className="text-[#6B7280] font-mono-tabular">{al.id}</div>
                  </td>
                  <td className="py-3 px-4">
                    <AlertSeverityTag severity={al.severity} />
                  </td>
                  <td className="py-3 px-4 uppercase font-mono-tabular text-[#202124]">{eff}</td>
                  <td className="py-3 px-4 text-[#6B7280] whitespace-nowrap">
                    <div>{formatIstTimestamp(al.startAt)}</div>
                    <div className="text-[#9298A2]">to {formatIstTimestamp(al.endAt)}</div>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleEdit(al)}
                      className="inline-flex items-center gap-1 rounded-[10px] border border-[#E9E9EC] px-2.5 py-1.5 text-xs font-medium text-[#202124] hover:border-[#D92332] hover:text-[#D92332] mr-2 transition-colors"
                    >
                      <Edit2 className="w-3 h-3" aria-hidden="true" />
                      Edit
                    </button>
                    {eff === 'active' && (
                      <button
                        type="button"
                        onClick={() => setResolveTarget(al)}
                        className="inline-flex items-center gap-1 rounded-[10px] border border-[#B7E1CD] px-2.5 py-1.5 text-xs font-medium text-[#218653] hover:bg-[#E9F7EF] transition-colors"
                      >
                        <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                        Resolve
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={pendingConfirm}
        title={editingId ? 'Confirm alert update?' : 'Confirm alert publication?'}
        description={`This ${severity} notice ("${title.trim()}") with status "${status}" will immediately update the passenger alerts feed when saved.`}
        confirmLabel={editingId ? 'Save changes' : 'Publish alert'}
        onConfirm={() => void handleConfirmedSave()}
        onCancel={() => setPendingConfirm(false)}
      />

      <ConfirmDialog
        open={Boolean(resolveTarget)}
        title="Resolve service alert?"
        description={`Mark "${resolveTarget?.title}" as resolved? It will move out of the active passenger alerts list.`}
        confirmLabel="Mark resolved"
        onConfirm={() => void handleConfirmResolve()}
        onCancel={() => setResolveTarget(null)}
      />
    </div>
  );
};
