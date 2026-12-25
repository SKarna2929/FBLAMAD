import type { Doc, SyncOp } from '@/models';

/**
 * Write-ahead outbox for offline-first sync. Every local write is applied to the on-device
 * database immediately AND recorded here; the sync service drains the queue to the cloud
 * when it can. Pure logic, so the tricky parts (coalescing, retry timing) are unit-tested.
 *
 *   - Ops for the same document coalesce: only the newest state needs to be sent, because
 *     every op carries the FULL document (or a delete). Replaying is therefore idempotent.
 *   - Order matters: the server refuses anything inside a trip it doesn't have yet, and a refused
 *     change is dropped. So changes leave in the order they were made, and nothing for a trip
 *     goes ahead of that trip's own unsent save (not even while that save waits to retry).
 *   - Failed sends back off exponentially: 1 s, 2 s, 4 s … capped at 60 s.
 *   - Paths under `local/` are device-only and never enter the outbox.
 */

export const MAX_BACKOFF_MS = 60_000;

export function isLocalOnly(path: string): boolean {
  return path.startsWith('local/');
}

export function enqueue(queue: SyncOp[], op: Omit<SyncOp, 'attempts' | 'nextAttemptAt'>, inFlightId?: string | null): SyncOp[] {
  if (isLocalOnly(op.path)) return queue;
  const next: SyncOp = { ...op, attempts: 0, nextAttemptAt: op.createdAt };
  // Editing a trip that hasn't been uploaded yet must not move it behind its own contents.
  const saved = isTrip(op.path) && op.op === 'set' ? queue.findIndex((q) => q.path === op.path && q.op === 'set' && q.id !== inFlightId) : -1;
  if (saved >= 0) return queue.map((q, i) => (i === saved ? { ...next, createdAt: q.createdAt } : q));
  // Keep an op that's currently being sent; replace any other pending op for the same path.
  return [...queue.filter((q) => q.path !== op.path || q.id === inFlightId), next];
}

function isTrip(path: string): boolean {
  const p = path.split('/');
  return p[0] === 'trips' && p.length === 2;
}

/** The trip document that must reach the server before this change can. */
function neededTrip(op: SyncOp): string | null {
  const p = op.path.split('/');
  if (p[0] === 'trips' && p.length > 2) return `trips/${p[1]}`;
  const tripId = p[0] === 'invites' ? (op.data as { tripId?: unknown } | null | undefined)?.tripId : undefined;
  return typeof tripId === 'string' ? `trips/${tripId}` : null;
}

/** Changes that may be sent, oldest first: not the ones waiting behind their own trip's save. */
function sendable(queue: SyncOp[]): SyncOp[] {
  // The sort is stable, so changes made in the same millisecond keep the order they were made in.
  const sorted = [...queue].sort((a, b) => a.createdAt - b.createdAt);
  const waiting = new Set<string>();
  return sorted.filter((q) => {
    if (isTrip(q.path)) waiting.add(q.path);
    const trip = neededTrip(q);
    return !trip || !waiting.has(trip);
  });
}

/** When the next change can be tried, or null if nothing is waiting. */
export function nextAttemptTime(queue: SyncOp[]): number | null {
  const times = sendable(queue).map((q) => q.nextAttemptAt);
  return times.length ? Math.min(...times) : null;
}

export function backoffMs(attempts: number): number {
  return Math.min(MAX_BACKOFF_MS, 1000 * 2 ** Math.max(0, attempts - 1));
}

export function markFailed(queue: SyncOp[], id: string, now: number): SyncOp[] {
  return queue.map((q) => (q.id === id ? { ...q, attempts: q.attempts + 1, nextAttemptAt: now + backoffMs(q.attempts + 1) } : q));
}

export function markSent(queue: SyncOp[], id: string): SyncOp[] {
  return queue.filter((q) => q.id !== id);
}

/** The oldest op that is due and isn't waiting behind its trip. */
export function nextDue(queue: SyncOp[], now: number): SyncOp | null {
  return sendable(queue).find((q) => q.nextAttemptAt <= now) ?? null;
}

export function hasPending(queue: SyncOp[], path: string): boolean {
  return queue.some((q) => q.path === path);
}

/**
 * Last-write-wins merge for an incoming remote document. A remote copy replaces the local one
 * unless the local one is newer, or there's an unsent local change to that same document.
 */
export function shouldApplyRemote(local: Doc | undefined, remote: Doc | null, pending: boolean): boolean {
  if (pending) return false;
  if (!remote) return true;
  if (!local) return true;
  return remote.updatedAt >= local.updatedAt;
}
