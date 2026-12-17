import { friendlySupabaseError, mapSupabaseUser, signUpOutcome } from '@/services/supabaseAuthMapping';

describe('friendlySupabaseError', () => {
  const err = (code: string, extra: Record<string, unknown> = {}) => Object.assign(new Error('raw server text'), { code, ...extra });
  test.each([
    ['invalid_credentials', 'Email or password is incorrect.'],
    ['user_already_exists', 'An account with this email already exists.'],
    ['email_exists', 'An account with this email already exists.'],
    ['weak_password', 'Password is too weak. Use 8+ chars with a letter and number.'],
    ['over_request_rate_limit', 'Too many attempts. Please wait a minute and try again.'],
    ['over_email_send_rate_limit', 'Too many attempts. Please wait a minute and try again.'],
    ['email_address_invalid', 'That email address looks invalid.'],
    ['email_not_confirmed', 'Confirm your email first: open the link we sent you, then sign in.'],
    ['user_banned', 'This account has been disabled.'],
    ['something_new', 'Something went wrong. Please try again.'],
  ])('%s', (code, message) => {
    expect(friendlySupabaseError(err(code))).toBe(message);
  });
  test('no connection', () => {
    expect(friendlySupabaseError(Object.assign(new Error('Failed to fetch'), { name: 'AuthRetryableFetchError', status: 0 }))).toBe('No internet connection. Please try again when online.');
    expect(friendlySupabaseError(new TypeError('Network request failed'))).toBe('No internet connection. Please try again when online.');
  });
  test('never shows the server’s raw text', () => {
    expect(friendlySupabaseError('weird')).toBe('Something went wrong. Please try again.');
  });
});

describe('mapSupabaseUser', () => {
  test('uses the name saved at sign-up, then the email’s first part, then Traveler', () => {
    expect(mapSupabaseUser({ id: 'u1', email: 'tess@example.test', user_metadata: { display_name: 'Tess', avatar_url: 'https://x/y.png' } })).toEqual({ uid: 'u1', email: 'tess@example.test', displayName: 'Tess', photoUrl: 'https://x/y.png' });
    expect(mapSupabaseUser({ id: 'u1', email: 'sam@example.test', user_metadata: {} })?.displayName).toBe('sam');
    expect(mapSupabaseUser({ id: 'u1', user_metadata: {} })?.displayName).toBe('Traveler');
    expect(mapSupabaseUser(null)).toBeNull();
  });
});

describe('signUpOutcome', () => {
  test('signed in right away when the project doesn’t ask for email confirmation', () => {
    expect(signUpOutcome({ user: { id: 'u1' }, session: { access_token: 't' } })).toBe('signed-in');
  });
  test('asks the person to confirm their email when there is no session yet', () => {
    expect(signUpOutcome({ user: { id: 'u1', identities: [{}] }, session: null })).toBe('confirm-email');
  });
  test('an already-registered email comes back with no identities', () => {
    expect(signUpOutcome({ user: { id: 'u1', identities: [] }, session: null })).toBe('exists');
  });
});
