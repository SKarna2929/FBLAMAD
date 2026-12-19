import { isSupabaseConfiguredFor } from '@/config/supabaseKeys';
import { chunkedStorage, MemoryBackend } from '@/services/secureSessionStorage';

const URL = 'https://frrobzoefteuidzgeccp.supabase.co';
const jwt = (payload: object) => `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.sig`;

describe('isSupabaseConfiguredFor', () => {
  test('a project URL with a publishable or anon key turns online mode on', () => {
    expect(isSupabaseConfiguredFor({ supabaseUrl: URL, supabaseKey: 'sb_publishable_abc123' })).toBe(true);
    expect(isSupabaseConfiguredFor({ supabaseUrl: URL, supabaseKey: jwt({ role: 'anon' }) })).toBe(true);
  });
  test('missing, placeholder or insecure settings keep demo mode', () => {
    expect(isSupabaseConfiguredFor({})).toBe(false);
    expect(isSupabaseConfiguredFor({ supabaseUrl: 'SUPABASE_URL_PLACEHOLDER', supabaseKey: 'SUPABASE_KEY_PLACEHOLDER' })).toBe(false);
    expect(isSupabaseConfiguredFor({ supabaseUrl: 'http://frrobzoefteuidzgeccp.supabase.co', supabaseKey: 'sb_publishable_abc' })).toBe(false);
    expect(isSupabaseConfiguredFor({ supabaseUrl: URL, supabaseKey: '' })).toBe(false);
  });
  test('a secret key is never accepted, so it can’t ship inside the app', () => {
    expect(isSupabaseConfiguredFor({ supabaseUrl: URL, supabaseKey: 'sb_secret_abc123' })).toBe(false);
    expect(isSupabaseConfiguredFor({ supabaseUrl: URL, supabaseKey: jwt({ role: 'service_role' }) })).toBe(false);
  });
  test('forcing demo mode wins (no-internet venue backup)', () => {
    expect(isSupabaseConfiguredFor({ supabaseUrl: URL, supabaseKey: 'sb_publishable_abc' }, '1')).toBe(false);
  });
});

describe('chunkedStorage (sign-in kept in the phone’s secure storage)', () => {
  test('round-trips a session bigger than one secure-storage slot', async () => {
    const backend = new MemoryBackend();
    const s = chunkedStorage(backend, 1800);
    const session = JSON.stringify({ access_token: 'a'.repeat(3000), refresh_token: 'r'.repeat(40) });
    await s.setItem('sb-auth', session);
    expect(await s.getItem('sb-auth')).toBe(session);
    expect(Math.max(...[...backend.map.values()].map((v) => v.length))).toBeLessThanOrEqual(1800);
  });
  test('a shorter session replaces a longer one without leftovers', async () => {
    const backend = new MemoryBackend();
    const s = chunkedStorage(backend, 10);
    await s.setItem('k', 'x'.repeat(35));
    await s.setItem('k', 'short');
    expect(await s.getItem('k')).toBe('short');
    expect(backend.map.size).toBe(2);
  });
  test('removing clears every piece; a missing or damaged entry reads as signed out', async () => {
    const backend = new MemoryBackend();
    const s = chunkedStorage(backend, 10);
    await s.setItem('k', 'x'.repeat(35));
    await s.removeItem('k');
    expect(backend.map.size).toBe(0);
    expect(await s.getItem('k')).toBeNull();
    await s.setItem('k', 'x'.repeat(35));
    backend.map.delete('k.2');
    expect(await s.getItem('k')).toBeNull();
  });
  test('keys are made safe for secure storage', async () => {
    const backend = new MemoryBackend();
    await chunkedStorage(backend, 10).setItem('sb-frr-auth-token:code', 'v');
    expect([...backend.map.keys()].every((k) => /^[A-Za-z0-9._-]+$/.test(k))).toBe(true);
  });
});
