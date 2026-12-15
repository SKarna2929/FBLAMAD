import type { Expense, Payment, SpendCategory } from '@/models';
import { netBalances } from './settleUp';

/**
 * Budgeting analytics (pure): where the money went, day by day and by category, and what it
 * means for me — my share, what I've paid, and what I'm owed / owe.
 */

export interface SpendCategoryInfo {
  label: string;
  emoji: string;
  /** Chart colour: earthy, distinct, and ≥ 3:1 on the paper canvas, white cards and the dark canvas. */
  color: string;
}

export const SPEND_CATEGORIES: Record<SpendCategory, SpendCategoryInfo> = {
  food: { label: 'Food & drink', emoji: '🍽️', color: '#B7782F' },
  stay: { label: 'Stay', emoji: '🏨', color: '#7A5A38' },
  transport: { label: 'Transport', emoji: '🚕', color: '#4F7484' },
  activities: { label: 'Activities', emoji: '🎟️', color: '#5F7D43' },
  shopping: { label: 'Shopping', emoji: '🛍️', color: '#A9583D' },
  other: { label: 'Other', emoji: '💸', color: '#8E8476' },
};

export const SPEND_ORDER: SpendCategory[] = ['food', 'stay', 'transport', 'activities', 'shopping', 'other'];

const EMOJI_HINTS: [RegExp, SpendCategory][] = [
  [/🏨|🏡|🏠|🛏/u, 'stay'],
  [/🚕|🚗|⛴|🚆|🚇|✈|⛽|🚌|🛵/u, 'transport'],
  [/🍽|🍜|🍢|🍵|☕|🦐|🍝|🍕|🍣|🍔|🍹|🍷|🍺|🥐|🍦|🍨|🍲/u, 'food'],
  [/🛍|🎁|🛒/u, 'shopping'],
  [/🎟|🛥|🍋|🎈|🎭|🤿|🏄|🚲|🎢|🏊/u, 'activities'],
];

const WORD_HINTS: [RegExp, SpendCategory][] = [
  [/\b(hotel|hostel|airbnb|villa|deposit|stay|room|machiya|lodg)/i, 'stay'],
  [/\b(taxi|uber|lyft|ferry|train|bus|metro|flight|fuel|gas|transfer|parking|rental car)/i, 'transport'],
  [/\b(dinner|lunch|breakfast|brunch|snack|café|cafe|coffee|ramen|food|restaurant|drinks|bar|gelato|market)/i, 'food'],
  [/\b(souvenir|gift|shop|groceries|pharmacy)/i, 'shopping'],
  [/\b(ticket|tour|tickets|museum|class|boat|tasting|entry|pass|show)/i, 'activities'],
];

/** The expense's category, or a best guess from its emoji / description for older expenses. */
export function categorize(e: Pick<Expense, 'spendCategory' | 'emoji' | 'description'>): SpendCategory {
  // Only trust a stored category we still know (older or corrupt records fall through to a guess).
  if (e.spendCategory && e.spendCategory in SPEND_CATEGORIES) return e.spendCategory;
  for (const [re, c] of EMOJI_HINTS) if (re.test(e.emoji ?? '')) return c;
  for (const [re, c] of WORD_HINTS) if (re.test(e.description ?? '')) return c;
  return 'other';
}

/**
 * A money amount that is always safe to add up and draw: a whole, non-negative number of cents.
 * Anything else (undefined, NaN, Infinity, a negative, text from a corrupt record) counts as 0, so
 * one bad expense can never turn a total into NaN or reach a chart as an impossible size.
 */
export function safeCents(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
}

/** A traveler's share of an expense, tolerating expenses saved without a split table. */
export function shareOf(e: Pick<Expense, 'splitCents'>, uid: string): number {
  return safeCents(e.splitCents?.[uid]);
}

/** `part / whole` as a 0…1 ratio; 0 when there is nothing to divide by. */
export function ratio(part: number, whole: number): number {
  if (!Number.isFinite(part) || !Number.isFinite(whole) || whole <= 0) return 0;
  return Math.min(1, Math.max(0, part / whole));
}

export interface CategoryTotal {
  category: SpendCategory;
  cents: number;
  share: number;
}

/** Totals per category. With `uid`, counts only that traveler's shares (their personal spend). */
export function byCategory(expenses: Expense[], uid?: string): CategoryTotal[] {
  const sums = new Map<SpendCategory, number>();
  for (const e of expenses) {
    const c = categorize(e);
    const amount = uid ? shareOf(e, uid) : safeCents(e.amountCents);
    if (amount > 0) sums.set(c, (sums.get(c) ?? 0) + amount);
  }
  const total = [...sums.values()].reduce((s, v) => s + v, 0);
  return SPEND_ORDER.filter((c) => sums.has(c)).map((c) => ({ category: c, cents: sums.get(c)!, share: ratio(sums.get(c)!, total) }));
}

/** My share per calendar day (for the spending bar chart). */
export function byDay(expenses: Expense[], uid: string, days: string[]): { day: string; cents: number }[] {
  const map = new Map(days.map((d) => [d, 0]));
  for (const e of expenses) {
    if (!e.day || !map.has(e.day)) continue;
    map.set(e.day, (map.get(e.day) ?? 0) + shareOf(e, uid));
  }
  return days.map((day) => ({ day, cents: map.get(day) ?? 0 }));
}

export interface MoneySummary {
  /** Everything the group spent. */
  groupTotal: number;
  /** What my share of everything comes to (my real spend). */
  myShare: number;
  /** What I actually paid out at the till. */
  iPaid: number;
  /** Positive = the group owes me; negative = I owe the group (after recorded payments). */
  net: number;
}

export function summarize(expenses: Expense[], payments: Payment[], memberUids: string[], uid: string): MoneySummary {
  const net = netBalances(expenses, payments, memberUids)[uid] ?? 0;
  return {
    groupTotal: expenses.reduce((s, e) => s + safeCents(e.amountCents), 0),
    myShare: expenses.reduce((s, e) => s + shareOf(e, uid), 0),
    iPaid: expenses.filter((e) => e.payerUid === uid).reduce((s, e) => s + safeCents(e.amountCents), 0),
    net: Number.isFinite(net) ? net : 0,
  };
}

/** Expenses grouped by day, newest day first (Wallet-style transaction list). */
export function groupByDay(expenses: Expense[]): { day: string; items: Expense[]; total: number }[] {
  const map = new Map<string, Expense[]>();
  for (const e of expenses) {
    const d = e.day ?? 'undated';
    const list = map.get(d) ?? [];
    list.push(e);
    map.set(d, list);
  }
  return [...map.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([day, items]) => ({ day, items: items.sort((a, b) => b.createdAt - a.createdAt), total: items.reduce((s, e) => s + safeCents(e.amountCents), 0) }));
}

/* ───────────────────────────── Chart geometry ───────────────────────────── */

export interface BarGeometry {
  key: string;
  /** Bar height as a fraction of the chart height, 0…1. Never NaN. */
  fraction: number;
  over: boolean;
}

/**
 * Sizes for the daily bar chart. Pure and total: any input (no bars, all zeros, a missing or
 * zero limit, corrupt values) produces finite 0…1 fractions, so the chart can't receive a NaN.
 */
export function barChartGeometry(bars: { key: string; value: number }[], limit: number | null, exempt: string[] = []): { bars: BarGeometry[]; limitFraction: number | null } {
  const cap = limit != null && Number.isFinite(limit) && limit > 0 ? limit : null;
  const values = bars.map((b) => safeCents(b.value));
  const top = Math.max(1, cap ?? 0, ...values) * 1.12;
  return {
    bars: bars.map((b, i) => ({ key: b.key, fraction: ratio(values[i], top), over: cap != null && values[i] > cap && !exempt.includes(b.key) })),
    limitFraction: cap != null ? ratio(cap, top) : null,
  };
}

export interface ArcGeometry {
  key: string;
  /** Visible length of this slice along the circle. */
  length: number;
  /** Where the slice starts along the circle. */
  offset: number;
}

/** Arc lengths for the category donut. Slices with no value are dropped; an empty chart is []. */
export function donutGeometry(slices: { key: string; value: number }[], circumference: number, gap = 2.5): ArcGeometry[] {
  if (!Number.isFinite(circumference) || circumference <= 0) return [];
  const live = slices.map((x) => ({ key: x.key, value: safeCents(x.value) })).filter((x) => x.value > 0);
  const total = live.reduce((sum, x) => sum + x.value, 0);
  if (total <= 0) return [];
  const spacing = live.length > 1 ? gap : 0;
  let offset = 0;
  return live.map((x) => {
    const span = ratio(x.value, total) * circumference;
    const arc = { key: x.key, length: Math.max(0, span - spacing), offset };
    offset += span;
    return arc;
  });
}
