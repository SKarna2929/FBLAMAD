import AsyncStorage from '@react-native-async-storage/async-storage';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';

import { getFirebase, isFirebaseConfigured } from '@/config/firebase';
import { parseProfile } from '@/logic/profile';
import type { TravelerProfile } from '@/models';

/**
 * Traveler profile repository.
 *
 * Every profile is cached on-device first (instant start-up, works offline), then merged
 * into Firestore at users/{uid} when Firebase is configured. Data read back from either
 * source goes through `parseProfile`, so a corrupt or tampered record can't crash the UI.
 */
const cacheKey = (uid: string) => `twg_profile_v1_${uid}`;

export const profileService = {
  async loadCached(uid: string): Promise<TravelerProfile | null> {
    try {
      const raw = await AsyncStorage.getItem(cacheKey(uid));
      return raw ? parseProfile(JSON.parse(raw), uid) : null;
    } catch {
      return null;
    }
  },

  /** Remote copy wins only when it's newer than the cache. */
  async loadRemote(uid: string): Promise<TravelerProfile | null> {
    if (!isFirebaseConfigured) return null;
    try {
      const snap = await getDoc(doc(getFirebase().db, 'users', uid));
      if (!snap.exists()) return null;
      const data = snap.data();
      return parseProfile(
        { ...data, updatedAt: data.profileUpdatedAtMs, createdAt: data.profileCreatedAtMs },
        uid,
      );
    } catch {
      return null;
    }
  },

  async save(profile: TravelerProfile): Promise<void> {
    await AsyncStorage.setItem(cacheKey(profile.uid), JSON.stringify(profile));
    if (!isFirebaseConfigured) return;
    try {
      await setDoc(
        doc(getFirebase().db, 'users', profile.uid),
        {
          displayName: profile.displayName,
          avatar: profile.avatar,
          vibes: profile.vibes,
          pace: profile.pace,
          profileCreatedAtMs: profile.createdAt,
          profileUpdatedAtMs: profile.updatedAt,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    } catch {
      // Offline: the cached copy is authoritative until the next successful save.
    }
  },
};
