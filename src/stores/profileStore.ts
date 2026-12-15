import { create } from 'zustand';

import { DEFAULT_AVATAR } from '@/logic/avatar';
import type { AppUser, AvatarConfig, TravelPace, TravelVibeId, TravelerProfile } from '@/models';
import { profileService } from '@/services/profileService';

/**
 * Traveler-profile viewmodel. Loaded whenever the signed-in user changes; edited from
 * the Profile tab (avatar studio, vibes) and created at the end of sign-up.
 */
interface ProfileState {
  profile: TravelerProfile | null;
  loading: boolean;
  hydrate: (user: AppUser) => Promise<void>;
  createProfile: (
    user: AppUser,
    data: { avatar: AvatarConfig; vibes: TravelVibeId[]; pace: TravelPace },
  ) => Promise<TravelerProfile>;
  update: (patch: Partial<Pick<TravelerProfile, 'avatar' | 'vibes' | 'pace' | 'displayName'>>) => Promise<void>;
  reset: () => void;
}

export const useProfileStore = create<ProfileState>((set, get) => ({
  profile: null,
  loading: false,

  hydrate: async (user) => {
    // Sign-up writes the profile itself; don't let a slower read overwrite it.
    if (get().profile?.uid === user.uid) return;
    set({ loading: true });

    const cached = await profileService.loadCached(user.uid);
    if (get().profile?.uid === user.uid) return set({ loading: false });
    if (cached) set({ profile: cached });

    const remote = await profileService.loadRemote(user.uid);
    const current = get().profile;
    if (remote && (!current || current.uid !== user.uid || remote.updatedAt > current.updatedAt)) {
      set({ profile: remote });
      await profileService.save(remote);
    }

    if (!get().profile || get().profile?.uid !== user.uid) {
      // Accounts made before avatars existed (or on another device without sync) get a starter look.
      const now = Date.now();
      const starter: TravelerProfile = {
        uid: user.uid,
        displayName: user.displayName,
        avatar: DEFAULT_AVATAR,
        vibes: [],
        pace: 'balanced',
        createdAt: now,
        updatedAt: now,
      };
      set({ profile: starter });
    }
    set({ loading: false });
  },

  createProfile: async (user, data) => {
    const now = Date.now();
    const profile: TravelerProfile = {
      uid: user.uid,
      displayName: user.displayName,
      avatar: data.avatar,
      vibes: data.vibes,
      pace: data.pace,
      createdAt: now,
      updatedAt: now,
    };
    set({ profile, loading: false });
    await profileService.save(profile);
    return profile;
  },

  update: async (patch) => {
    const current = get().profile;
    if (!current) return;
    const next: TravelerProfile = { ...current, ...patch, updatedAt: Date.now() };
    set({ profile: next });
    await profileService.save(next);
  },

  reset: () => set({ profile: null, loading: false }),
}));
