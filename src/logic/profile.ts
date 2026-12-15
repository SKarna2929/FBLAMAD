import type { TravelerProfile } from '@/models';
import { Validator } from '@/services/validator';
import { sanitizeAvatar } from './avatar';
import { sanitizePace, sanitizeVibes } from './vibes';

/**
 * Turns untrusted stored/remote data into a valid TravelerProfile (or null if there's no
 * avatar at all). Unknown fields are dropped and bad values replaced with safe defaults.
 */
export function parseProfile(raw: unknown, uid: string, now: number = Date.now()): TravelerProfile | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!r.avatar || typeof r.avatar !== 'object') return null;
  const name = typeof r.displayName === 'string' ? Validator.sanitize(r.displayName) : '';
  return {
    uid,
    displayName: Validator.displayName(name) ? 'Traveler' : name,
    avatar: sanitizeAvatar(r.avatar),
    vibes: sanitizeVibes(r.vibes),
    pace: sanitizePace(r.pace),
    createdAt: typeof r.createdAt === 'number' && Number.isFinite(r.createdAt) ? r.createdAt : now,
    updatedAt: typeof r.updatedAt === 'number' && Number.isFinite(r.updatedAt) ? r.updatedAt : now,
  };
}
