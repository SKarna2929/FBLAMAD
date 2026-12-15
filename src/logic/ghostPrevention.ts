import type { Decision, DecisionState, ItineraryItem, Swipe, SwipeCard } from '@/models';
import { finishedSwipers } from './consensus';
import { ceilDiv } from './money';

/**
 * Ghost Prevention (product spec §4.4).
 *
 *   open ──(warning window)──▶ warning ──(deadline, all answered)──▶ locked
 *                                  └────(deadline, someone silent)──▶ autoOptOut ──(24 h grace)──▶ locked
 *   locked / autoOptOut ──(organizer reopens with a new deadline)──▶ open
 *
 * Everything is DERIVED from the clock and the answers, so every phone reaches the same state
 * without anyone having to write "the deadline passed" to the database.
 */
export const GRACE_MS = 24 * 60 * 60 * 1000;

export interface DecisionView {
  state: DecisionState;
  /** ms until the deadline (negative once it has passed). */
  msLeft: number;
  respondedUids: string[];
  silentUids: string[];
  /** Silent members after the deadline: treated as "out" so they can't block the group. */
  optedOutUids: string[];
  /** Members still counted in (everyone minus the opted-out). */
  participantUids: string[];
}

export function deriveDecisionState(
  decision: Pick<Decision, 'deadlineAt' | 'warningMs' | 'lockedAt'>,
  nowMs: number,
  memberUids: string[],
  respondedUids: string[],
): DecisionView {
  const responded = memberUids.filter((u) => respondedUids.includes(u));
  const silent = memberUids.filter((u) => !respondedUids.includes(u));
  const msLeft = decision.deadlineAt - nowMs;

  let state: DecisionState;
  if (decision.lockedAt != null) state = 'locked';
  else if (msLeft > decision.warningMs) state = 'open';
  else if (msLeft > 0) state = 'warning';
  else if (silent.length === 0) state = 'locked';
  else if (-msLeft < GRACE_MS) state = 'autoOptOut';
  else state = 'locked';

  const resolved = state === 'autoOptOut' || state === 'locked';
  const optedOutUids = resolved ? silent : [];
  return {
    state,
    msLeft,
    respondedUids: responded,
    silentUids: silent,
    optedOutUids,
    participantUids: memberUids.filter((u) => !optedOutUids.includes(u)),
  };
}

export interface DecisionContext {
  memberUids: string[];
  cards: SwipeCard[];
  swipes: Swipe[];
  items: ItineraryItem[];
}

/** Who has answered the question a decision is about. */
export function respondedFor(decision: Pick<Decision, 'subject'>, ctx: DecisionContext): string[] {
  if (decision.subject.type === 'deck') return finishedSwipers(ctx.cards, ctx.swipes, ctx.memberUids);
  const item = ctx.items.find((i) => i.id === decision.subject.refId);
  return item ? Object.keys(item.rsvp).filter((u) => ctx.memberUids.includes(u)) : [];
}

/**
 * Who is going to an item. Explicit "out" answers are always respected; silent members count
 * as "in" until the deadline auto-opts them out.
 */
export function itemParticipants(item: Pick<ItineraryItem, 'rsvp'>, memberUids: string[], view?: DecisionView): string[] {
  const base = view ? view.participantUids : memberUids;
  return base.filter((u) => item.rsvp[u] !== 'out');
}

/** Per-person cost of an item for the people actually going. */
export function perHeadCents(
  item: Pick<ItineraryItem, 'estCostCents' | 'costModel'>,
  participants: number,
): number {
  const cost = item.estCostCents ?? 0;
  if (cost === 0) return 0;
  return item.costModel === 'shared' ? ceilDiv(cost, Math.max(1, participants)) : cost;
}

/** Patch for "organizer reopens with a new deadline". */
export function reopenDecision(decision: Decision, newDeadlineAt: number, now: number): Decision {
  return { ...decision, deadlineAt: newDeadlineAt, lockedAt: null, reopenCount: decision.reopenCount + 1, updatedAt: now };
}

export const STATE_COPY: Record<DecisionState, { label: string; icon: 'time-outline' | 'alarm-outline' | 'person-remove-outline' | 'lock-closed-outline' }> = {
  open: { label: 'Open', icon: 'time-outline' },
  warning: { label: 'Closing soon', icon: 'alarm-outline' },
  autoOptOut: { label: 'Silent members opted out', icon: 'person-remove-outline' },
  locked: { label: 'Locked', icon: 'lock-closed-outline' },
};
