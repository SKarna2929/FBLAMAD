import type { Doc, SyncOp } from '@/models';

/**
 * Write-ahead outbox for offline-first sync. Every local write is applied to the on-device
 * database immediately AND recorded here; the sync service drains the queue to the cloud
 * when it can. Pure logic, so the tricky parts (coalescing, retry timing) are unit-tested.
 *
 *   - Ops for the same document coalesce: only the newest state needs to be sent, because
 *     every op carries the FULL document (or a delete). Replaying is therefore idempotent.
 *   - Failed sends back off exponentially: 1 s, 2 s, 4 s … capped at 60 s.
 *   - Paths under `local/` are device-only and never enter the outbox.
 */

export const MAX_BACKOFF_MS = 60_000;

export function isLocalOnly(path: string): boolean {
  return path.startsWith('local/');
}

export function enqueue(queue: SyncOp[], op: Omit<SyncOp, 'attempts' | 'nextAttemptAt'>, inFlightId?: string | null): SyncOp[] {
  if (isLocalOnly(op.path)) return queue;
  // Keep an op that's currently being sent; replace any other pending op for the same path.
  const kept = queue.filter((q) => q.path !== op.path || q.id === inFlightId);
  return [...kept, { ...op, attempts: 0, nextAttemptAt: op.createdAt }];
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

/** The oldest op that is due, preserving per-document order. */
export function nextDue(queue: SyncOp[], now: number): SyncOp | null {
  const sorted = [...queue].sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  return sorted.find((q) => q.nextAttemptAt <= now) ?? null;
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
