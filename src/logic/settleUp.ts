import type { Expense, Payment } from '@/models';

/**
 * Settle Up (product spec §4.3).
 *
 *   net[uid] = Σ paid − Σ owed − Σ payments sent + Σ payments received     (Σ net is always 0)
 *
 * Then a greedy match: biggest creditor with biggest debtor, repeatedly. Each step clears at
 * least one person, so it always finishes in AT MOST N−1 payments. It is deliberately NOT
 * advertised as the "fewest" payments: the true minimum is NP-hard (it contains subset-sum).
 */

export interface Transfer {
  fromUid: string;
  toUid: string;
  amountCents: number;
}

/** An expense the balance maths can trust: a finite amount, a payer, and a split table of finite numbers. */
export function isSoundExpense(e: Expense): boolean {
  return (
    Number.isFinite(e.amountCents) &&
    typeof e.payerUid === 'string' &&
    e.payerUid.length > 0 &&
    e.splitCents != null &&
    typeof e.splitCents === 'object' &&
    Object.values(e.splitCents).every((c) => Number.isFinite(c))
  );
}

export function netBalances(expenses: Expense[], payments: Payment[], memberUids: string[]): Record<string, number> {
  const net: Record<string, number> = {};
  for (const u of memberUids) net[u] = 0;
  for (const e of expenses) {
    // A malformed record (no split table, a non-number amount) is left out on BOTH sides, so the
    // balances still add up to zero and one bad expense can't break the whole screen.
    if (!isSoundExpense(e)) continue;
    net[e.payerUid] = (net[e.payerUid] ?? 0) + e.amountCents;
    for (const [u, c] of Object.entries(e.splitCents)) net[u] = (net[u] ?? 0) - c;
  }
  for (const p of payments) {
    if (!Number.isFinite(p.amountCents) || !p.fromUid || !p.toUid) continue;
    net[p.fromUid] = (net[p.fromUid] ?? 0) + p.amountCents;
    net[p.toUid] = (net[p.toUid] ?? 0) - p.amountCents;
  }
  return net;
}

export function settleUp(net: Record<string, number>): Transfer[] {
  const creditors = Object.entries(net)
    .filter(([, c]) => c > 0)
    .map(([u, c]) => ({ u, c }));
  const debtors = Object.entries(net)
    .filter(([, c]) => c < 0)
    .map(([u, c]) => ({ u, c: -c }));
  const byAmount = (a: { u: string; c: number }, b: { u: string; c: number }) => b.c - a.c || a.u.localeCompare(b.u);
  const transfers: Transfer[] = [];

  while (creditors.length > 0 && debtors.length > 0) {
    creditors.sort(byAmount);
    debtors.sort(byAmount);
    const cr = creditors[0];
    const db = debtors[0];
    const t = Math.min(cr.c, db.c);
    transfers.push({ fromUid: db.u, toUid: cr.u, amountCents: t });
    cr.c -= t;
    db.c -= t;
    if (cr.c === 0) creditors.shift();
    if (db.c === 0) debtors.shift();
  }
  return transfers;
}

export function totalSpent(expenses: Expense[]): number {
  return expenses.reduce((s, e) => s + e.amountCents, 0);
}

/** What one traveler's share of everything has been (their personal spend). */
export function myShare(expenses: Expense[], uid: string): number {
  return expenses.reduce((s, e) => s + (e.splitCents[uid] ?? 0), 0);
}
