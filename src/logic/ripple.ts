import type { Decision, Expense, ItineraryItem, SwipeCard } from '@/models';
import type { ConsensusResult } from './consensus';
import { findIssues, isSequenced, ScheduleIssue, startMin, endMin } from './schedule';
import { costSymbol } from './money';

/**
 * Ripple Effect: when an item moves or is cancelled, show what else that touches —
 * new overlaps or travel-time breaks, decisions that no longer have a subject, expenses that
 * were logged against it — and offer the best "near miss" card from the deck to fill the gap.
 */

export interface RippleReport {
  newIssues: ScheduleIssue[];
  resolvedIssues: ScheduleIssue[];
  orphanedDecisions: Decision[];
  affectedExpenses: Expense[];
  /** The free window the change opened up (cancel only). */
  gap: { day: string; startMin: number; endMin: number } | null;
  suggestion: SwipeCard | null;
}

const key = (i: ScheduleIssue) => `${i.type}:${i.itemId}:${i.otherId}`;

export function rippleEffect(args: {
  before: ItineraryItem[];
  after: ItineraryItem[];
  changedId: string;
  decisions: Decision[];
  expenses: Expense[];
  consensus: ConsensusResult[];
}): RippleReport {
  const beforeIssues = findIssues(args.before);
  const afterIssues = findIssues(args.after);
  const beforeKeys = new Set(beforeIssues.map(key));
  const afterKeys = new Set(afterIssues.map(key));
  const changedBefore = args.before.find((i) => i.id === args.changedId);
  const changedAfter = args.after.find((i) => i.id === args.changedId);
  const cancelled = changedAfter?.status === 'cancelled';

  const orphanedDecisions = cancelled
    ? args.decisions.filter((d) => d.subject.type === 'item' && d.subject.refId === args.changedId)
    : [];
  const affectedExpenses = args.expenses.filter((e) => e.description.toLowerCase().includes((changedBefore?.title ?? '\u0000').toLowerCase()));

  let gap: RippleReport['gap'] = null;
  let suggestion: SwipeCard | null = null;
  if (changedBefore && isSequenced(changedBefore) && (cancelled || changedAfter?.day !== changedBefore.day || changedAfter?.startTime !== changedBefore.startTime)) {
    const day = changedBefore.day;
    const others = args.after.filter((i) => isSequenced(i) && i.day === day && i.id !== args.changedId);
    const prevEnd = Math.max(8 * 60, ...others.filter((o) => isSequenced(o) && endMin(o) <= startMin(changedBefore)).map((o) => (isSequenced(o) ? endMin(o) : 0)));
    const nextStarts = others.filter((o) => isSequenced(o) && startMin(o) >= endMin(changedBefore)).map((o) => (isSequenced(o) ? startMin(o) : 24 * 60));
    const nextStart = Math.min(22 * 60, ...nextStarts);
    gap = { day, startMin: prevEnd, endMin: nextStart };
    suggestion = bestNearMiss(args.consensus, args.after, changedBefore.estCostCents ?? 0, nextStart - prevEnd, changedBefore.kind === 'food' ? 'food' : null);
  }

  return {
    newIssues: afterIssues.filter((i) => !beforeKeys.has(key(i))),
    resolvedIssues: beforeIssues.filter((i) => !afterKeys.has(key(i))),
    orphanedDecisions,
    affectedExpenses,
    gap,
    suggestion,
  };
}

/** Highest-scoring near-miss (or contested) card that fits the gap and costs no more tier-wise. */
export function bestNearMiss(
  consensus: ConsensusResult[],
  items: ItineraryItem[],
  maxCostCents: number,
  gapMin: number,
  category: 'food' | null,
): SwipeCard | null {
  const used = new Set(items.filter((i) => i.status !== 'cancelled').map((i) => i.cardId));
  const tier = (c: number) => ['Free', '$', '$$', '$$$', '$$$$'].indexOf(costSymbol(c));
  const candidates = consensus.filter(
    (r) =>
      (r.nearMiss || r.status === 'contested') &&
      !used.has(r.card.id) &&
      r.card.durationMin <= Math.max(gapMin, 0) &&
      tier(r.card.estCostCents) <= Math.max(tier(maxCostCents), 2) &&
      (category == null || r.card.category === category),
  );
  candidates.sort((a, b) => b.score - a.score || a.card.durationMin - b.card.durationMin);
  return candidates[0]?.card ?? null;
}
