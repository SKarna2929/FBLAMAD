import AsyncStorage from '@react-native-async-storage/async-storage';

import type { FlightEndpoint } from '@/models/booking';

const ONBOARDING_SEEN_KEY = 'onboarding_seen_v1';
const LAST_DEPARTURE_KEY = 'flight_last_departure_v1';

function isEndpoint(v: unknown): v is FlightEndpoint {
  const e = v as FlightEndpoint;
  return !!e && typeof e.city === 'string' && Number.isFinite(e.lat) && Number.isFinite(e.lng) && Number.isFinite(e.tz) && (e.code === null || typeof e.code === 'string');
}

/** Small on-device preferences that must survive restarts. */
export const appPrefs = {
  async hasSeenOnboarding(): Promise<boolean> {
    try {
      return (await AsyncStorage.getItem(ONBOARDING_SEEN_KEY)) === '1';
    } catch {
      return false;
    }
  },
  /** Where this person last flew from, so the next flight search starts there. Stays on this device. */
  async lastDeparture(): Promise<FlightEndpoint | null> {
    try {
      const raw = await AsyncStorage.getItem(LAST_DEPARTURE_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : null;
      return isEndpoint(parsed) ? parsed : null;
    } catch {
      return null;
    }
  },
  async setLastDeparture(e: FlightEndpoint): Promise<void> {
    try {
      await AsyncStorage.setItem(LAST_DEPARTURE_KEY, JSON.stringify(e));
    } catch {
      // Not fatal: the next search just starts empty.
    }
  },
  async markOnboardingSeen(): Promise<void> {
    try {
      await AsyncStorage.setItem(ONBOARDING_SEEN_KEY, '1');
    } catch {
      // Not fatal: onboarding simply shows again next launch.
    }
  },
};
