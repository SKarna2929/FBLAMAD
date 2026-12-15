/**
 * The receipt QR code. The payer's phone shows it; others scan it to join the split.
 *   twg:1:<tripId>:<expenseId>:<joinKey>
 * The joinKey is a random secret on the expense, so a photo of an old QR can't be replayed
 * against a different bill, and a code from another trip is rejected.
 */
export const QR_PREFIX = 'twg';
export const QR_VERSION = 1;
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

export interface QrPayload {
  tripId: string;
  expenseId: string;
  joinKey: string;
}

export function encodeQr(p: QrPayload): string {
  return [QR_PREFIX, QR_VERSION, p.tripId, p.expenseId, p.joinKey].join(':');
}

export type QrDecode = { ok: true; payload: QrPayload } | { ok: false; error: string };

export function decodeQr(raw: string, expectedTripId?: string): QrDecode {
  const parts = raw.trim().split(':');
  if (parts.length !== 5 || parts[0] !== QR_PREFIX) return { ok: false, error: 'That isn’t a Together We Go receipt code.' };
  if (Number(parts[1]) !== QR_VERSION) return { ok: false, error: 'This code is from a different app version.' };
  const [, , tripId, expenseId, joinKey] = parts;
  if (![tripId, expenseId, joinKey].every((s) => ID_RE.test(s))) return { ok: false, error: 'This code is damaged. Ask for a fresh one.' };
  if (expectedTripId && tripId !== expectedTripId) return { ok: false, error: 'This receipt belongs to a different trip.' };
  return { ok: true, payload: { tripId, expenseId, joinKey } };
}
