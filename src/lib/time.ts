import type {ServiceAlert, ServiceDayType} from '../models/types';

/**
 * Strict local-time (IST, Asia/Kolkata) HH:mm parsing and formatting.
 * Timetables are represented as local wall-clock strings ("07:30", "18:45")
 * and NEVER converted through UTC Date parsing to avoid timezone drift.
 */

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidLocalTime(timeStr: string): boolean {
  return TIME_PATTERN.test(timeStr.trim());
}

export function parseLocalTimeToMinutes(timeStr: string): number | null {
  const match = TIME_PATTERN.exec(timeStr.trim());
  if (!match) {
    return null;
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours * 60 + minutes;
}

export function formatMinutesToLocalTime(totalMinutes: number): string {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatLocalTimeDisplay(timeStr: string): string {
  const mins = parseLocalTimeToMinutes(timeStr);
  if (mins === null) {
    return '—';
  }
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

/**
 * Returns current local time in Kolhapur (Asia/Kolkata, UTC+05:30) as minutes since midnight.
 */
export function getCurrentKolhapurMinutes(now: Date = new Date()): number {
  const utcMinutes = now.getUTCHours() * 60 + now.getUTCMinutes();
  return (utcMinutes + 330) % 1440;
}

export function getCurrentKolhapurDayType(now: Date = new Date()): 'weekday' | 'weekend' {
  // Shift UTC ms by +5:30 to evaluate day of week in IST
  const istDate = new Date(now.getTime() + 330 * 60 * 1000);
  const day = istDate.getUTCDay();
  return day === 0 || day === 6 ? 'weekend' : 'weekday';
}

export function matchesServiceDayType(
  entryDayType: ServiceDayType,
  requestedDayType: ServiceDayType
): boolean {
  if (entryDayType === 'daily' || requestedDayType === 'daily') {
    return true;
  }
  return entryDayType === requestedDayType;
}

export function formatDurationMinutes(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes < 0) {
    return '—';
  }
  if (minutes < 60) {
    return `${Math.round(minutes)} min`;
  }
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`;
}

export function formatIstTimestamp(isoString: string | null | undefined): string {
  if (!isoString) {
    return 'Not verified';
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return 'Invalid date';
  }
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

/**
 * Determines whether an alert is currently active at `nowMs`.
 * Expired notices are never classified as active.
 */
export function evaluateAlertEffectiveStatus(
  alert: ServiceAlert,
  nowMs: number = Date.now()
): ServiceAlert['status'] {
  if (alert.status === 'resolved' || alert.status === 'draft') {
    return alert.status;
  }
  const startMs = Date.parse(alert.startAt);
  const endMs = Date.parse(alert.endAt);
  if (Number.isFinite(endMs) && nowMs > endMs) {
    return 'expired';
  }
  if (Number.isFinite(startMs) && nowMs < startMs) {
    return 'scheduled';
  }
  return 'active';
}

export function isAlertCurrentlyActive(
  alert: ServiceAlert,
  nowMs: number = Date.now()
): boolean {
  return evaluateAlertEffectiveStatus(alert, nowMs) === 'active';
}
