import * as SecureStore from 'expo-secure-store';

import type { BudgetCap } from '@/models';

/**
 * Private daily budget caps. PRIVACY BY DESIGN: this file stores caps in the OS keystore
 * (Android Keystore / iOS Keychain via expo-secure-store) and nowhere else. ESLint forbids this
 * file from importing Firebase or the sync layer, so a cap can't accidentally be uploaded.
 */

const keyFor = (uid: string, tripId: string) => `cap.${uid.replace(/[^A-Za-z0-9_-]/g, '_')}.${tripId}`;
const memory = new Map<string, string>(); // fallback where the keystore is unavailable (web)

async function getRaw(key: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return memory.get(key) ?? null;
  }
}

async function setRaw(key: string, value: string): Promise<void> {
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    memory.set(key, value);
  }
}

export const budgetCapService = {
  async get(uid: string, tripId: string): Promise<BudgetCap | null> {
    const raw = await getRaw(keyFor(uid, tripId));
    if (!raw) return null;
    try {
      const v = JSON.parse(raw) as BudgetCap;
      return Number.isInteger(v.dailyCapCents) && v.dailyCapCents >= 0 ? v : null;
    } catch {
      return null;
    }
  },

  async set(uid: string, cap: BudgetCap): Promise<void> {
    await setRaw(keyFor(uid, cap.tripId), JSON.stringify(cap));
  },

  /** Trip Burn: forget a cap for good. */
  async purge(uid: string, tripId: string): Promise<void> {
    const key = keyFor(uid, tripId);
    memory.delete(key);
    try {
      await SecureStore.deleteItemAsync(key);
    } catch {
      // nothing stored
    }
  },
};
