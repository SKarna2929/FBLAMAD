import { DEFAULT_AVATAR } from '@/logic/avatar';
import type { AvatarConfig } from '@/models';
import { useAuthStore } from '@/stores/authStore';
import { useProfileStore } from '@/stores/profileStore';

export interface Me {
  uid: string;
  displayName: string;
  avatar: AvatarConfig;
}

/** The signed-in traveler, for services that write on their behalf. */
export function me(): Me {
  const user = useAuthStore.getState().user;
  if (!user) throw new Error('Not signed in.');
  const profile = useProfileStore.getState().profile;
  return {
    uid: user.uid,
    displayName: profile?.displayName ?? user.displayName,
    avatar: profile?.avatar ?? DEFAULT_AVATAR,
  };
}

/** A user-facing failure (shown as-is in an inline error). */
export class ActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ActionError';
  }
}

export function errorMessage(e: unknown, fallback = 'Something went wrong. Please try again.'): string {
  return e instanceof ActionError ? e.message : fallback;
}
