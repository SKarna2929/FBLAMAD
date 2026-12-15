import { barChartGeometry, byCategory, byDay, categorize, donutGeometry, groupByDay, ratio, safeCents, shareOf, summarize } from '../src/logic/spending';
import { netBalances, settleUp } from '../src/logic/settleUp';
import type { Expense } from '../src/models';

/**
 * The Budget tab must survive any data: an empty trip, zero totals, and corrupt records. These
 * tests feed the money maths the worst inputs we can think of and require finite, sane output —
 * the charts are drawn straight from these numbers.
 */

const expense = (over: Partial<Expense> = {}): Expense =>
  ({
    id: 'e1',
    tripId: 't',
    description: 'Dinner',
    emoji: '🍝',
    amountCents: 4_000,
    payerUid: 'a',
    splitCents: { a: 2_000, b: 2_000 },
    day: '2026-11-16',
    open: false,
    createdAt: 1,
    updatedAt: 1,
    ...over,
  }) as Expense;

const corrupt = [
  expense({ id: 'nan', amountCents: Number.NaN, splitCents: { a: Number.NaN } }),
  expense({ id: 'inf', amountCents: Number.POSITIVE_INFINITY, splitCents: { a: Number.POSITIVE_INFINITY } }),
  expense({ id: 'neg', amountCents: -500, splitCents: { a: -500 } }),
  expense({ id: 'nosplit', splitCents: undefined as unknown as Record<string, number> }),
  expense({ id: 'text', amountCents: '12' as unknown as number, splitCents: {}, spendCategory: 'yachts' as unknown as Expense['spendCategory'] }),
];

const allFinite = (values: number[]) => values.every((v) => Number.isFinite(v));

describe('safe money maths', () => {
  test('safeCents turns anything that is not a positive finite number into 0', () => {
    expect(safeCents(1234)).toBe(1234);
    expect(safeCents(12.6)).toBe(13);
    for (const bad of [undefined, null, Number.NaN, Number.POSITIVE_INFINITY, -1, '12', {}, []]) expect(safeCents(bad)).toBe(0);
  });
  test('ratio never divides by zero and stays inside 0…1', () => {
    expect(ratio(1, 4)).toBe(0.25);
    expect(ratio(5, 0)).toBe(0);
    expect(ratio(0, 0)).toBe(0);
    expect(ratio(9, 3)).toBe(1);
    expect(ratio(Number.NaN, 3)).toBe(0);
    expect(ratio(3, Number.POSITIVE_INFINITY)).toBe(0);
  });
  test('a share is 0 when the expense has no split table', () => {
    expect(shareOf(expense(), 'a')).toBe(2_000);
    expect(shareOf(expense({ splitCents: undefined as unknown as Record<string, number> }), 'a')).toBe(0);
    expect(shareOf(expense(), 'stranger')).toBe(0);
  });
});

describe('budget analytics with no data', () => {
  test('an empty trip produces zeros, not NaN', () => {
    const s = summarize([], [], ['a', 'b'], 'a');
    expect(s).toEqual({ groupTotal: 0, myShare: 0, iPaid: 0, net: 0 });
    expect(byCategory([], 'a')).toEqual([]);
    expect(byDay([], 'a', ['2026-11-16'])).toEqual([{ day: '2026-11-16', cents: 0 }]);
    expect(groupByDay([])).toEqual([]);
  });
  test('a trip with nobody on it still summarizes', () => {
    expect(allFinite(Object.values(summarize([expense()], [], [], 'ghost')))).toBe(true);
  });
});

describe('budget analytics with corrupt records', () => {
  const all = [expense(), ...corrupt];
  test('totals ignore the corrupt amounts and stay finite', () => {
    const s = summarize(all, [], ['a', 'b'], 'a');
    expect(s.groupTotal).toBe(4_000 + 4_000); // the good dinner + the "nosplit" dinner (its amount is fine)
    expect(s.myShare).toBe(2_000);
    expect(Number.isFinite(s.iPaid)).toBe(true);
    expect(Number.isFinite(s.net)).toBe(true);
  });
  test('balances skip malformed expenses on both sides and still add up to zero', () => {
    const net = netBalances(all, [], ['a', 'b']);
    expect(net).toEqual({ a: 2_000, b: -2_000 });
    expect(Object.values(net).reduce((sum, v) => sum + v, 0)).toBe(0);
    expect(settleUp(net)).toEqual([{ fromUid: 'b', toUid: 'a', amountCents: 2_000 }]);
  });
  test('category shares add up to 1 and are finite', () => {
    const rows = byCategory(all);
    expect(allFinite(rows.flatMap((r) => [r.cents, r.share]))).toBe(true);
    expect(rows.reduce((sum, r) => sum + r.share, 0)).toBeCloseTo(1);
  });
  test('an unknown stored category falls back to a guess instead of undefined', () => {
    expect(categorize(corrupt[4])).toBe('food');
    expect(categorize({ spendCategory: undefined, emoji: undefined as unknown as string, description: undefined as unknown as string })).toBe('other');
  });
  test('per-day and grouped totals are finite', () => {
    expect(allFinite(byDay(all, 'a', ['2026-11-16']).map((d) => d.cents))).toBe(true);
    expect(allFinite(groupByDay(all).map((g) => g.total))).toBe(true);
  });
});

describe('chart geometry can never hand the screen a NaN', () => {
  test('bar chart: no bars, all zeros, no limit, zero limit', () => {
    expect(barChartGeometry([], null)).toEqual({ bars: [], limitFraction: null });
    const zeros = barChartGeometry([{ key: 'a', value: 0 }, { key: 'b', value: 0 }], null);
    expect(zeros.bars.map((b) => b.fraction)).toEqual([0, 0]);
    expect(barChartGeometry([{ key: 'a', value: 500 }], 0).limitFraction).toBeNull();
    expect(barChartGeometry([{ key: 'a', value: 500 }], Number.NaN).limitFraction).toBeNull();
    expect(barChartGeometry([{ key: 'a', value: 500 }], Number.POSITIVE_INFINITY).limitFraction).toBeNull();
  });
  test('bar chart: fractions stay inside 0…1 and flag days over the limit', () => {
    const g = barChartGeometry([{ key: 'before', value: 90_000 }, { key: 'mon', value: 4_000 }, { key: 'tue', value: 12_000 }, { key: 'bad', value: Number.NaN }], 10_000, ['before']);
    expect(g.bars.every((b) => b.fraction >= 0 && b.fraction <= 1)).toBe(true);
    expect(g.bars.map((b) => b.over)).toEqual([false, false, true, false]);
    expect(g.limitFraction).toBeGreaterThan(0);
    expect(g.limitFraction).toBeLessThan(1);
  });
  test('donut: empty, zero-total and corrupt slices draw nothing instead of dividing by zero', () => {
    expect(donutGeometry([], 400)).toEqual([]);
    expect(donutGeometry([{ key: 'a', value: 0 }], 400)).toEqual([]);
    expect(donutGeometry([{ key: 'a', value: Number.NaN }], 400)).toEqual([]);
    expect(donutGeometry([{ key: 'a', value: 10 }], Number.NaN)).toEqual([]);
    expect(donutGeometry([{ key: 'a', value: 10 }], 0)).toEqual([]);
  });
  test('donut: arcs are finite, ordered, and fill the circle', () => {
    const arcs = donutGeometry([{ key: 'food', value: 3_000 }, { key: 'stay', value: 1_000 }, { key: 'none', value: 0 }], 400, 2);
    expect(arcs.map((a) => a.key)).toEqual(['food', 'stay']);
    expect(allFinite(arcs.flatMap((a) => [a.length, a.offset]))).toBe(true);
    expect(arcs[0].offset).toBe(0);
    expect(arcs[1].offset).toBeCloseTo(300);
    expect(arcs[0].length + arcs[1].length).toBeCloseTo(400 - 4);
    // A single slice is a full, unbroken ring.
    expect(donutGeometry([{ key: 'only', value: 5 }], 400)[0].length).toBe(400);
  });
});
