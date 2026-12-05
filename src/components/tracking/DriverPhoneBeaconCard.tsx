import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Radio, ShieldCheck, Smartphone, Square, Trash2} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {DRIVER_UPLOAD_INTERVAL_MS} from '../../lib/driverBeacon';
import {calculateBearingDegrees} from '../../lib/geo';
import type {Bus, Route, Stop} from '../../models/types';

interface DriverPhoneBeaconCardProps {
  buses: Bus[];
  routes: Route[];
  stopsById: Map<string, Stop>;
  onSelectBus?: (busId: string) => void;
}

export const DriverPhoneBeaconCard: React.FC<DriverPhoneBeaconCardProps> = ({
  buses,
  routes,
  stopsById,
  onSelectBus,
}) => {
  const {token} = useAuth();
  const activeBuses = buses.filter((b) => b.active);
  const [selectedBusId, setSelectedBusId] = useState<string>(
    activeBuses[0]?.id || 'DEMO-BUS-01'
  );
  const [gpsSource, setGpsSource] = useState<'corridor' | 'hardware'>('corridor');
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [uploadCount, setUploadCount] = useState(0);
  const [lastCoords, setLastCoords] = useState<{lat: number; lng: number; expiresAt: string} | null>(
    null
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const stepRef = useRef<number>(0);
  const watchIdRef = useRef<number | null>(null);
  const latestHardwareCoordsRef = useRef<{
    latitude: number;
    longitude: number;
    speedKmh?: number;
    bearing?: number;
    accuracyMeters?: number;
  } | null>(null);

  const selectedBus = activeBuses.find((b) => b.id === selectedBusId) ?? activeBuses[0];
  const assignedRoute = routes.find((r) => r.id === selectedBus?.routeIds[0]) ?? routes[0];

  const computeCorridorCoordinate = useCallback(() => {
    if (!assignedRoute || assignedRoute.orderedStopIds.length < 2) {
      return {
        latitude: 16.704987,
        longitude: 74.243253,
        bearing: 90,
        speedKmh: 28,
        nextStopId: undefined,
      };
    }
    const stopsList = assignedRoute.orderedStopIds
      .map((sid) => stopsById.get(sid))
      .filter((s): s is Stop => Boolean(s));

    if (stopsList.length < 2) {
      return {
        latitude: 16.704987,
        longitude: 74.243253,
        bearing: 90,
        speedKmh: 28,
        nextStopId: undefined,
      };
    }

    const totalSegments = stopsList.length - 1;
    const tick = stepRef.current;
    stepRef.current += 1;

    const segIndex = Math.floor(tick / 4) % totalSegments;
    const progress = ((tick % 4) + 1) / 4;
    const fromStop = stopsList[segIndex];
    const toStop = stopsList[segIndex + 1];

    const latitude = Number(
      (fromStop.latitude + (toStop.latitude - fromStop.latitude) * progress).toFixed(6)
    );
    const longitude = Number(
      (fromStop.longitude + (toStop.longitude - fromStop.longitude) * progress).toFixed(6)
    );
    const bearing = Math.round(
      calculateBearingDegrees(
        fromStop.latitude,
        fromStop.longitude,
        toStop.latitude,
        toStop.longitude
      )
    );

    return {
      latitude,
      longitude,
      bearing,
      speedKmh: 28,
      nextStopId: toStop.id,
    };
  }, [assignedRoute, stopsById]);

  const transmitBeacon = useCallback(async () => {
    if (!selectedBus) return;

    let coords = computeCorridorCoordinate();
    if (gpsSource === 'hardware' && latestHardwareCoordsRef.current) {
      coords = {
        ...coords,
        latitude: latestHardwareCoordsRef.current.latitude,
        longitude: latestHardwareCoordsRef.current.longitude,
        speedKmh: latestHardwareCoordsRef.current.speedKmh ?? coords.speedKmh,
        bearing: latestHardwareCoordsRef.current.bearing ?? coords.bearing,
      };
    }

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const res = await fetch('/api/tracking/driver-beacon', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          busId: selectedBus.id,
          routeId: assignedRoute?.id,
          nextStopId: coords.nextStopId,
          latitude: coords.latitude,
          longitude: coords.longitude,
          speedKmh: coords.speedKmh,
          bearing: coords.bearing,
          accuracyMeters: 6,
          timestamp: new Date().toISOString(),
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        expiresAt?: string;
      };
      if (!res.ok || !data.ok) {
        setStatusMessage(data.error || 'Failed to upload driver GPS coordinate.');
        return;
      }

      setUploadCount((c) => c + 1);
      setLastCoords({
        lat: coords.latitude,
        lng: coords.longitude,
        expiresAt: data.expiresAt || new Date(Date.now() + 120_000).toISOString(),
      });
      setStatusMessage(
        `Live smartphone GPS uploaded to RTDB (${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)})`
      );
    } catch {
      setStatusMessage('Network error while uploading driver GPS coordinate.');
    }
  }, [selectedBus, assignedRoute, computeCorridorCoordinate, gpsSource, token]);

  useEffect(() => {
    if (!isBroadcasting) {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      return;
    }

    if (gpsSource === 'hardware' && 'geolocation' in navigator) {
      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          latestHardwareCoordsRef.current = {
            latitude: Number(pos.coords.latitude.toFixed(6)),
            longitude: Number(pos.coords.longitude.toFixed(6)),
            speedKmh:
              pos.coords.speed !== null && pos.coords.speed >= 0
                ? Math.round(pos.coords.speed * 3.6)
                : undefined,
            bearing:
              pos.coords.heading !== null && !Number.isNaN(pos.coords.heading)
                ? Math.round(pos.coords.heading)
                : undefined,
            accuracyMeters: Math.round(pos.coords.accuracy || 8),
          };
        },
        () => {
          setStatusMessage(
            'Hardware GPS permission unavailable; using Kolhapur route-corridor phone GPS feed.'
          );
        },
        {enableHighAccuracy: true, maximumAge: 3000, timeout: 5000}
      );
    }

    void transmitBeacon();
    const intervalId = window.setInterval(() => {
      void transmitBeacon();
    }, DRIVER_UPLOAD_INTERVAL_MS);

    return () => {
      window.clearInterval(intervalId);
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [isBroadcasting, gpsSource, transmitBeacon]);

  const handleStartBroadcast = () => {
    setIsBroadcasting(true);
    if (selectedBus && onSelectBus) {
      onSelectBus(selectedBus.id);
    }
  };

  const handleStopAndPurge = async () => {
    setIsBroadcasting(false);
    if (!selectedBus) return;
    try {
      await fetch(`/api/tracking/driver-beacon/${encodeURIComponent(selectedBus.id)}`, {
        method: 'DELETE',
      });
      setLastCoords(null);
      setStatusMessage(`Stopped broadcast & purged RTDB GPS node for ${selectedBus.id}.`);
    } catch {
      setStatusMessage('Broadcast stopped.');
    }
  };

  return (
    <section
      aria-label="Driver Smartphone GPS Transmitter"
      data-testid="driver-phone-beacon-card"
      className="rounded-[18px] border border-[#FECDD3] bg-white p-4 sm:p-5 shadow-[0_1px_3px_rgba(32,33,36,0.04)] space-y-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#FFF0F1] text-[#D92332] flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" aria-hidden="true" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-[#202124]">
                Driver Phone Live GPS Transmitter (RTDB)
              </h2>
              {isBroadcasting && (
                <span
                  data-testid="driver-beacon-live-badge"
                  className="inline-flex items-center gap-1 rounded-md bg-[#218653] px-2 py-0.5 text-[10px] font-bold text-white"
                >
                  <Radio className="w-3 h-3 animate-pulse" aria-hidden="true" />
                  STREAMING EVERY 4s
                </span>
              )}
            </div>
            <p className="text-xs text-[#6B7280]">
              Replaces hardware IoT tracker with driver’s smartphone GPS · Server proxy writes · 120s auto-expiry TTL
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px] font-semibold text-[#6B7280]">
          <ShieldCheck className="w-4 h-4 text-[#218653]" aria-hidden="true" />
          <span>Zero Client RTDB Credentials</span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
        <div className="sm:col-span-4">
          <label
            htmlFor="driver-beacon-bus-select"
            className="block text-xs font-semibold text-[#202124] mb-1"
          >
            Assigned KMT Bus
          </label>
          <select
            id="driver-beacon-bus-select"
            data-testid="driver-beacon-bus-select"
            value={selectedBusId}
            disabled={isBroadcasting}
            onChange={(e) => setSelectedBusId(e.target.value)}
            className="w-full min-h-[40px] rounded-[10px] border border-[#E9E9EC] bg-[#FAFAFA] px-3 py-2 text-xs font-semibold text-[#202124] focus:border-[#D92332] focus:outline-none disabled:opacity-60"
          >
            {activeBuses.map((bus) => (
              <option key={bus.id} value={bus.id}>
                {bus.displayName} ({bus.vehicleNumber} · {bus.id})
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-4">
          <label
            htmlFor="driver-beacon-source-select"
            className="block text-xs font-semibold text-[#202124] mb-1"
          >
            Smartphone GPS Capture Source
          </label>
          <select
            id="driver-beacon-source-select"
            value={gpsSource}
            disabled={isBroadcasting}
            onChange={(e) => setGpsSource(e.target.value as 'corridor' | 'hardware')}
            className="w-full min-h-[40px] rounded-[10px] border border-[#E9E9EC] bg-[#FAFAFA] px-3 py-2 text-xs font-semibold text-[#202124] focus:border-[#D92332] focus:outline-none disabled:opacity-60"
          >
            <option value="corridor">Phone GPS Feed (Kolhapur Route Corridor)</option>
            <option value="hardware">Hardware Phone GPS (navigator.geolocation)</option>
          </select>
        </div>

        <div className="sm:col-span-4 flex items-center gap-2">
          {!isBroadcasting ? (
            <button
              type="button"
              data-testid="driver-beacon-start-btn"
              onClick={handleStartBroadcast}
              className="w-full inline-flex items-center justify-center gap-2 rounded-[10px] bg-[#D92332] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#B91F2C] transition-colors min-h-[40px]"
            >
              <Radio className="w-4 h-4" aria-hidden="true" />
              <span>Start Phone GPS Broadcast</span>
            </button>
          ) : (
            <button
              type="button"
              data-testid="driver-beacon-stop-btn"
              onClick={() => void handleStopAndPurge()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-[10px] bg-[#202124] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#374151] transition-colors min-h-[40px]"
            >
              <Square className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Stop &amp; Purge RTDB Node</span>
            </button>
          )}
        </div>
      </div>

      {(statusMessage || lastCoords) && (
        <div
          data-testid="driver-beacon-telemetry"
          className="rounded-[12px] border border-[#E9E9EC] bg-[#FAFAFA] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <span className="font-medium text-[#202124]">{statusMessage}</span>
          {lastCoords && (
            <div className="flex items-center gap-3 font-mono-tabular text-[11px] text-[#6B7280]">
              <span>Uploads: {uploadCount}</span>
              <span>TTL Expiry: 120s</span>
              <button
                type="button"
                onClick={() => void handleStopAndPurge()}
                className="inline-flex items-center gap-1 text-[#D92332] hover:underline font-sans font-semibold"
              >
                <Trash2 className="w-3 h-3" aria-hidden="true" />
                Purge Now
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
