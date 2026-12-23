import AsyncStorage from '@react-native-async-storage/async-storage';

import { getSupabase, isSupabaseConfigured } from '@/config/supabase';
import { parseProfile } from '@/logic/profile';
import type { TravelerProfile } from '@/models';

/**
 * Traveler profile repository.
 *
 * Every profile is cached on-device first (instant start-up, works offline), then saved to the
 * `profiles` table when online. Trip mates can read it (name, avatar, vibes, pace; never the
 * email), and only its owner can change it. Data read back from either source goes through
 * `parseProfile`, so a corrupt or tampered record can't crash the UI.
 */
export const profileCacheKey = (uid: string) => `twg_profile_v1_${uid}`;

export const profileService = {
  async loadCached(uid: string): Promise<TravelerProfile | null> {
    try {
      const raw = await AsyncStorage.getItem(profileCacheKey(uid));
      return raw ? parseProfile(JSON.parse(raw), uid) : null;
    } catch {
      return null;
    }
  },

  /** Remote copy wins only when it's newer than the cache. */
  async loadRemote(uid: string): Promise<TravelerProfile | null> {
    if (!isSupabaseConfigured) return null;
    try {
      const { data, error } = await getSupabase().from('profiles').select('data').eq('uid', uid).maybeSingle();
      if (error || !data?.data) return null;
      return parseProfile(data.data, uid);
    } catch {
      return null;
    }
  },

  async save(profile: TravelerProfile): Promise<void> {
    await AsyncStorage.setItem(profileCacheKey(profile.uid), JSON.stringify(profile));
    if (!isSupabaseConfigured) return;
    try {
      const data = {
        uid: profile.uid,
        displayName: profile.displayName,
        avatar: profile.avatar,
        vibes: profile.vibes,
        pace: profile.pace,
        createdAt: profile.createdAt,
        updatedAt: profile.updatedAt,
      };
      await getSupabase().from('profiles').upsert({ uid: profile.uid, data, updated_at: profile.updatedAt }, { onConflict: 'uid' });
    } catch {
      // Offline: the cached copy is authoritative until the next successful save.
    }
  },
};
