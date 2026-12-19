import type { AppUser } from '@/models';

/**
 * Pure helpers for the Supabase sign-in service: turn Supabase's users and error codes into the
 * app's own shapes and sentences. The server's raw error text is never shown to people.
 */
const MESSAGES: Record<string, string> = {
  invalid_credentials: 'Email or password is incorrect.',
  user_already_exists: 'An account with this email already exists.',
  email_exists: 'An account with this email already exists.',
  weak_password: 'Password is too weak. Use 8+ chars with a letter and number.',
  over_request_rate_limit: 'Too many attempts. Please wait a minute and try again.',
  over_email_send_rate_limit: 'Too many attempts. Please wait a minute and try again.',
  email_address_invalid: 'That email address looks invalid.',
  email_not_confirmed: 'Confirm your email first: open the link we sent you, then sign in.',
  user_banned: 'This account has been disabled.',
};

const OFFLINE = 'No internet connection. Please try again when online.';

export function friendlySupabaseError(e: unknown): string {
  const err = (e ?? {}) as { code?: unknown; name?: unknown; message?: unknown };
  if (typeof err.code === 'string' && MESSAGES[err.code]) return MESSAGES[err.code];
  const text = `${String(err.name ?? '')} ${String(err.message ?? '')}`;
  if (/RetryableFetch|Failed to fetch|Network request failed|NetworkError/i.test(text)) return OFFLINE;
  return 'Something went wrong. Please try again.';
}

interface SupabaseUserLike {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
}

export function mapSupabaseUser(u: SupabaseUserLike | null | undefined): AppUser | null {
  if (!u) return null;
  const meta = u.user_metadata ?? {};
  const named = typeof meta.display_name === 'string' && meta.display_name.trim() ? meta.display_name.trim() : null;
  const email = u.email ?? '';
  return {
    uid: u.id,
    email,
    displayName: named ?? (email ? email.split('@')[0] : 'Traveler'),
    photoUrl: typeof meta.avatar_url === 'string' ? meta.avatar_url : null,
  };
}

/**
 * What happened after sign-up. Supabase answers an already-registered email with a user that has
 * no identities (so it doesn't reveal which emails exist), and answers "confirm your email first"
 * with a user but no session.
 */
export function signUpOutcome(r: { user: { id?: string; identities?: unknown[] } | null; session: unknown }): 'signed-in' | 'confirm-email' | 'exists' {
  if (r.session) return 'signed-in';
  if (r.user && Array.isArray(r.user.identities) && r.user.identities.length === 0) return 'exists';
  return 'confirm-email';
}
