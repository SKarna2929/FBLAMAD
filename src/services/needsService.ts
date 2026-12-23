import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

import type { NeedFlag, PublishedNeeds, Trip, TravelerNeeds } from '@/models';
import { paths } from '@/data/paths';
import { getStore } from '@/data/session';
import { sanitizeNeeds } from '@/logic/needs';
import { me } from './me';
import { newId } from './ids';

/**
 * Traveler Needs. The full needs profile (and any notes) is stored only on this device.
 * Each trip receives just the flags — under your name if you choose to share it, otherwise under
 * a random per-trip token so the group sees counts, not people.
 */

export interface NeedsSettings extends TravelerNeeds {
  shareName: boolean;
}

export const needsSettingsKey = (uid: string) => `needs.${uid.replace(/[^A-Za-z0-9_-]/g, '_')}`;
export const needsTokenPrefix = (uid: string) => `twg_needs_token_${uid}_`;
const tokenKey = (uid: string, tripId: string) => needsTokenPrefix(uid) + tripId;

export async function loadNeeds(): Promise<NeedsSettings> {
  try {
    const raw = await SecureStore.getItemAsync(needsSettingsKey(me().uid));
    if (raw) {
      const v = JSON.parse(raw) as Partial<NeedsSettings>;
      return { flags: sanitizeNeeds(v.flags), notes: typeof v.notes === 'string' ? v.notes.slice(0, 300) : undefined, shareName: v.shareName === true };
    }
  } catch {
    // fall through to defaults
  }
  return { flags: [], shareName: false };
}

async function anonToken(uid: string, tripId: string): Promise<string> {
  const key = tokenKey(uid, tripId);
  const existing = await AsyncStorage.getItem(key);
  if (existing) return existing;
  const token = `anon-${newId()}`;
  await AsyncStorage.setItem(key, token);
  return token;
}

/** Saves locally and republishes flags to every trip I'm on. */
export async function saveNeeds(settings: NeedsSettings): Promise<void> {
  const user = me();
  const clean: NeedsSettings = { flags: sanitizeNeeds(settings.flags), notes: settings.notes?.slice(0, 300), shareName: settings.shareName };
  try {
    await SecureStore.setItemAsync(needsSettingsKey(user.uid), JSON.stringify(clean));
  } catch {
    // Keystore unavailable (web): needs still publish below, notes are simply not kept.
  }
  const store = getStore();
  const trips = store.list<Trip>(paths.trips).filter((t) => t.memberUids.includes(user.uid));
  const tokens = await Promise.all(trips.map((t) => anonToken(user.uid, t.id)));
  store.batch(() => {
    trips.forEach((t, i) => publishTo(t.id, clean.flags, clean.shareName, user.uid, user.displayName, tokens[i]));
  });
}

function publishTo(tripId: string, flags: NeedFlag[], shareName: boolean, uid: string, name: string, token: string): void {
  const store = getStore();
  const named = paths.doc(tripId, 'needs', uid);
  const anon = paths.doc(tripId, 'needs', token);
  const now = Date.now();
  // Remove whichever copy is no longer right, then write the current one (if any).
  store.remove(shareName ? anon : named);
  if (flags.length === 0) {
    store.remove(shareName ? named : anon);
    return;
  }
  const doc: PublishedNeeds = { id: shareName ? uid : token, flags, displayName: shareName ? name : null, updatedAt: now };
  store.set(shareName ? named : anon, doc);
}

/** When joining or creating a trip, share existing needs with it too. */
export async function publishNeedsToTrip(tripId: string): Promise<void> {
  const s = await loadNeeds();
  if (s.flags.length === 0) return;
  const user = me();
  publishTo(tripId, s.flags, s.shareName, user.uid, user.displayName, await anonToken(user.uid, tripId));
}

/** Trip Burn: withdraw my needs from a finished trip. */
export async function purgeNeedsFromTrip(tripId: string): Promise<void> {
  const user = me();
  const store = getStore();
  store.remove(paths.doc(tripId, 'needs', user.uid));
  const token = await AsyncStorage.getItem(tokenKey(user.uid, tripId));
  if (token) store.remove(paths.doc(tripId, 'needs', token));
}
