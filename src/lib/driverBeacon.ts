import type {BusPosition} from '../models/types';
import {calculateBearingDegrees, haversineDistanceKm} from './geo';

export const DRIVER_GPS_TTL_MS = 120_000; // 120 seconds data-expiry policy (no raw GPS history retained)
export const DRIVER_UPLOAD_INTERVAL_MS = 4_000; // 4 seconds capture & upload cadence

export interface DriverGpsPayload {
  busId: string;
  routeId?: string;
  nextStopId?: string;
  latitude: number;
  longitude: number;
  speedKmh?: number;
  bearing?: number;
  accuracyMeters?: number;
  timestamp?: string;
}

export interface StoredDriverBeacon {
  position: BusPosition;
  expiresAt: number;
  driverEmail: string;
}

export interface ValidationResult {
  ok: boolean;
  error?: string;
  sanitized?: {
    busId: string;
    routeId?: string;
    nextStopId?: string;
    latitude: number;
    longitude: number;
    speedKmh?: number;
    bearing?: number;
    accuracyMeters?: number;
    timestamp: string;
  };
}

/**
 * Validates incoming smartphone GPS coordinates before writing to the real-time store.
 * Enforces coordinate bounds, reasonable transit speed limits, and timestamp sanity.
 */
export function validateDriverGpsPayload(
  raw: unknown,
  nowMs: number = Date.now()
): ValidationResult {
  if (!raw || typeof raw !== 'object') {
    return {ok: false, error: 'Invalid GPS payload object.'};
  }

  const candidate = raw as Record<string, unknown>;
  const busId = typeof candidate.busId === 'string' ? candidate.busId.trim() : '';
  if (!busId || busId.length > 64) {
    return {ok: false, error: 'A valid busId is required.'};
  }

  const latitude = Number(candidate.latitude);
  const longitude = Number(candidate.longitude);
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    return {ok: false, error: 'Latitude must be a valid number between -90 and 90.'};
  }
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    return {ok: false, error: 'Longitude must be a valid number between -180 and 180.'};
  }

  let speedKmh: number | undefined;
  if (candidate.speedKmh !== undefined && candidate.speedKmh !== null) {
    const parsedSpeed = Number(candidate.speedKmh);
    if (!Number.isFinite(parsedSpeed) || parsedSpeed < 0 || parsedSpeed > 140) {
      return {ok: false, error: 'Speed must be between 0 and 140 km/h.'};
    }
    speedKmh = Math.round(parsedSpeed * 10) / 10;
  }

  let bearing: number | undefined;
  if (candidate.bearing !== undefined && candidate.bearing !== null) {
    const parsedBearing = Number(candidate.bearing);
    if (!Number.isFinite(parsedBearing) || parsedBearing < 0 || parsedBearing > 360) {
      return {ok: false, error: 'Bearing must be between 0 and 360 degrees.'};
    }
    bearing = Math.round(parsedBearing) % 360;
  }

  let accuracyMeters: number | undefined;
  if (candidate.accuracyMeters !== undefined && candidate.accuracyMeters !== null) {
    const parsedAcc = Number(candidate.accuracyMeters);
    if (!Number.isFinite(parsedAcc) || parsedAcc < 0 || parsedAcc > 1000) {
      return {ok: false, error: 'GPS accuracy must be between 0 and 1000 meters.'};
    }
    accuracyMeters = Math.round(parsedAcc);
  }

  let timestampIso = new Date(nowMs).toISOString();
  if (typeof candidate.timestamp === 'string' && candidate.timestamp.trim()) {
    const parsedTs = Date.parse(candidate.timestamp);
    if (Number.isNaN(parsedTs)) {
      return {ok: false, error: 'Invalid ISO timestamp.'};
    }
    // Reject coordinates more than 30s in the future or older than TTL
    if (parsedTs > nowMs + 30_000) {
      return {ok: false, error: 'GPS timestamp cannot be in the future.'};
    }
    if (nowMs - parsedTs > DRIVER_GPS_TTL_MS) {
      return {ok: false, error: 'GPS coordinate has already exceeded the data-expiry window.'};
    }
    timestampIso = new Date(parsedTs).toISOString();
  }

  const routeId =
    typeof candidate.routeId === 'string' && candidate.routeId.trim()
      ? candidate.routeId.trim()
      : undefined;
  const nextStopId =
    typeof candidate.nextStopId === 'string' && candidate.nextStopId.trim()
      ? candidate.nextStopId.trim()
      : undefined;

  return {
    ok: true,
    sanitized: {
      busId,
      routeId,
      nextStopId,
      latitude: Number(latitude.toFixed(6)),
      longitude: Number(longitude.toFixed(6)),
      speedKmh,
      bearing,
      accuracyMeters,
      timestamp: timestampIso,
    },
  };
}

/**
 * Ephemeral Real-Time Database (RTDB) state manager for live driver smartphone GPS beacons.
 * Only keeps the single latest coordinate per busId and automatically purges records older than ttlMs.
 */
export class DriverRtdbStore {
  private readonly store = new Map<string, StoredDriverBeacon>();
  private readonly ttlMs: number;

  constructor(ttlMs: number = DRIVER_GPS_TTL_MS) {
    this.ttlMs = ttlMs;
  }

  public upsertPosition(
    payload: DriverGpsPayload,
    driverEmail: string = 'driver@kmt-saarthi.local',
    nowMs: number = Date.now()
  ): {ok: boolean; error?: string; position?: BusPosition; expiresAt?: number} {
    const validation = validateDriverGpsPayload(payload, nowMs);
    if (!validation.ok || !validation.sanitized) {
      return {ok: false, error: validation.error};
    }

    const s = validation.sanitized;
    const prev = this.store.get(s.busId)?.position;

    // Derive bearing or speed from previous coordinate if smartphone sensor omitted them
    let bearing = s.bearing;
    let speedKmh = s.speedKmh;
    if (prev && (prev.latitude !== s.latitude || prev.longitude !== s.longitude)) {
      if (bearing === undefined) {
        bearing = Math.round(
          calculateBearingDegrees(prev.latitude, prev.longitude, s.latitude, s.longitude)
        );
      }
      if (speedKmh === undefined) {
        const distKm = haversineDistanceKm(prev.latitude, prev.longitude, s.latitude, s.longitude);
        const dtHours = Math.max(1, (nowMs - Date.parse(prev.receivedAt)) / 1000) / 3600;
        speedKmh = Math.min(90, Math.round(distKm / dtHours));
      }
    }

    const position: BusPosition = {
      busId: s.busId,
      latitude: s.latitude,
      longitude: s.longitude,
      bearing: bearing ?? prev?.bearing ?? 0,
      speedKmh: speedKmh ?? prev?.speedKmh ?? 25,
      timestamp: s.timestamp,
      receivedAt: new Date(nowMs).toISOString(),
      source: 'authorised-driver-device',
      trackingMode: 'live',
      accuracyMeters: s.accuracyMeters ?? 8,
      routeId: s.routeId,
      nextStopId: s.nextStopId,
    };

    const expiresAt = nowMs + this.ttlMs;
    // Overwrite in-place so raw historical GPS trails are never persisted
    this.store.set(s.busId, {
      position,
      expiresAt,
      driverEmail,
    });

    return {ok: true, position, expiresAt};
  }

  public removePosition(busId: string): boolean {
    return this.store.delete(busId);
  }

  public purgeExpired(nowMs: number = Date.now()): number {
    let purgedCount = 0;
    for (const [busId, entry] of this.store.entries()) {
      if (entry.expiresAt <= nowMs) {
        this.store.delete(busId);
        purgedCount += 1;
      }
    }
    return purgedCount;
  }

  public getActivePositions(nowMs: number = Date.now()): BusPosition[] {
    this.purgeExpired(nowMs);
    return Array.from(this.store.values()).map((entry) => entry.position);
  }
}
