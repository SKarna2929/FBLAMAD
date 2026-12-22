import {
  bringToFront,
  capFromSlider,
  cardExpenses,
  cardFacts,
  cardView,
  lensAmount,
  limitAlert,
  limitAlertText,
  SLIDER_MAX_CENTS,
  sliderMaxFor,
  tripClock,
  tripLimitCents,
  TRIP_CARDS,
} from '@/logic/tripCards';
import type { Expense } from '@/models';
import { metals, stageFor } from '@/theme/metals';
import { contrast } from './helpers/contrast';

const expense = (over: Partial<Expense> = {}): Expense =>
  ({
    id: 'e1', tripId: 't', description: 'Dinner', emoji: '', spendCategory: 'food', amountCents: 9_000, payerUid: 'a',
    splitCents: { a: 3_000, b: 3_000, c: 3_000 }, day: '2027-06-11', open: false, createdAt: 1, updatedAt: 1, ...over,
  }) as Expense;

const trip = { startDate: '2027-06-10', endDate: '2027-06-14' };
const list = [
  expense(),
  expense({ id: 'e2', spendCategory: 'stay', amountCents: 20_000, payerUid: 'b', splitCents: { b: 10_000, a: 10_000 }, day: '2027-05-01' }),
  expense({ id: 'e3', spendCategory: 'transport', amountCents: 4_000, payerUid: 'b', splitCents: { b: 4_000 }, day: '2027-06-12' }),
];

describe('what each card counts', () => {
  test('my share, the crew’s total, and what I paid at the till', () => {
    expect(TRIP_CARDS.map((id) => lensAmount(id, list[0], 'a'))).toEqual([3_000, 9_000, 9_000]);
    expect(TRIP_CARDS.map((id) => lensAmount(id, list[1], 'a'))).toEqual([10_000, 20_000, 0]);
  });
  test('a card lists only the expenses it counts, so its rows add up to its total', () => {
    expect(cardExpenses('mine', list, 'a').map((e) => e.id)).toEqual(['e1', 'e2']);
    expect(cardExpenses('crew', list, 'a')).toHaveLength(3);
    expect(cardExpenses('paid', list, 'a').map((e) => e.id)).toEqual(['e1']);
    for (const id of TRIP_CARDS) {
      const v = cardView(id, { ...trip, expenses: list, uid: 'a', capCents: null });
      expect(v.categories.reduce((s, c) => s + c.cents, 0)).toBe(v.spent);
      expect(cardExpenses(id, list, 'a').reduce((s, e) => s + lensAmount(id, e, 'a'), 0)).toBe(v.spent);
    }
  });
});

describe('the trip limit', () => {
  test('is the private daily cap times the days of the trip', () => {
    expect(tripLimitCents(12_000, trip.startDate, trip.endDate)).toBe(60_000);
    expect(tripLimitCents(null, trip.startDate, trip.endDate)).toBeNull();
    expect(tripLimitCents(0, trip.startDate, trip.endDate)).toBeNull();
    expect(tripLimitCents(12_000, '2027-06-14', '2027-06-10')).toBeNull();
  });
  test('counts everything spent on the trip, deposits paid ahead included', () => {
    const v = cardView('mine', { ...trip, expenses: list, uid: 'a', capCents: 4_000 });
    expect(v).toMatchObject({ spent: 13_000, limit: 20_000, left: 7_000, over: false });
    expect(v.used).toBeCloseTo(0.65);
  });
  test('going over fills the bar and shows by how much', () => {
    const v = cardView('mine', { ...trip, expenses: list, uid: 'a', capCents: 500 });
    expect(v).toMatchObject({ limit: 2_500, left: -10_500, over: true, used: 1 });
  });
  test('only my card has a limit: the crew never sees one', () => {
    expect(cardView('crew', { ...trip, expenses: list, uid: 'a', capCents: 500 }).limit).toBeNull();
    expect(cardView('paid', { ...trip, expenses: list, uid: 'a', capCents: 500 }).limit).toBeNull();
  });
  test('an empty trip and corrupt amounts stay finite', () => {
    const bad = [expense({ amountCents: Number.NaN, splitCents: { a: Number.NaN } }), expense({ splitCents: undefined as unknown as Record<string, number> })];
    for (const expenses of [[], bad]) {
      for (const id of TRIP_CARDS) {
        const v = cardView(id, { ...trip, expenses, uid: 'a', capCents: 1_000 });
        expect([v.spent, v.used].every(Number.isFinite)).toBe(true);
      }
    }
  });
});

describe('limit alerts', () => {
  test('speak up once, when an expense crosses 80 % or the limit itself', () => {
    expect(limitAlert(5_000, 7_900, 10_000)).toBeNull();
    expect(limitAlert(5_000, 8_000, 10_000)).toBe('near');
    expect(limitAlert(8_500, 9_000, 10_000)).toBeNull();
    expect(limitAlert(8_500, 10_001, 10_000)).toBe('over');
    expect(limitAlert(5_000, 12_000, 10_000)).toBe('over');
    expect(limitAlert(11_000, 12_000, 10_000)).toBeNull();
    expect(limitAlert(9_000, 6_000, 10_000)).toBeNull();
    expect(limitAlert(0, 5_000, null)).toBeNull();
  });
});

describe('the back of each card', () => {
  const input = { ...trip, expenses: list, uid: 'a', capCents: 4_000, today: '2027-06-13', memberCount: 3, net: -4_000 };
  const facts = (id: (typeof TRIP_CARDS)[number], over = {}) => Object.fromEntries(cardFacts(id, { ...input, ...over }).map((f) => [f.label, f.cents ?? f.count]));
  test('mine: how it is going, and what is left for each day still to come', () => {
    // 3,000 on one trip day; 7,000 left over the 13th and 14th.
    expect(facts('mine')).toEqual({ Expenses: 2, 'Average a day': 3_000, Biggest: 10_000, 'Left per day': 3_500 });
  });
  test('mine: before the trip, what was paid ahead stands in for a daily average', () => {
    expect(facts('mine', { expenses: [list[1]] })).toMatchObject({ 'Paid ahead': 10_000 });
    expect(facts('mine', { expenses: [list[1]] })).not.toHaveProperty('Average a day');
  });
  test('mine: no "left per day" without a limit, over it, or after the trip', () => {
    for (const over of [{ capCents: null }, { capCents: 500 }, { today: '2027-07-01' }]) expect(facts('mine', over)).not.toHaveProperty('Left per day');
  });
  test('crew: per person', () => {
    expect(facts('crew')).toEqual({ Expenses: 3, Travelers: 3, Biggest: 20_000, 'Per person': 11_000 });
    expect(facts('crew', { memberCount: 0 })['Per person']).toBe(33_000);
  });
  test('paid: where that leaves me', () => {
    expect(facts('paid')).toEqual({ Expenses: 1, Biggest: 9_000, 'Your own share': 13_000, 'You owe': 4_000 });
    expect(facts('paid', { net: 2_500 })).toMatchObject({ 'You’re owed': 2_500 });
    expect(facts('paid', { net: 0 })).toMatchObject({ Balance: 0 });
  });
  test('nothing spent: zeros, never NaN', () => {
    for (const id of TRIP_CARDS) for (const f of cardFacts(id, { ...input, expenses: [] })) expect(Number.isFinite(f.cents ?? f.count)).toBe(true);
  });
});

describe('alert wording', () => {
  const at = (capCents: number) => cardView('mine', { ...trip, expenses: list, uid: 'a', capCents });
  test('says where that leaves you', () => {
    expect(limitAlertText('near', at(3_000), false)).toBe('Saved. That’s 87% of your limit, with $20 left.');
    expect(limitAlertText('over', at(500), false)).toBe('Saved. You’re now $105 over your limit.');
  });
  test('never prints an amount while amounts are hidden', () => {
    for (const kind of ['near', 'over'] as const) expect(limitAlertText(kind, at(500), true)).not.toContain('$');
  });
});

describe('trip clock', () => {
  test.each([
    ['2027-06-01', 'starts in 9 days'],
    ['2027-06-09', 'starts tomorrow'],
    ['2027-06-10', '5 days to go'],
    ['2027-06-13', '2 days to go'],
    ['2027-06-14', 'last day'],
    ['2027-06-15', 'trip ended'],
  ])('%s → %s', (today, text) => expect(tripClock(trip.startDate, trip.endDate, today)).toBe(text));
});

describe('the stack', () => {
  test('rotates to the card asked for, and wraps around', () => {
    expect(bringToFront(['mine', 'crew', 'paid'], 'crew')).toEqual(['crew', 'paid', 'mine']);
    expect(bringToFront(['mine', 'crew', 'paid'], 'paid')).toEqual(['paid', 'mine', 'crew']);
    expect(bringToFront(['mine', 'crew', 'paid'], 'mine')).toEqual(['mine', 'crew', 'paid']);
  });
});

describe('the limit slider', () => {
  test('stops on whole $5 steps and never leaves its ends', () => {
    expect(capFromSlider(0, SLIDER_MAX_CENTS)).toBe(500);
    expect(capFromSlider(1, SLIDER_MAX_CENTS)).toBe(SLIDER_MAX_CENTS);
    expect(capFromSlider(-3, SLIDER_MAX_CENTS)).toBe(500);
    expect(capFromSlider(9, SLIDER_MAX_CENTS)).toBe(SLIDER_MAX_CENTS);
    expect(capFromSlider(Number.NaN, SLIDER_MAX_CENTS)).toBe(500);
    for (let f = 0; f <= 1; f += 0.037) expect(capFromSlider(f, SLIDER_MAX_CENTS) % 500).toBe(0);
  });
  test('stretches to fit a bigger cap set earlier, so opening the sheet never lowers it', () => {
    expect(sliderMaxFor(null)).toBe(SLIDER_MAX_CENTS);
    expect(sliderMaxFor(12_000)).toBe(SLIDER_MAX_CENTS);
    expect(sliderMaxFor(120_000)).toBe(120_000);
  });
});

describe('card finishes', () => {
  test.each([['light', false], ['dark', true]])('the %s stage: every text on it reads at 4.5:1', (_n, isDark) => {
    const stage = stageFor(isDark as boolean);
    for (const bg of stage.fill) for (const fg of [stage.ink, stage.subtle]) expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });
  test.each(Object.entries(metals))('%s: lettering reads at 4.5:1 on every part of the metal', (_name, m) => {
    for (const stop of m.stops) expect(contrast(m.ink, stop)).toBeGreaterThanOrEqual(4.5);
  });
});
