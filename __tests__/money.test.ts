import { computeSplit, joinExpense, splitEqual, splitItemized, splitPercent, sumShares } from '../src/logic/splitter';
import { netBalances, settleUp } from '../src/logic/settleUp';
import { describeZone, emptyZone, headroomCents, publishTier, refreshZone, stretchLevel, tierFor } from '../src/logic/comfortZone';
import { decodeQr, encodeQr } from '../src/logic/qrPayload';
import { formatCents } from '../src/logic/money';
import { Validator } from '../src/services/validator';
import type { Payment } from '../src/models';
import { expense } from './factories';

describe('splitter', () => {
  test('equal splits always sum to the bill, for 1–9 people and awkward amounts', () => {
    for (let n = 1; n <= 9; n++) {
      const uids = Array.from({ length: n }, (_, i) => `u${i}`);
      for (const amount of [1, 99, 100, 1001, 3333, 12_345, 99_999]) {
        const s = splitEqual(amount, uids);
        expect(sumShares(s)).toBe(amount);
        const values = Object.values(s);
        expect(Math.max(...values) - Math.min(...values)).toBeLessThanOrEqual(1);
      }
    }
  });
  test('leftover cents go deterministically in uid order', () => {
    expect(splitEqual(100, ['c', 'a', 'b'])).toEqual({ a: 34, b: 33, c: 33 });
  });
  test('percent split uses largest remainder', () => {
    const s = splitPercent(1_000, { a: 33, b: 33, c: 34 });
    expect(sumShares(s)).toBe(1_000);
    expect(s).toEqual({ a: 330, b: 330, c: 340 });
    expect(sumShares(splitPercent(101, { a: 50, b: 50 }))).toBe(101);
  });
  test('itemized: lines shared equally, tax/tip proportional to subtotal', () => {
    const s = splitItemized(1_200, [
      { label: 'Pizza', cents: 600, uids: ['a', 'b'] },
      { label: 'Wine', cents: 400, uids: ['a'] },
    ]);
    // subtotals a=700, b=300; 200 extra split 70/30
    expect(s).toEqual({ a: 840, b: 360 });
    expect(sumShares(s)).toBe(1_200);
  });
  test('computeSplit dispatches by mode', () => {
    expect(computeSplit('equal', 90, { participantUids: ['a', 'b', 'c'] })).toEqual({ a: 30, b: 30, c: 30 });
  });
  test('joining an open bill re-splits it among everyone', () => {
    const e = expense('matcha', 5_400, 'a', ['a'], { open: true });
    const joined = joinExpense(e, 'b', 9);
    expect(joined.splitCents).toEqual({ a: 2_700, b: 2_700 });
    expect(joinExpense(joined, 'b', 10)).toBe(joined);
  });
  test('split validators', () => {
    expect(Validator.splitSums({ a: 50, b: 48 }, 100)).toBe('Shares add up to $0.98, bill is $1.00.');
    expect(Validator.splitSums({ a: 50, b: 50 }, 100)).toBeNull();
    expect(Validator.percentSums({ a: 50, b: 40 })).toBe('Percentages add up to 90%, need 100%.');
    expect(Validator.itemizedLines([{ label: 'Pizza', cents: 2_000, uids: [] }], 3_000)).toMatch(/Pick who shared/);
    expect(Validator.itemizedLines([{ label: 'Pizza', cents: 4_000, uids: ['a'] }], 3_000)).toMatch(/more than/);
    expect(Validator.splitMembersAreTripMembers(['a', 'j'], [{ uid: 'a', displayName: 'A', status: 'active' }, { uid: 'j', displayName: 'Jordan', status: 'left' }])).toBe(
      'Jordan is no longer on this trip.',
    );
  });
});

describe('settle up', () => {
  const pay = (fromUid: string, toUid: string, amountCents: number): Payment => ({ id: `${fromUid}${toUid}`, tripId: 't', fromUid, toUid, amountCents, createdAt: 0, updatedAt: 0 });

  test('net balances always sum to zero', () => {
    const expenses = [expense('1', 9_000, 'a', ['a', 'b', 'c']), expense('2', 3_001, 'b', ['a', 'b', 'c', 'd'])];
    const net = netBalances(expenses, [], ['a', 'b', 'c', 'd']);
    expect(Object.values(net).reduce((s, v) => s + v, 0)).toBe(0);
  });
  test('at most N−1 transfers that clear every balance', () => {
    const members = ['a', 'b', 'c', 'd', 'e'];
    const expenses = [
      expense('1', 10_000, 'a', members),
      expense('2', 2_500, 'b', ['b', 'c']),
      expense('3', 7_777, 'c', members),
      expense('4', 1_234, 'e', ['a', 'e']),
    ];
    const net = netBalances(expenses, [], members);
    const transfers = settleUp(net);
    expect(transfers.length).toBeLessThanOrEqual(members.length - 1);
    const after = { ...net };
    for (const t of transfers) {
      after[t.fromUid] += t.amountCents;
      after[t.toUid] -= t.amountCents;
    }
    expect(Object.values(after).every((v) => v === 0)).toBe(true);
  });
  test('deterministic and payments reduce what is owed', () => {
    const e = [expense('1', 3_000, 'a', ['a', 'b', 'c'])];
    expect(settleUp(netBalances(e, [], ['a', 'b', 'c']))).toEqual(settleUp(netBalances(e, [], ['a', 'b', 'c'])));
    expect(settleUp(netBalances(e, [pay('b', 'a', 1_000)], ['a', 'b', 'c']))).toEqual([{ fromUid: 'c', toUid: 'a', amountCents: 1_000 }]);
  });
  test('everyone even → nothing to pay', () => {
    expect(settleUp(netBalances([expense('1', 100, 'a', ['a'])], [], ['a']))).toEqual([]);
  });
});

describe('quiet budget comfort zone', () => {
  test('tier boundaries', () => {
    expect(tierFor(0)).toBe(1);
    expect(tierFor(5_000)).toBe(1);
    expect(tierFor(5_001)).toBe(2);
    expect(tierFor(10_000)).toBe(2);
    expect(tierFor(20_000)).toBe(3);
    expect(tierFor(20_001)).toBe(4);
  });
  test('the spec demo: $80 and $200 caps → "$$ · up to $100/day · 2 of 2"', () => {
    let z = emptyZone(0);
    z = publishTier(z, tierFor(8_000), 0, 1)!;
    z = publishTier(z, tierFor(20_000), 0, 2)!;
    expect(z.minTier).toBe(2);
    expect(describeZone(z, 2)).toBe('$$ · up to $100/day · 2 of 2 set a budget');
  });
  test('the shared document never holds an amount or a uid', () => {
    const z = publishTier(emptyZone(0), 3, 0, 1)!;
    expect(Object.keys(z).sort()).toEqual(['epoch', 'id', 'minTier', 'publishedCount', 'updatedAt']);
  });
  test('counted once per epoch; lowering still lowers the minimum; refresh starts over', () => {
    let z = publishTier(emptyZone(0), 3, 0, 1)!;
    expect(publishTier(z, 3, z.epoch, 2)).toBeNull();
    z = publishTier(z, 1, z.epoch, 3)!;
    expect(z.publishedCount).toBe(1);
    expect(z.minTier).toBe(1);
    z = refreshZone(z, 4);
    expect(z).toMatchObject({ minTier: 4, epoch: 2, publishedCount: 0 });
  });
  test('stretch flags: zone for the group, your cap only for you', () => {
    const z = { ...emptyZone(0), minTier: 2 as const, publishedCount: 3 };
    expect(stretchLevel(9_000, z)).toBe('fits');
    expect(stretchLevel(12_000, z)).toBe('stretches');
    expect(stretchLevel(9_000, z, 8_000)).toBe('overYourCap');
    expect(headroomCents(9_000, z)).toBe(1_000);
    expect(stretchLevel(99_999, emptyZone(0))).toBe('fits');
  });
  test('budget cap validator', () => {
    expect(Validator.budgetCap(0)).toBeNull();
    expect(Validator.budgetCap(-1)).toMatch(/\$0 or more/);
    expect(Validator.budgetCap(600_000)).toMatch(/at most/);
  });
});

describe('receipt QR payload', () => {
  test('round-trips', () => {
    const raw = encodeQr({ tripId: 'trip1', expenseId: 'exp1', joinKey: 'k3y' });
    expect(raw.length).toBeLessThan(200);
    expect(decodeQr(raw, 'trip1')).toEqual({ ok: true, payload: { tripId: 'trip1', expenseId: 'exp1', joinKey: 'k3y' } });
  });
  test('rejects foreign trips, other apps and tampering', () => {
    expect(decodeQr(encodeQr({ tripId: 'other', expenseId: 'e', joinKey: 'k' }), 'trip1')).toEqual({ ok: false, error: 'This receipt belongs to a different trip.' });
    expect(decodeQr('https://evil.example').ok).toBe(false);
    expect(decodeQr('twg:1:t:e:k<script>').ok).toBe(false);
    expect(decodeQr('twg:9:t:e:k').ok).toBe(false);
  });
});

describe('money display', () => {
  test('formats cents without float drift', () => {
    expect(formatCents(123_456)).toBe('$1,234.56');
    expect(formatCents(5_000, { whole: true })).toBe('$50');
    expect(formatCents(-250)).toBe('−$2.50');
  });
});
