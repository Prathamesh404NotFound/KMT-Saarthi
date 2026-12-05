import React, {useEffect, useState} from 'react';
import {Save, ShieldAlert} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useTransit} from '../../context/TransitContext';
import type {LanguageCode, VerificationStatus} from '../../models/types';

export const AdminSettingsPage: React.FC = () => {
  const {adminFetch} = useAuth();
  const {settings, refreshTransitData} = useTransit();

  const [demoModeEnabled, setDemoModeEnabled] = useState(settings.demoModeEnabled);
  const [freshSeconds, setFreshSeconds] = useState(String(settings.freshnessThresholds.freshSeconds));
  const [delayedSeconds, setDelayedSeconds] = useState(
    String(settings.freshnessThresholds.delayedSeconds)
  );
  const [mapProvider, setMapProvider] = useState<'openstreetmap' | 'carto-light'>(
    settings.mapProvider
  );
  const [defaultVerificationStatus, setDefaultVerificationStatus] = useState<VerificationStatus>(
    settings.defaultVerificationStatus
  );
  const [defaultLanguage, setDefaultLanguage] = useState<LanguageCode>(settings.defaultLanguage);
  const [transferBufferMinutes, setTransferBufferMinutes] = useState(
    String(settings.transferBufferMinutes)
  );
  const [announcement, setAnnouncement] = useState(settings.announcement);
  const [feedback, setFeedback] = useState<{type: 'ok' | 'err'; text: string} | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDemoModeEnabled(settings.demoModeEnabled);
    setFreshSeconds(String(settings.freshnessThresholds.freshSeconds));
    setDelayedSeconds(String(settings.freshnessThresholds.delayedSeconds));
    setMapProvider(settings.mapProvider);
    setDefaultVerificationStatus(settings.defaultVerificationStatus);
    setDefaultLanguage(settings.defaultLanguage);
    setTransferBufferMinutes(String(settings.transferBufferMinutes));
    setAnnouncement(settings.announcement);
  }, [settings]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);

    const payload = {
      demoModeEnabled,
      freshnessThresholds: {
        freshSeconds: Number(freshSeconds),
        delayedSeconds: Number(delayedSeconds),
      },
      mapProvider,
      defaultVerificationStatus,
      announcement: announcement.trim(),
      defaultLanguage,
      transferBufferMinutes: Number(transferBufferMinutes),
    };

    try {
      const res = await adminFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {error?: string};
      if (!res.ok) {
        setFeedback({type: 'err', text: data.error || 'Failed to save operational settings.'});
        return;
      }
      await refreshTransitData();
      setFeedback({type: 'ok', text: 'Safe operational settings saved and broadcast to clients.'});
    } catch {
      setFeedback({type: 'err', text: 'Unable to reach server while saving settings.'});
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-[#202124] tracking-tight">Safe Operational Settings</h2>
        <p className="text-xs text-[#6B7280] mt-0.5">
          Configure public display behaviour, GPS freshness thresholds, map tiles, and transfer buffer times. Private API keys and server credentials are managed strictly via server environment variables and are never shown or edited here.
        </p>
      </div>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-[18px] border border-[#E9E9EC] bg-white p-6 space-y-5 max-w-3xl shadow-[0_1px_3px_rgba(32,33,36,0.04)]"
      >
        <div className="rounded-[14px] border border-[#F6D79A] bg-[#FEF6E6] p-4 flex items-start gap-3">
          <ShieldAlert className="w-4 h-4 text-[#D99022] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-xs text-[#6B460B] space-y-1">
            <p className="font-semibold">Tracking Mode Transparency</p>
            <p>
              When Demo Mode is enabled, all passenger maps clearly label simulated vehicles as Demo. Disabling Demo Mode switches to the Official KMT Server Proxy — if no authorised GPS server feed is configured, passengers honestly see that live tracking is unavailable.
            </p>
          </div>
        </div>

        <label className="flex items-center gap-3 text-sm font-medium text-[#202124]">
          <input
            type="checkbox"
            checked={demoModeEnabled}
            onChange={(e) => setDemoModeEnabled(e.target.checked)}
            className="w-4 h-4 accent-[#D92332]"
          />
          Enable Demo Tracking Simulator &amp; Sample Data Banner
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="set-fresh" className="block text-xs font-semibold text-[#202124] mb-1">
              Live Signal Threshold (seconds)
            </label>
            <input
              id="set-fresh"
              type="number"
              min={15}
              max={600}
              required
              value={freshSeconds}
              onChange={(e) => setFreshSeconds(e.target.value)}
              className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-2 text-xs font-mono-tabular text-[#202124] focus:border-[#D92332] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="set-delayed" className="block text-xs font-semibold text-[#202124] mb-1">
              Delayed Signal Upper Limit (seconds)
            </label>
            <input
              id="set-delayed"
              type="number"
              min={30}
              max={1800}
              required
              value={delayedSeconds}
              onChange={(e) => setDelayedSeconds(e.target.value)}
              className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-2 text-xs font-mono-tabular text-[#202124] focus:border-[#D92332] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="set-map" className="block text-xs font-semibold text-[#202124] mb-1">
              Map Tile Provider
            </label>
            <select
              id="set-map"
              value={mapProvider}
              onChange={(e) => setMapProvider(e.target.value as 'openstreetmap' | 'carto-light')}
              className="w-full rounded-[12px] border border-[#E9E9EC] bg-white px-3 py-2 text-xs text-[#202124] focus:border-[#D92332] focus:outline-none"
            >
              <option value="openstreetmap">OpenStreetMap Standard</option>
              <option value="carto-light">Carto Positron Light</option>
            </select>
          </div>

          <div>
            <label htmlFor="set-buf" className="block text-xs font-semibold text-[#202124] mb-1">
              Journey Transfer Buffer (minutes)
            </label>
            <input
              id="set-buf"
              type="number"
              min={1}
              max={30}
              required
              value={transferBufferMinutes}
              onChange={(e) => setTransferBufferMinutes(e.target.value)}
              className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-2 text-xs font-mono-tabular text-[#202124] focus:border-[#D92332] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="set-lang" className="block text-xs font-semibold text-[#202124] mb-1">
              Default Passenger Language
            </label>
            <select
              id="set-lang"
              value={defaultLanguage}
              onChange={(e) => setDefaultLanguage(e.target.value as LanguageCode)}
              className="w-full rounded-[12px] border border-[#E9E9EC] bg-white px-3 py-2 text-xs text-[#202124] focus:border-[#D92332] focus:outline-none"
            >
              <option value="en">English</option>
              <option value="mr">Marathi (मराठी)</option>
              <option value="hi">Hindi (हिन्दी)</option>
            </select>
          </div>

          <div>
            <label htmlFor="set-ver" className="block text-xs font-semibold text-[#202124] mb-1">
              Default Verification Tag for New Entries
            </label>
            <select
              id="set-ver"
              value={defaultVerificationStatus}
              onChange={(e) => setDefaultVerificationStatus(e.target.value as VerificationStatus)}
              className="w-full rounded-[12px] border border-[#E9E9EC] bg-white px-3 py-2 text-xs text-[#202124] focus:border-[#D92332] focus:outline-none"
            >
              <option value="demo">Demo</option>
              <option value="unverified">Unverified</option>
              <option value="verified">Verified</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="set-ann" className="block text-xs font-semibold text-[#202124] mb-1">
            Optional Public Banner Announcement (leave blank to hide)
          </label>
          <input
            id="set-ann"
            type="text"
            maxLength={300}
            value={announcement}
            onChange={(e) => setAnnouncement(e.target.value)}
            placeholder="Optional system-wide notice shown on home screen..."
            className="w-full rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] focus:bg-white px-3 py-2 text-xs text-[#202124] focus:border-[#D92332] focus:outline-none"
          />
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
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-[12px] bg-[#D92332] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#B91F2C] disabled:opacity-60 transition-colors min-h-[42px]"
        >
          <Save className="w-3.5 h-3.5" aria-hidden="true" />
          {saving ? 'Saving…' : 'Save Settings'}
        </button>
      </form>
    </div>
  );
};
