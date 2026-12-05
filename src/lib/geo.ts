/**
 * Pure geographic calculation and coordinate validation helpers.
 */

export const KOLHAPUR_BOUNDS = {
  minLat: 16.45,
  maxLat: 16.95,
  minLng: 73.95,
  maxLng: 74.55,
};

export function isValidCoordinate(latitude: number, longitude: number): boolean {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return false;
  }
  return latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180;
}

export function isWithinKolhapurRegion(latitude: number, longitude: number): boolean {
  if (!isValidCoordinate(latitude, longitude)) {
    return false;
  }
  return (
    latitude >= KOLHAPUR_BOUNDS.minLat &&
    latitude <= KOLHAPUR_BOUNDS.maxLat &&
    longitude >= KOLHAPUR_BOUNDS.minLng &&
    longitude <= KOLHAPUR_BOUNDS.maxLng
  );
}

/**
 * Computes straight-line distance in kilometers using the Haversine formula.
 */
export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  if (!isValidCoordinate(lat1, lon1) || !isValidCoordinate(lat2, lon2)) {
    return Number.NaN;
  }
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Computes forward azimuth bearing in degrees (0-360) from point A to point B.
 */
export function calculateBearingDegrees(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dLambda = toRad(lon2 - lon1);

  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  const theta = Math.atan2(y, x);
  return (toDeg(theta) + 360) % 360;
}

export function formatDistance(km: number): string {
  if (!Number.isFinite(km) || km < 0) {
    return '—';
  }
  if (km < 1) {
    return `${Math.round(km * 1000)} m`;
  }
  return `${km.toFixed(1)} km`;
}

export function formatCompassDirection(bearing?: number): string {
  if (bearing === undefined || !Number.isFinite(bearing)) {
    return '—';
  }
  const normalized = ((bearing % 360) + 360) % 360;
  const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const index = Math.round(normalized / 45) % 8;
  return `${directions[index]} (${Math.round(normalized)}°)`;
}
