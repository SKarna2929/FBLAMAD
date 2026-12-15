/**
 * Six-character invite codes. The alphabet drops 0/O and 1/I so a code read aloud or copied
 * from a screenshot can't be mistyped. 32 symbols ^ 6 ≈ 1.07 billion codes.
 * 256 is a multiple of 32, so mapping a random byte with `% 32` has no modulo bias.
 */
export const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const INVITE_LENGTH = 6;

export function generateInviteCode(randomBytes: (n: number) => Uint8Array): string {
  const bytes = randomBytes(INVITE_LENGTH);
  let out = '';
  for (let i = 0; i < INVITE_LENGTH; i++) out += INVITE_ALPHABET[bytes[i] % INVITE_ALPHABET.length];
  return out;
}

/** Accepts "abc-123", " ABC 123 " etc. and returns the canonical upper-case form. */
export function normalizeInviteCode(input: string): string {
  return input.toUpperCase().replace(/[\s-]/g, '');
}

export function isValidInviteCode(code: string): boolean {
  if (code.length !== INVITE_LENGTH) return false;
  for (const ch of code) if (!INVITE_ALPHABET.includes(ch)) return false;
  return true;
}

/** "K7MQ2X" → "K7M-Q2X" for display only. */
export function formatInviteCode(code: string): string {
  return code.length === 6 ? `${code.slice(0, 3)}-${code.slice(3)}` : code;
}
