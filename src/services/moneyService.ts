import type { BudgetCap, Category, SpendCategory, ComfortZone, Expense, ExpenseLine, Member, Payment, SplitMode, Trip } from '@/models';
import { paths } from '@/data/paths';
import { getStore, getSync, useDataStore } from '@/data/session';
import { emptyZone, publishTier, refreshZone, tierFor } from '@/logic/comfortZone';
import { isoFromEpoch } from '@/logic/dates';
import { decodeQr } from '@/logic/qrPayload';
import { computeSplit, joinExpense as addToSplit } from '@/logic/splitter';
import type { Transfer } from '@/logic/settleUp';
import { budgetCapService } from './budgetCapService';
import { ActionError, me } from './me';
import { newId, newJoinKey } from './ids';
import { Validator } from './validator';

/** Expenses, Settle Up payments, and the Quiet Budget comfort zone. */

export interface ExpenseDraft {
  description: string;
  emoji: string;
  amountCents: number;
  payerUid: string;
  splitMode: SplitMode;
  participantUids: string[];
  percents?: Record<string, number>;
  lines?: ExpenseLine[];
  category?: Category;
  spendCategory?: SpendCategory;
  /** Leave the bill open so others can scan in. */
  open: boolean;
}

export function validateExpense(trip: Trip, members: Member[], d: ExpenseDraft): string | null {
  const desc = Validator.sanitize(d.description);
  const basic = Validator.shortText(desc, 'Description');
  if (basic) return basic;
  if (!Number.isInteger(d.amountCents) || d.amountCents <= 0) return 'Amount must be greater than 0.';
  if (d.amountCents > 10_000_000) return 'That’s more than $100,000 — check the amount.';
  const payerErr = Validator.splitMembersAreTripMembers([d.payerUid], members);
  if (payerErr) return payerErr;
  if (d.splitMode === 'percent') {
    const p = Validator.percentSums(d.percents ?? {});
    if (p) return p;
  }
  if (d.splitMode === 'itemized') {
    const l = Validator.itemizedLines(d.lines ?? [], d.amountCents);
    if (l) return l;
  }
  if (d.splitMode === 'equal' && d.participantUids.length === 0) return 'Pick at least one person to split with.';
  const shares = computeSplit(d.splitMode, d.amountCents, d);
  return Validator.splitMembersAreTripMembers(Object.keys(shares), members) ?? Validator.splitSums(shares, d.amountCents);
}

export function addExpense(trip: Trip, members: Member[], d: ExpenseDraft, now = Date.now(), id?: string): Expense {
  const err = validateExpense(trip, members, d);
  if (err) throw new ActionError(err);
  const store = getStore();
  const existing = id ? store.get<Expense>(paths.doc(trip.id, 'expenses', id)) : undefined;
  const splitCents = computeSplit(d.splitMode, d.amountCents, d);
  const participantUids = d.splitMode === 'equal' ? [...new Set(d.participantUids)] : Object.keys(splitCents);
  const expense: Expense = {
    id: existing?.id ?? newId(),
    tripId: trip.id,
    description: Validator.sanitize(d.description),
    emoji: d.emoji || '💸',
    amountCents: d.amountCents,
    payerUid: d.payerUid,
    splitMode: d.splitMode,
    participantUids,
    percents: d.splitMode === 'percent' ? d.percents : undefined,
    lines: d.splitMode === 'itemized' ? d.lines : undefined,
    splitCents,
    category: d.category,
    spendCategory: d.spendCategory,
    day: existing?.day ?? isoFromEpoch(now),
    open: d.splitMode === 'equal' && d.open,
    joinKey: d.splitMode === 'equal' && d.open ? (existing?.joinKey ?? newJoinKey()) : null,
    createdAt: existing?.createdAt ?? now,
    updatedAt: Math.max(now, (existing?.updatedAt ?? 0) + 1),
  };
  store.set(paths.doc(trip.id, 'expenses', expense.id), expense);
  return expense;
}

export function deleteExpense(trip: Trip, e: Expense): void {
  const uid = me().uid;
  if (e.payerUid !== uid && trip.organizerUid !== uid) throw new ActionError('Only the payer (or the organizer) can delete this.');
  getStore().remove(paths.doc(trip.id, 'expenses', e.id));
}

export function closeExpense(trip: Trip, e: Expense): void {
  getStore().update<Expense>(paths.doc(trip.id, 'expenses', e.id), { open: false, joinKey: null });
}

/** Scanned a receipt QR: validate it and add me to the split. */
export function joinByQr(trip: Trip, raw: string, now = Date.now()): Expense {
  const decoded = decodeQr(raw, trip.id);
  if (!decoded.ok) throw new ActionError(decoded.error);
  const store = getStore();
  const e = store.get<Expense>(paths.doc(trip.id, 'expenses', decoded.payload.expenseId));
  if (!e) throw new ActionError('That bill isn’t on this phone yet. Wait for it to sync and scan again.');
  if (!e.open || e.joinKey !== decoded.payload.joinKey) throw new ActionError('This bill is closed or the code has expired.');
  const uid = me().uid;
  if (e.participantUids.includes(uid)) throw new ActionError('You’re already on this bill.');
  const next = addToSplit(e, uid, now);
  store.set(paths.doc(trip.id, 'expenses', e.id), next);
  return next;
}

export function recordPayment(trip: Trip, t: Transfer, now = Date.now()): Payment {
  const p: Payment = { id: newId(), tripId: trip.id, fromUid: t.fromUid, toUid: t.toUid, amountCents: t.amountCents, createdAt: now, updatedAt: now };
  getStore().set(paths.doc(trip.id, 'payments', p.id), p);
  return p;
}

export function undoPayment(trip: Trip, p: Payment): void {
  getStore().remove(paths.doc(trip.id, 'payments', p.id));
}

/* ───────────────────────────── Quiet Budget ───────────────────────────── */

/**
 * Saves my private cap on this device and folds ONLY its tier into the shared comfort zone.
 * The amount itself never leaves the phone.
 */
export async function setMyCap(trip: Trip, dailyCapCents: number, now = Date.now()): Promise<ComfortZone | null> {
  const err = Validator.budgetCap(dailyCapCents);
  if (err) throw new ActionError(err);
  const uid = me().uid;
  const previous = await budgetCapService.get(uid, trip.id);
  const tier = tierFor(dailyCapCents);
  const path = paths.comfort(trip.id);
  const apply = (zone: ComfortZone | null) => publishTier(zone ?? emptyZone(now), tier, previous?.publishedEpoch ?? 0, now);

  let next: ComfortZone | null = null;
  const sync = getSync();
  if (sync && useDataStore.getState().online) {
    try {
      next = await sync.transact<ComfortZone>(path, apply);
      if (next) getStore().applyRemote(path, next);
    } catch {
      next = null;
    }
  }
  if (!next) {
    next = apply(getStore().get<ComfortZone>(path) ?? null);
    if (next) getStore().set(path, next);
  }
  const zone = getStore().get<ComfortZone>(path);
  const cap: BudgetCap = { tripId: trip.id, dailyCapCents, publishedEpoch: zone?.epoch ?? 1, updatedAt: now };
  await budgetCapService.set(uid, cap);
  return zone ?? null;
}

export function getMyCap(tripId: string): Promise<BudgetCap | null> {
  return budgetCapService.get(me().uid, tripId);
}

/** Organizer: start a new round (after someone raised their budget). */
export function refreshComfortZone(trip: Trip): void {
  if (trip.organizerUid !== me().uid) throw new ActionError('Only the organizer can refresh the comfort zone.');
  const store = getStore();
  const zone = store.get<ComfortZone>(paths.comfort(trip.id)) ?? emptyZone(Date.now());
  store.set(paths.comfort(trip.id), refreshZone(zone, Date.now()));
}
