import React, {useMemo, useState} from 'react';
import {Archive, Edit2, Plus} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useTransit} from '../../context/TransitContext';
import {ConfirmDialog, DataSourceTag} from '../../components/common/CommonComponents';
import {MapView} from '../../components/map/MapView';
import {haversineDistanceKm, isValidCoordinate} from '../../lib/geo';
import type {Stop, VerificationStatus} from '../../models/types';

export const AdminStopsPage: React.FC = () => {
  const {adminFetch} = useAuth();
  const {stops, settings, isOnline, refreshTransitData} = useTransit();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [id, setId] = useState('');
  const [name, setName] = useState('');
  const [nameMr, setNameMr] = useState('');
  const [nameHi, setNameHi] = useState('');
  const [latitude, setLatitude] = useState('16.7050');
  const [longitude, setLongitude] = useState('74.2433');
  const [address, setAddress] = useState('');
  const [verificationStatus, setVerificationStatus] = useState<VerificationStatus>('demo');
  const [active, setActive] = useState(true);
  const [feedback, setFeedback] = useState<{type: 'ok' | 'err'; text: string} | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Stop | null>(null);

  const nearbyDuplicateWarning = useMemo(() => {
    const lat = Number(latitude);
    const lng = Number(longitude);
    if (!isValidCoordinate(lat, lng)) return null;
    const match = stops.find(
      (s) =>
        s.id !== editingId &&
        haversineDistanceKm(lat, lng, s.latitude, s.longitude) < 0.08 // within 80m
    );
    return match ? `Potential duplicate: "${match.name}" (${match.id}) is within 80 m.` : null;
  }, [latitude, longitude, stops, editingId]);

  const resetForm = () => {
    setEditingId(null);
    setId('');
    setName('');
    setNameMr('');
    setNameHi('');
    setLatitude('16.7050');
    setLongitude('74.2433');
    setAddress('');
    setVerificationStatus('demo');
    setActive(true);
  };

  const handleEdit = (stop: Stop) => {
    setEditingId(stop.id);
    setId(stop.id);
    setName(stop.name);
    setNameMr(stop.nameMr);
    setNameHi(stop.nameHi);
    setLatitude(String(stop.latitude));
    setLongitude(String(stop.longitude));
    setAddress(stop.address ?? '');
    setVerificationStatus(stop.verificationStatus);
    setActive(stop.active);
    setFeedback(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const payload = {
      id: id.trim(),
      name: name.trim(),
      nameMr: nameMr.trim(),
      nameHi: nameHi.trim(),
      latitude: Number(latitude),
      longitude: Number(longitude),
      address: address.trim() || undefined,
      active,
      verificationStatus,
    };

    const url = editingId
      ? `/api/admin/stops/${encodeURIComponent(editingId)}`
      : '/api/admin/stops';
    const method = editingId ? 'PUT' : 'POST';

    const res = await adminFetch(url, {method, body: JSON.stringify(payload)});
    const data = (await res.json()) as {error?: string};
    if (!res.ok) {
      setFeedback({type: 'err', text: data.error || 'Failed to save stop.'});
      return;
    }

    await refreshTransitData();
    setFeedback({type: 'ok', text: editingId ? `Updated stop ${editingId}.` : `Created stop ${payload.id}.`});
    resetForm();
  };

  const handleConfirmArchive = async () => {
    if (!archiveTarget) return;
    const res = await adminFetch(`/api/admin/stops/${encodeURIComponent(archiveTarget.id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      await refreshTransitData();
      setFeedback({type: 'ok', text: `Archived stop ${archiveTarget.id}.`});
    }
    setArchiveTarget(null);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-[#202124] tracking-tight">Stops Management</h2>
        <p className="text-xs text-[#6B7280] mt-0.5">
          Add or edit multilingual stops, pick coordinates directly on the map, and archive retired stops safely.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="lg:col-span-6 rounded-[18px] border border-[#E9E9EC] bg-white p-5 space-y-4 shadow-[0_1px_3px_rgba(32,33,36,0.04)]"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#202124]">
              {editingId ? `Edit Stop (${editingId})` : 'Create Stop'}
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-semibold text-[#D92332] hover:underline"
              >
                New stop
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="stop-id" className="block text-xs font-semibold text-[#202124] mb-1">
                Stop ID
              </label>
              <input
                id="stop-id"
                type="text"
                required
                disabled={Boolean(editingId)}
                value={id}
                onChange={(e) => setId(e.target.value)}
                placeholder="DEMO-STOP-13"
                className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-2 text-xs font-mono-tabular text-[#202124] focus:border-[#D92332] focus:outline-none disabled:bg-[#F3F4F6]"
              />
            </div>

            <div>
              <label htmlFor="stop-verif" className="block text-xs font-semibold text-[#202124] mb-1">
                Verification status
              </label>
              <select
                id="stop-verif"
                value={verificationStatus}
                onChange={(e) => setVerificationStatus(e.target.value as VerificationStatus)}
                className="w-full rounded-[12px] border border-[#E9E9EC] px-3 py-2 text-xs bg-white text-[#202124] focus:border-[#D92332] focus:outline-none"
              >
                <option value="demo">Demo</option>
                <option value="unverified">Unverified</option>
                <option value="verified">Verified</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="stop-name-en" className="block text-xs font-semibold text-[#202124] mb-1">
                English Name
              </label>
              <input
                id="stop-name-en"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Ruikar Colony Corner (Demo)"
                className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-2 text-xs text-[#202124] focus:border-[#D92332] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="stop-name-mr" className="block text-xs font-semibold text-[#202124] mb-1">
                Marathi Name (मराठी)
              </label>
              <input
                id="stop-name-mr"
                type="text"
                required
                value={nameMr}
                onChange={(e) => setNameMr(e.target.value)}
                placeholder="रुईकर कॉलनी (डेमो)"
                className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-2 text-xs text-[#202124] focus:border-[#D92332] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="stop-name-hi" className="block text-xs font-semibold text-[#202124] mb-1">
                Hindi Name (हिन्दी)
              </label>
              <input
                id="stop-name-hi"
                type="text"
                required
                value={nameHi}
                onChange={(e) => setNameHi(e.target.value)}
                placeholder="रुईकर कॉलोनी (डेमो)"
                className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-2 text-xs text-[#202124] focus:border-[#D92332] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="stop-lat" className="block text-xs font-semibold text-[#202124] mb-1">
                Latitude
              </label>
              <input
                id="stop-lat"
                type="number"
                step="0.000001"
                required
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-2 text-xs font-mono-tabular text-[#202124] focus:border-[#D92332] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="stop-lng" className="block text-xs font-semibold text-[#202124] mb-1">
                Longitude
              </label>
              <input
                id="stop-lng"
                type="number"
                step="0.000001"
                required
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-2 text-xs font-mono-tabular text-[#202124] focus:border-[#D92332] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="stop-addr" className="block text-xs font-semibold text-[#202124] mb-1">
                Address / Landmark (optional)
              </label>
              <input
                id="stop-addr"
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-2 text-xs text-[#202124] focus:border-[#D92332] focus:outline-none"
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
            Active stop (visible to passengers)
          </label>

          {nearbyDuplicateWarning && (
            <p className="rounded-[12px] bg-[#FEF6E6] border border-[#F6D79A] px-3 py-2 text-xs text-[#9C650C]">
              {nearbyDuplicateWarning}
            </p>
          )}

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
            {editingId ? 'Save Changes' : 'Create Stop'}
          </button>
        </form>

        {/* Map coordinate picker */}
        <div className="lg:col-span-6 space-y-2 rounded-[18px] border border-[#E9E9EC] bg-white p-4 shadow-[0_1px_3px_rgba(32,33,36,0.04)]">
          <p className="text-xs font-semibold text-[#202124]">
            Click anywhere on the map to populate Latitude &amp; Longitude:
          </p>
          <MapView
            stops={stops}
            selectedStopId={editingId}
            onSelectStop={(sid) => {
              const found = stops.find((s) => s.id === sid);
              if (found) handleEdit(found);
            }}
            onMapClick={(lat, lng) => {
              setLatitude(String(lat));
              setLongitude(String(lng));
            }}
            providerId={settings.mapProvider}
            isOnline={isOnline}
            heightClass="h-[360px]"
            ariaLabel="Admin stop location picker map"
          />
        </div>
      </div>

      {/* Stops Table */}
      <div className="rounded-[18px] border border-[#E9E9EC] bg-white overflow-x-auto shadow-[0_1px_3px_rgba(32,33,36,0.04)]">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-[#E9E9EC] bg-[#FAFAFA] text-[#6B7280]">
              <th className="py-3 px-4 font-semibold">ID</th>
              <th className="py-3 px-4 font-semibold">Name (EN / MR)</th>
              <th className="py-3 px-4 font-semibold">Coordinates</th>
              <th className="py-3 px-4 font-semibold">Status</th>
              <th className="py-3 px-4 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E9E9EC]">
            {stops.map((stop) => (
              <tr key={stop.id} className="hover:bg-[#FAFAFA]">
                <td className="py-3 px-4 font-mono-tabular font-medium text-[#202124]">{stop.id}</td>
                <td className="py-3 px-4">
                  <div className="font-medium text-[#202124]">{stop.name}</div>
                  <div className="text-[#6B7280]">{stop.nameMr}</div>
                </td>
                <td className="py-3 px-4 font-mono-tabular text-[#6B7280]">
                  {stop.latitude.toFixed(4)}, {stop.longitude.toFixed(4)}
                </td>
                <td className="py-3 px-4">
                  <div className="flex items-center gap-2">
                    <DataSourceTag status={stop.verificationStatus} />
                    <span className="text-[#6B7280]">{stop.active ? 'Active' : 'Archived'}</span>
                  </div>
                </td>
                <td className="py-3 px-4 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleEdit(stop)}
                    className="inline-flex items-center gap-1 rounded-[10px] border border-[#E9E9EC] px-2.5 py-1.5 text-xs font-medium text-[#202124] hover:border-[#D92332] hover:text-[#D92332] mr-2 transition-colors"
                  >
                    <Edit2 className="w-3 h-3" aria-hidden="true" />
                    Edit
                  </button>
                  {stop.active && (
                    <button
                      type="button"
                      onClick={() => setArchiveTarget(stop)}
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
        title="Archive stop?"
        description={`Archiving "${archiveTarget?.name}" hides it from passenger searches while preserving historical route references.`}
        confirmLabel="Archive Stop"
        destructive
        onConfirm={() => void handleConfirmArchive()}
        onCancel={() => setArchiveTarget(null)}
      />
    </div>
  );
};
