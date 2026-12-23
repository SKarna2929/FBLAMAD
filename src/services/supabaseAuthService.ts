import { getSupabase } from '@/config/supabase';
import type { AppUser } from '@/models';
import type { AuthBackend } from './authService';
import { AuthError } from './authError';
import { friendlySupabaseError, mapSupabaseUser, signUpOutcome } from './supabaseAuthMapping';

/** Where the reset email's link opens (site/reset.js). Must be listed under Supabase → Auth → URL Configuration. */
export const RESET_URL = 'https://atlastrips.netlify.app/reset';

/**
 * Accounts on Supabase Auth. Passwords go only to Supabase over HTTPS, where they are stored
 * hashed; the app keeps just the session, in the phone's secure storage (see config/supabase.ts).
 * A public profile row (name only, never the email) is created at sign-up so trip mates can
 * see who you are.
 */
export class SupabaseAuthService implements AuthBackend {
  readonly mode = 'supabase' as const;

  onAuthChange(cb: (user: AppUser | null) => void): () => void {
    const { data } = getSupabase().auth.onAuthStateChange((_event, session) => cb(mapSupabaseUser(session?.user)));
    return () => data.subscription.unsubscribe();
  }

  async signUpEmail(email: string, password: string, displayName: string, termsVersion: string): Promise<AppUser> {
    const sb = getSupabase();
    const { data, error } = await sb.auth
      .signUp({ email: email.trim(), password, options: { data: { display_name: displayName, terms_version: termsVersion, terms_accepted_at: new Date().toISOString() } } })
      .catch((e: unknown) => ({ data: { user: null, session: null }, error: e }));
    if (error) throw new AuthError(friendlySupabaseError(error));
    const outcome = signUpOutcome(data);
    if (outcome === 'exists') throw new AuthError('An account with this email already exists.');
    if (outcome === 'confirm-email') throw new AuthError('Almost there: open the link we emailed you to confirm your account, then sign in.');
    const user = mapSupabaseUser(data.user)!;
    const now = Date.now();
    await sb
      .from('profiles')
      .upsert({ uid: user.uid, data: { id: user.uid, displayName, updatedAt: now }, updated_at: now }, { onConflict: 'uid', ignoreDuplicates: true })
      .then(
        () => undefined,
        () => undefined, // the profile is filled in again on the next save; never block sign-up on it
      );
    return { ...user, displayName };
  }

  async signInEmail(email: string, password: string): Promise<AppUser> {
    const { data, error } = await getSupabase()
      .auth.signInWithPassword({ email: email.trim(), password })
      .catch((e: unknown) => ({ data: { user: null }, error: e }));
    if (error || !data.user) throw new AuthError(friendlySupabaseError(error));
    return mapSupabaseUser(data.user)!;
  }

  async signInWithGoogleIdToken(idToken: string): Promise<AppUser> {
    const { data, error } = await getSupabase()
      .auth.signInWithIdToken({ provider: 'google', token: idToken })
      .catch((e: unknown) => ({ data: { user: null }, error: e }));
    if (error || !data.user) throw new AuthError(friendlySupabaseError(error));
    return mapSupabaseUser(data.user)!;
  }

  async sendPasswordReset(email: string): Promise<void> {
    const { error } = await getSupabase()
      .auth.resetPasswordForEmail(email.trim(), { redirectTo: RESET_URL })
      .catch((e: unknown) => ({ error: e }));
    if (error) throw new AuthError(friendlySupabaseError(error));
  }

  async deleteAccount(needTokens: string[]): Promise<void> {
    const { error } = await getSupabase()
      .rpc('delete_account', { p_need_tokens: needTokens })
      .then(
        (r) => r,
        (e: unknown) => ({ error: e }),
      );
    if (error) throw new AuthError('Your account wasn’t deleted. Check your connection and try again.');
  }

  async signOut(): Promise<void> {
    // 'local' signs out this phone even when offline; the server session simply expires.
    await getSupabase().auth.signOut({ scope: 'local' });
  }
}
