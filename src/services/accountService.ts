import AsyncStorage from '@react-native-async-storage/async-storage';
import { File } from 'expo-file-system';
import { Image } from 'expo-image';
import * as SecureStore from 'expo-secure-store';

import type { Doc, Trip } from '@/models';
import { paths } from '@/data/paths';
import { destroySession, flushToDisk, getStore, getSync, useDataStore } from '@/data/session';
import { eraseTraveler, photosBy } from '@/logic/eraseTraveler';
import { useCardStore } from '@/stores/cardStore';
import { useHomeStore } from '@/stores/homeStore';
import { useSavedStore } from '@/stores/savedStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { aiConsentKey } from './aiConsent';
import { authService } from './authService';
import { budgetCapService } from './budgetCapService';
import { ActionError, me } from './me';
import { needsSettingsKey, needsTokenPrefix } from './needsService';
import { profileCacheKey } from './profileService';
import { tourKey } from './tourPrefs';

/**
 * Deletes the signed-in person's account for good: first on the server (or, in demo mode, in the
 * shared on-device database), then everything about them on this phone, then signs out.
 * If the server part fails nothing is removed and syncing carries on as before.
 */
export async function deleteAccount(): Promise<void> {
  const uid = me().uid;
  const store = getStore();
  const cloud = authService.mode === 'supabase';
  if (cloud && !useDataStore.getState().online) throw new ActionError('Deleting your account needs an internet connection. Try again when you’re online.');

  // Random tokens this phone published my needs under; nobody else can tell which ones are mine.
  const prefix = needsTokenPrefix(uid);
  const tokenKeys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(prefix));
  const tokens = (await Promise.all(tokenKeys.map((k) => AsyncStorage.getItem(k)))).filter((t): t is string => !!t);
  const tripIds = [...new Set([...store.list<Trip>(paths.trips).map((t) => t.id), ...tokenKeys.map((k) => k.slice(prefix.length))])];
  const photos = (cloud ? store.paths('local/photos') : photosBy(store, uid).map((id) => paths.local(`photos/${id}`)))
    .map((path) => ({ path, uri: store.get<Doc & { uri?: string }>(path)?.uri }));

  // Nothing waiting in the outbox may arrive after the account is gone.
  const sync = getSync();
  sync?.stop();
  try {
    await authService.deleteAccount(tokens);
  } catch (e) {
    sync?.start(uid);
    throw e instanceof Error && e.name === 'AuthError' ? new ActionError(e.message) : new ActionError('Your account wasn’t deleted. Check your connection and try again.');
  }

  // The account is gone. From here every step is best effort, and signing out always happens.
  const attempt = async (step: () => unknown) => {
    try {
      await step();
    } catch {
      // Keep clearing the rest.
    }
  };
  for (const p of photos) if (p.uri?.startsWith('file:')) await attempt(() => new File(p.uri!).delete());
  if (cloud) await attempt(destroySession);
  else {
    await attempt(() => {
      eraseTraveler(store, uid, tokens);
      for (const p of photos) store.remove(p.path);
      return flushToDisk();
    });
  }
  await attempt(() => budgetCapService.purgeAll(uid, tripIds));
  await attempt(() => SecureStore.deleteItemAsync(needsSettingsKey(uid)));
  await attempt(() => Promise.all([...tokenKeys, profileCacheKey(uid), tourKey(uid), aiConsentKey(uid), 'flight_last_departure_v1'].map((k) => AsyncStorage.removeItem(k))));
  await attempt(() => useSavedStore.getState().clear());
  await attempt(() => useHomeStore.getState().forget(uid));
  await attempt(() => useCardStore.getState().forget(uid));
  await attempt(() => useSettingsStore.getState().setCurrentTrip(null));
  await attempt(() => Promise.all([Image.clearDiskCache(), Image.clearMemoryCache()]));
  await attempt(() => authService.signOut());
}
