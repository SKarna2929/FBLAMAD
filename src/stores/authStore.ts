import { create } from 'zustand';
import { AppUser } from '@/models';
import { authMode, AuthMode, authService, AuthError } from '@/services/authService';
import { TERMS_VERSION } from '@/content/legal';
import { useSettingsStore } from '@/stores/settingsStore';

/**
 * Auth viewmodel. Zustand store = ChangeNotifier equivalent — screens subscribe
 * with `useAuthStore(s => ...)` and re-render only when the selected slice changes.
 *
 * Separation of concerns:
 *   - Views trigger actions here (signIn, signUp, …) and read state.
 *   - This store calls the AuthBackend (Supabase, or on-device Demo mode).
 *   - Supabase types never leak above this layer.
 */

interface AuthState {
  user: AppUser | null;
  initializing: boolean; // true until the backend resolves the initial auth state
  busy: boolean;         // true during an in-flight sign-in/sign-up
  error: string | null;
  mode: AuthMode;
  /**
   * While true, the app stays on the auth screens even though a user exists — sign-up
   * uses this to finish its celebration screen before switching to the main tabs.
   */
  deferEntry: boolean;
  setDeferEntry: (defer: boolean) => void;
  signUp: (email: string, password: string, displayName: string) => Promise<AppUser | null>;
  signIn: (email: string, password: string) => Promise<boolean>;
  signInWithGoogleIdToken: (idToken: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<boolean>;
  clearError: () => void;
  _bootstrap: () => () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  initializing: true,
  busy: false,
  error: null,
  mode: authMode,
  deferEntry: false,

  setDeferEntry: (deferEntry) => set({ deferEntry }),

  signUp: async (email, password, displayName) => {
    set({ busy: true, error: null });
    try {
      const user = await authService.signUpEmail(email, password, displayName, TERMS_VERSION);
      // Every new user is greeted in the light palette, even on a phone someone left on Dark.
      useSettingsStore.getState().setAppearance('light');
      // The auth listener may fire before updateProfile settles; the returned user has the name.
      set({ busy: false, user });
      return user;
    } catch (e) {
      set({ busy: false, error: messageFor(e) });
      return null;
    }
  },
  signIn: async (email, password) => {
    return run(set, () => authService.signInEmail(email, password));
  },
  signInWithGoogleIdToken: async (idToken) => {
    return run(set, () => authService.signInWithGoogleIdToken(idToken));
  },
  signOut: async () => {
    await authService.signOut();
  },
  sendPasswordReset: async (email) => {
    set({ error: null });
    try {
      await authService.sendPasswordReset(email);
      return true;
    } catch (e) {
      set({ error: e instanceof AuthError ? e.message : 'Could not send reset email.' });
      return false;
    }
  },
  clearError: () => set({ error: null }),

  /**
   * Called once in App.tsx; subscribes to auth-state changes.
   * Returns an unsubscribe function.
   */
  _bootstrap: () => {
    return authService.onAuthChange((user) => {
      set((s) => ({
        // Keep the richer object from sign-up if the listener reports the same uid without a name yet.
        user: user && s.user?.uid === user.uid && !user.displayName ? s.user : user,
        initializing: false,
      }));
    });
  },
}));

function messageFor(e: unknown): string {
  return e instanceof AuthError ? e.message : 'Something went wrong. Please try again.';
}

async function run(
  set: (partial: Partial<AuthState>) => void,
  op: () => Promise<unknown>,
): Promise<boolean> {
  set({ busy: true, error: null });
  try {
    await op();
    set({ busy: false });
    return true;
  } catch (e) {
    set({ busy: false, error: messageFor(e) });
    return false;
  }
}
