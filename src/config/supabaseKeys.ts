/**
 * Decides whether the app talks to Supabase. Only a project URL over https plus a key that is
 * meant to be public (a publishable key, or a legacy anon key) turns online mode on. Secret and
 * service-role keys are refused outright: they bypass row level security and must never ship
 * inside an app. Anything else, or EXPO_PUBLIC_FORCE_DEMO=1, keeps the on-device demo mode.
 */
export interface SupabaseExtra {
  supabaseUrl?: unknown;
  supabaseKey?: unknown;
}

function jwtRole(key: string): string | null {
  const part = key.split('.')[1];
  if (!part) return null;
  try {
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
    const json = JSON.parse(globalThis.atob(b64)) as { role?: unknown };
    return typeof json.role === 'string' ? json.role : null;
  } catch {
    return null;
  }
}

export function isPublicKey(key: string): boolean {
  if (key.startsWith('sb_publishable_')) return key.length > 'sb_publishable_'.length;
  if (key.startsWith('eyJ')) return jwtRole(key) === 'anon';
  return false;
}

export function isSupabaseConfiguredFor(extra: SupabaseExtra, forceDemo?: string): boolean {
  if (forceDemo === '1') return false;
  const url = typeof extra.supabaseUrl === 'string' ? extra.supabaseUrl : '';
  const key = typeof extra.supabaseKey === 'string' ? extra.supabaseKey : '';
  return /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url) && isPublicKey(key);
}
