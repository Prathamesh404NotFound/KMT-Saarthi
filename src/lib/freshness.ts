import type {BusPosition, FreshnessThresholds, TrackingState} from '../models/types';

export interface FreshnessEvaluation {
  state: TrackingState;
  ageSeconds: number | null;
  isUsable: boolean;
  labelKey: string;
}

/**
 * Evaluates telemetry freshness using configurable thresholds.
 * Offline state or missing timestamps strictly resolve to unavailable/stale — never live.
 */
export function evaluatePositionFreshness(
  position: BusPosition | null | undefined,
  thresholds: FreshnessThresholds,
  nowMs: number = Date.now(),
  isOnline: boolean = true
): FreshnessEvaluation {
  if (!position || !position.timestamp) {
    return {
      state: 'unavailable',
      ageSeconds: null,
      isUsable: false,
      labelKey: 'tracking.status.unavailable',
    };
  }

  const parsedMs = Date.parse(position.timestamp);
  if (!Number.isFinite(parsedMs)) {
    return {
      state: 'unavailable',
      ageSeconds: null,
      isUsable: false,
      labelKey: 'tracking.status.unavailable',
    };
  }

  const ageSeconds = Math.max(0, Math.floor((nowMs - parsedMs) / 1000));

  if (!isOnline) {
    return {
      state: 'stale',
      ageSeconds,
      isUsable: false,
      labelKey: 'tracking.status.offlineUnavailable',
    };
  }

  if (position.source === 'demo-simulator') {
    if (ageSeconds > thresholds.delayedSeconds) {
      return {
        state: 'stale',
        ageSeconds,
        isUsable: false,
        labelKey: 'tracking.status.stale',
      };
    }
    return {
      state: 'demo',
      ageSeconds,
      isUsable: true,
      labelKey: 'tracking.status.demo',
    };
  }

  if (ageSeconds <= thresholds.freshSeconds) {
    return {
      state: 'live',
      ageSeconds,
      isUsable: true,
      labelKey: 'tracking.status.live',
    };
  }

  if (ageSeconds <= thresholds.delayedSeconds) {
    return {
      state: 'delayed',
      ageSeconds,
      isUsable: true,
      labelKey: 'tracking.status.delayed',
    };
  }

  return {
    state: 'stale',
    ageSeconds,
    isUsable: false,
    labelKey: 'tracking.status.stale',
  };
}

export function formatRelativeAge(ageSeconds: number | null): string {
  if (ageSeconds === null || !Number.isFinite(ageSeconds)) {
    return 'Unavailable';
  }
  if (ageSeconds < 5) {
    return 'just now';
  }
  if (ageSeconds < 60) {
    return `${ageSeconds}s ago`;
  }
  const minutes = Math.floor(ageSeconds / 60);
  if (minutes < 60) {
    return `${minutes} min ago`;
  }
  const hours = Math.floor(minutes / 60);
  return `${hours}h ago`;
}
