import type { Expense, ExpenseLine, SplitMode } from '@/models';

/**
 * Expense splitting in integer cents (product spec §4.3). Every function guarantees that the
 * shares add up to EXACTLY the bill — no lost or invented pennies — using the largest-remainder
 * method, with ties broken by uid so every phone computes the same split.
 */

/** Equal split: base share each, the leftover cents go one at a time in uid order. */
export function splitEqual(amountCents: number, uids: string[]): Record<string, number> {
  const people = [...new Set(uids)].sort();
  if (people.length === 0) return {};
  const base = Math.floor(amountCents / people.length);
  let left = amountCents - base * people.length;
  const out: Record<string, number> = {};
  for (const u of people) {
    out[u] = base + (left > 0 ? 1 : 0);
    if (left > 0) left--;
  }
  return out;
}

/** Proportional split by weights (percentages, or line subtotals for tax/tip). */
export function splitByWeights(amountCents: number, weights: Record<string, number>): Record<string, number> {
  const entries = Object.entries(weights).filter(([, w]) => w > 0).sort(([a], [b]) => a.localeCompare(b));
  const total = entries.reduce((s, [, w]) => s + w, 0);
  if (entries.length === 0 || total <= 0) return {};
  const raw = entries.map(([u, w]) => {
    const exact = (amountCents * w) / total;
    return { u, floor: Math.floor(exact), frac: exact - Math.floor(exact) };
  });
  let left = amountCents - raw.reduce((s, r) => s + r.floor, 0);
  const order = [...raw].sort((a, b) => b.frac - a.frac || a.u.localeCompare(b.u));
  const bonus = new Set<string>();
  for (const r of order) {
    if (left <= 0) break;
    bonus.add(r.u);
    left--;
  }
  const out: Record<string, number> = {};
  for (const r of raw) out[r.u] = r.floor + (bonus.has(r.u) ? 1 : 0);
  return out;
}

export function splitPercent(amountCents: number, percents: Record<string, number>): Record<string, number> {
  return splitByWeights(amountCents, percents);
}

/**
 * Itemized: each line is shared equally by the people on it; whatever is left over
 * (tax, tip, service) is spread in proportion to each person's subtotal.
 */
export function splitItemized(amountCents: number, lines: ExpenseLine[]): Record<string, number> {
  const subtotal: Record<string, number> = {};
  for (const line of lines) {
    for (const [u, c] of Object.entries(splitEqual(line.cents, line.uids))) subtotal[u] = (subtotal[u] ?? 0) + c;
  }
  const linesTotal = lines.reduce((s, l) => s + l.cents, 0);
  const extra = amountCents - linesTotal;
  if (extra <= 0) return subtotal;
  const extraShares = splitByWeights(extra, subtotal);
  const out: Record<string, number> = { ...subtotal };
  for (const [u, c] of Object.entries(extraShares)) out[u] = (out[u] ?? 0) + c;
  return out;
}

export function computeSplit(
  mode: SplitMode,
  amountCents: number,
  opts: { participantUids: string[]; percents?: Record<string, number>; lines?: ExpenseLine[] },
): Record<string, number> {
  if (mode === 'percent') return splitPercent(amountCents, opts.percents ?? {});
  if (mode === 'itemized') return splitItemized(amountCents, opts.lines ?? []);
  return splitEqual(amountCents, opts.participantUids);
}

export function sumShares(shares: Record<string, number>): number {
  return Object.values(shares).reduce((s, c) => s + c, 0);
}

/** Adds a person to an open equal-split bill (the QR "join" flow) and recomputes shares. */
export function joinExpense(expense: Expense, uid: string, now: number): Expense {
  if (expense.participantUids.includes(uid)) return expense;
  const participantUids = [...expense.participantUids, uid];
  return {
    ...expense,
    participantUids,
    splitCents: splitEqual(expense.amountCents, participantUids),
    updatedAt: now,
  };
}
