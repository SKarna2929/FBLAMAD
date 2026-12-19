import * as Crypto from 'expo-crypto';

import { generateInviteCode } from '@/logic/inviteCode';

/** Random 20-character document id (letters and digits). */
export function newId(): string {
  return Crypto.randomUUID().replace(/-/g, '').slice(0, 20);
}

/** Cryptographically random invite code. */
export function newInviteCode(): string {
  return generateInviteCode((n) => Crypto.getRandomBytes(n));
}

/** Secret for QR join links. */
export function newJoinKey(): string {
  return Crypto.randomUUID().replace(/-/g, '').slice(0, 16);
}
