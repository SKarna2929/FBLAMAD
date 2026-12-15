import type { Place, TravelMode } from '@/models';

/**
 * Distance and travel-time estimates for itinerary validation.
 * Haversine great-circle distance × 1.3 detour factor (streets aren't straight lines),
 * walking 4.5 km/h, transit 25 km/h door-to-door, plus a 10-minute buffer for getting out
 * of one place and into the next.
 */
const EARTH_RADIUS_KM = 6371;
export const DETOUR_FACTOR = 1.3;
export const SPEED_KMH: Record<TravelMode, number> = { walk: 4.5, transit: 25 };
export const BUFFER_MIN = 10;
/** Beyond this distance we assume transit even if walking was chosen. */
export const MAX_WALK_KM = 2.5;

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function hasCoords(p: Place | null | undefined): p is Place & { lat: number; lng: number } {
  return !!p && typeof p.lat === 'number' && typeof p.lng === 'number';
}

export interface TravelEstimate {
  km: number;
  minutes: number;
  mode: TravelMode;
}

/** null when either place has no coordinates — validation is skipped, never guessed. */
export function estimateTravel(
  from: Place | null | undefined,
  to: Place | null | undefined,
  preferred: TravelMode = 'walk',
): TravelEstimate | null {
  if (!hasCoords(from) || !hasCoords(to)) return null;
  const km = haversineKm(from, to) * DETOUR_FACTOR;
  if (km < 0.05) return { km, minutes: 0, mode: preferred };
  const mode: TravelMode = preferred === 'walk' && km > MAX_WALK_KM ? 'transit' : preferred;
  const minutes = Math.ceil((km / SPEED_KMH[mode]) * 60) + BUFFER_MIN;
  return { km, minutes, mode };
}
