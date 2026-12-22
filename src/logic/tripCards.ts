import type { Expense } from '@/models';
import { daysInRange, diffDays } from './dates';
import { formatCents } from './money';
import { byCategory, CategoryTotal, ratio, safeCents, shareOf } from './spending';

/**
 * The Budget tab's stack of trip cards (pure). Each card is one way of looking at the same
 * expenses, and everything under it (total, categories, transactions) follows the card in front:
 *   mine  my share of every bill, against my private limit
 *   crew  what the whole group spent
 *   paid  what I paid at the till, for everyone
 */
export type TripCardId = 'mine' | 'crew' | 'paid';
export const TRIP_CARDS: TripCardId[] = ['mine', 'crew', 'paid'];

/** What one expense adds to a card. */
export function lensAmount(id: TripCardId, e: Expense, uid: string): number {
  if (id === 'mine') return shareOf(e, uid);
  if (id === 'paid' && e.payerUid !== uid) return 0;
  return safeCents(e.amountCents);
}

export function cardExpenses(id: TripCardId, expenses: Expense[], uid: string): Expense[] {
  return id === 'crew' ? expenses : expenses.filter((e) => lensAmount(id, e, uid) > 0);
}

/** The private daily cap over the whole trip. Everything spent on it counts, deposits included. Null without a cap (or in Guest mode, a cap of 0). */
export function tripLimitCents(capCents: number | null, startDate: string, endDate: string): number | null {
  const total = safeCents(capCents) * daysInRange(startDate, endDate).length;
  return total > 0 ? total : null;
}

export interface TripCardView {
  spent: number;
  limit: number | null;
  /** Negative once over the limit. */
  left: number | null;
  over: boolean;
  /** Share of the limit used, 0…1. */
  used: number;
  categories: CategoryTotal[];
}

interface CardInput {
  expenses: Expense[];
  uid: string;
  startDate: string;
  endDate: string;
  capCents: number | null;
}

export function cardView(id: TripCardId, { expenses, uid, startDate, endDate, capCents }: CardInput): TripCardView {
  const spent = expenses.reduce((s, e) => s + lensAmount(id, e, uid), 0);
  const limit = id === 'mine' ? tripLimitCents(capCents, startDate, endDate) : null;
  return {
    spent,
    limit,
    left: limit == null ? null : limit - spent,
    over: limit != null && spent > limit,
    used: limit == null ? 0 : ratio(spent, limit),
    categories: byCategory(cardExpenses(id, expenses, uid), id === 'mine' ? uid : undefined),
  };
}

/** One line on the back of a card: an amount of money, or a plain count. */
export interface CardFact {
  label: string;
  cents?: number;
  count?: number;
}

interface FactsInput extends CardInput {
  today: string;
  memberCount: number;
  /** What I'm owed (positive) or owe (negative) across the trip. */
  net: number;
}

export function cardFacts(id: TripCardId, input: FactsInput): CardFact[] {
  const { expenses, uid, startDate, endDate, today, memberCount, net } = input;
  const list = cardExpenses(id, expenses, uid);
  const view = cardView(id, input);
  const count: CardFact = { label: 'Expenses', count: list.length };
  const biggest: CardFact = { label: 'Biggest', cents: Math.max(0, ...list.map((e) => lensAmount(id, e, uid))) };
  if (id === 'crew') return [count, { label: 'Travelers', count: memberCount }, biggest, { label: 'Per person', cents: Math.round(view.spent / Math.max(1, memberCount)) }];
  if (id === 'paid') {
    const own = expenses.reduce((s, e) => s + shareOf(e, uid), 0);
    return [count, biggest, { label: 'Your own share', cents: own }, { label: net > 0 ? 'You’re owed' : net < 0 ? 'You owe' : 'Balance', cents: Math.abs(net) }];
  }
  // Deposits paid ahead aren't a day's spending, so the average leaves them out.
  const during = list.filter((e) => e.day && e.day >= startDate);
  const spendingDays = new Set(during.map((e) => e.day)).size;
  const duringCents = during.reduce((s, e) => s + lensAmount(id, e, uid), 0);
  const pace: CardFact =
    duringCents === 0 && view.spent > 0 ? { label: 'Paid ahead', cents: view.spent } : { label: 'Average a day', cents: Math.round(duringCents / Math.max(1, spendingDays)) };
  const facts = [count, pace, biggest];
  const daysLeft = diffDays(today > startDate ? today : startDate, endDate) + 1;
  if (view.left != null && view.left > 0 && daysLeft > 0) facts.push({ label: 'Left per day', cents: Math.floor(view.left / daysLeft) });
  return facts;
}

/** Where the trip is, in a few words, for the line under the total. */
export function tripClock(startDate: string, endDate: string, today: string): string {
  const until = diffDays(today, startDate);
  if (until === 1) return 'starts tomorrow';
  if (until > 1) return `starts in ${until} days`;
  const left = diffDays(today, endDate) + 1;
  if (left <= 0) return 'trip ended';
  return left === 1 ? 'last day' : `${left} days to go`;
}

/** Warn from this share of the limit. */
export const NEAR_LIMIT = 0.8;

/** Whether an expense just took me past 80 % of my limit, or past the limit. Quiet otherwise. */
export function limitAlert(beforeCents: number, afterCents: number, limit: number | null): 'near' | 'over' | null {
  if (limit == null || limit <= 0 || afterCents <= beforeCents) return null;
  if (afterCents > limit) return beforeCents > limit ? null : 'over';
  const near = limit * NEAR_LIMIT;
  return afterCents >= near && beforeCents < near ? 'near' : null;
}

/** The note after saving an expense that crossed the line. With amounts hidden it stays vague. */
export function limitAlertText(kind: 'near' | 'over', view: Pick<TripCardView, 'used' | 'left'>, hideAmounts: boolean): string {
  const left = formatCents(Math.abs(view.left ?? 0), { whole: true });
  if (kind === 'over') return hideAmounts ? 'Saved. You’re now over your limit.' : `Saved. You’re now ${left} over your limit.`;
  const percent = Math.round(view.used * 100);
  return hideAmounts ? `Saved. That’s ${percent}% of your limit.` : `Saved. That’s ${percent}% of your limit, with ${left} left.`;
}

/** Rotates the stack until `id` is in front, keeping the order of the others. */
export function bringToFront(order: TripCardId[], id: TripCardId): TripCardId[] {
  const i = order.indexOf(id);
  return i <= 0 ? order : [...order.slice(i), ...order.slice(0, i)];
}

export const SLIDER_STEP_CENTS = 500;
export const SLIDER_MAX_CENTS = 50_000;

export function sliderMaxFor(capCents: number | null): number {
  return Math.max(SLIDER_MAX_CENTS, Math.ceil(safeCents(capCents) / SLIDER_STEP_CENTS) * SLIDER_STEP_CENTS);
}

/** A slider position (0…1) as a daily cap, on whole steps from one step up to `max`. */
export function capFromSlider(fraction: number, max: number): number {
  const f = Number.isFinite(fraction) ? Math.min(1, Math.max(0, fraction)) : 0;
  return Math.max(SLIDER_STEP_CENTS, Math.round((f * max) / SLIDER_STEP_CENTS) * SLIDER_STEP_CENTS);
}
