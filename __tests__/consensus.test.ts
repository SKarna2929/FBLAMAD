import { computeConsensus, finishedSwipers } from '../src/logic/consensus';
import { categoryWeights, deckProgress, orderDeck } from '../src/logic/deckBuilder';
import { Validator } from '../src/services/validator';
import type { Veto } from '../src/models';
import { card, swipe } from './factories';

const MEMBERS = ['a', 'b', 'c', 'd', 'e']; // needed = 3
const veto = (uid: string, cardId: string, slot: 1 | 2 = 1): Veto => ({ id: `${uid}_${slot}`, tripId: 't', uid, slot, cardId, at: 0, updatedAt: 0 });

function statusOf(cards: ReturnType<typeof card>[], swipes: ReturnType<typeof swipe>[], vetoes: Veto[] = [], members = MEMBERS, denominatorUids?: string[]) {
  const out = computeConsensus({ cards, swipes, vetoes, memberUids: members, denominatorUids });
  return Object.fromEntries(out.results.map((r) => [r.card.id, r.status]));
}

describe('consensus statuses', () => {
  const x = card('x');

  test('strict majority of yes/must → matched', () => {
    expect(statusOf([x], [swipe('a', 'x', 'yes'), swipe('b', 'x', 'yes'), swipe('c', 'x', 'yes'), swipe('d', 'x', 'no')]).x).toBe('matched');
  });
  test('a must-do with no objections and a majority → group must-do', () => {
    expect(statusOf([x], [swipe('a', 'x', 'must'), swipe('b', 'x', 'yes'), swipe('c', 'x', 'yes')]).x).toBe('mustDo');
  });
  test('a single no turns a would-be must-do into a plain match', () => {
    expect(
      statusOf([x], [swipe('a', 'x', 'must'), swipe('b', 'x', 'yes'), swipe('c', 'x', 'yes'), swipe('d', 'x', 'no')]).x,
    ).toBe('matched');
  });
  test('half is not a majority', () => {
    expect(statusOf([x], [swipe('a', 'x', 'yes'), swipe('b', 'x', 'yes'), swipe('c', 'x', 'no')], [], ['a', 'b', 'c', 'd']).x).toBe('contested');
  });
  test('rejected early once a majority is impossible', () => {
    expect(statusOf([x], [swipe('a', 'x', 'no'), swipe('b', 'x', 'no'), swipe('c', 'x', 'no')]).x).toBe('rejected');
  });
  test('a veto beats everything', () => {
    const swipes = MEMBERS.map((u) => swipe(u, 'x', 'must'));
    expect(statusOf([x], swipes, [veto('e', 'x')]).x).toBe('vetoed');
  });
  test('vetoes from people who left the trip are ignored', () => {
    const swipes = ['a', 'b', 'c'].map((u) => swipe(u, 'x', 'yes'));
    expect(statusOf([x], swipes, [veto('zz', 'x')]).x).toBe('matched');
  });
  test('pending with too few answers', () => {
    expect(statusOf([x], [swipe('a', 'x', 'yes')]).x).toBe('pending');
  });
  test('after a deadline the denominator shrinks to respondents (ghosts can’t block)', () => {
    const swipes = [swipe('a', 'x', 'yes'), swipe('b', 'x', 'yes')];
    expect(statusOf([x], swipes).x).toBe('pending');
    expect(statusOf([x], swipes, [], MEMBERS, ['a', 'b', 'c']).x).toBe('matched');
  });
  test('swipes from non-voters are not counted', () => {
    const swipes = [swipe('a', 'x', 'yes'), swipe('b', 'x', 'yes'), swipe('stranger', 'x', 'yes')];
    expect(statusOf([x], swipes).x).toBe('pending');
  });
});

describe('scores, ordering, near misses', () => {
  test('must-dos weigh double and results sort by status then score', () => {
    const cards = [card('low', { createdAt: 1 }), card('high', { createdAt: 2 })];
    const swipes = [
      ...['a', 'b', 'c'].map((u) => swipe(u, 'low', 'yes')),
      ...['a', 'b', 'c'].map((u) => swipe(u, 'high', 'must')),
    ];
    const out = computeConsensus({ cards, swipes, vetoes: [], memberUids: MEMBERS });
    expect(out.results[0].card.id).toBe('high');
    expect(out.results[0].score).toBe(6);
    expect(out.results[1].score).toBe(3);
  });
  test('ties break by creation time, deterministically', () => {
    const cards = [card('second', { createdAt: 2 }), card('first', { createdAt: 1 })];
    const swipes = ['a', 'b', 'c'].flatMap((u) => [swipe(u, 'first', 'yes'), swipe(u, 'second', 'yes')]);
    const out = computeConsensus({ cards, swipes, vetoes: [], memberUids: MEMBERS });
    expect(out.results.map((r) => r.card.id)).toEqual(['first', 'second']);
  });
  test('near miss = one more yes would have matched', () => {
    const swipes = [swipe('a', 'x', 'yes'), swipe('b', 'x', 'yes'), swipe('c', 'x', 'no'), swipe('d', 'x', 'no'), swipe('e', 'x', 'no')];
    const r = computeConsensus({ cards: [card('x')], swipes, vetoes: [], memberUids: MEMBERS }).results[0];
    expect(r.status).toBe('rejected');
    expect(r.nearMiss).toBe(true);
  });
});

describe('equity meter, compromise, compatibility map', () => {
  const cards = [card('balloon', { category: 'activity' }), card('museum', { category: 'sight' }), card('club', { category: 'nightlife' })];
  const swipes = [
    // balloon: everyone in → accepted
    ...MEMBERS.map((u) => swipe(u, 'balloon', u === 'a' ? 'must' : 'yes')),
    // museum: e must-do, but only 2 in favour → contested near-miss
    swipe('e', 'museum', 'must'),
    swipe('a', 'museum', 'yes'),
    swipe('b', 'museum', 'no'),
    swipe('c', 'museum', 'no'),
    swipe('d', 'museum', 'no'),
    // club: nobody cares
    ...MEMBERS.map((u) => swipe(u, 'club', 'no')),
  ];
  const out = computeConsensus({ cards, swipes, vetoes: [], memberUids: MEMBERS });

  test('equity = share of my must-dos that made it', () => {
    expect(out.equity.a).toBe(1);
    expect(out.equity.e).toBe(0);
    expect(out.equity.b).toBeNull(); // no must-dos picked
  });
  test('anyone with zero equity is offered their best near miss', () => {
    expect(out.compromise.e).toBe('museum');
    expect(out.compromise.a).toBeNull();
  });
  test('agreement by category over fully swiped cards', () => {
    expect(out.agreementByCategory.activity).toEqual({ matched: 1, total: 1, ratio: 1 });
    expect(out.agreementByCategory.nightlife?.ratio).toBe(0);
  });
  test('finished swipers are the deck decision’s respondents', () => {
    expect(finishedSwipers(cards, swipes, [...MEMBERS, 'f'])).toEqual(['a', 'b', 'c', 'd', 'e']);
  });
});

describe('deck builder', () => {
  const cards = [
    card('f1', { category: 'food', createdAt: 1 }),
    card('f2', { category: 'food', createdAt: 2 }),
    card('f3', { category: 'food', createdAt: 3 }),
    card('s1', { category: 'sight', createdAt: 4 }),
    card('n1', { category: 'nightlife', createdAt: 5 }),
    card('link', { category: 'sight', createdAt: 9, source: { kind: 'link', addedBy: 'b', platform: 'tiktok', url: 'https://x' } }),
  ];
  test('skips swiped cards and interleaves categories', () => {
    const order = orderDeck(cards, [swipe('a', 'f1', 'yes')], 'a', []).map((c) => c.id);
    expect(order).not.toContain('f1');
    expect(order.slice(0, 3).map((id) => id[0])).not.toEqual(['f', 'f', 'f']);
  });
  test('vibes put matching categories first; member/link cards surface early within a category', () => {
    const order = orderDeck(cards, [], 'a', ['nightlife', 'culture']).map((c) => c.id);
    expect(order[0]).toBe('n1');
    expect(order.indexOf('link')).toBeLessThan(order.indexOf('s1'));
    expect(categoryWeights(['foodie']).food).toBeGreaterThan(0);
  });
  test('progress counts only this deck', () => {
    expect(deckProgress(cards, [swipe('a', 'f1', 'yes'), swipe('a', 'gone', 'no')], 'a')).toEqual({ done: 1, total: 6 });
  });
  test('two vetoes max', () => {
    expect(Validator.vetoLimit(1)).toBeNull();
    expect(Validator.vetoLimit(2)).toMatch(/both vetoes/);
  });
});
