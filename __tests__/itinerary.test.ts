import { estimateTravel, haversineKm } from '../src/logic/geo';
import { checkPlacement, findIssues, itemsForDay, itemsFromConsensus, suggestSlot, ScheduledItem } from '../src/logic/schedule';
import { deriveDecisionState, itemParticipants, perHeadCents, reopenDecision, respondedFor, GRACE_MS } from '../src/logic/ghostPrevention';
import { computeConsensus } from '../src/logic/consensus';
import { rippleEffect } from '../src/logic/ripple';
import { Validator } from '../src/services/validator';
import { card, decision, item, ROME, swipe, trip } from './factories';

describe('geo', () => {
  test('known distances within 2%', () => {
    // Rome → Paris ≈ 1,106 km great-circle.
    const km = haversineKm({ lat: 41.9028, lng: 12.4964 }, { lat: 48.8566, lng: 2.3522 });
    expect(Math.abs(km - 1106) / 1106).toBeLessThan(0.02);
  });
  test('walking switches to transit for long hops; missing coordinates skip the check', () => {
    const walk = estimateTravel(ROME.pantheon, ROME.trevi, 'walk')!;
    expect(walk.mode).toBe('walk');
    const far = estimateTravel(ROME.vatican, ROME.colosseum, 'walk')!;
    expect(far.mode).toBe('transit');
    expect(estimateTravel({ name: 'Somewhere' }, ROME.trevi)).toBeNull();
  });
});

describe('schedule validation', () => {
  const vatican = item('vatican', { title: 'Vatican Museums', startTime: '06:00', durationMin: 170, location: ROME.vatican }); // ends 08:50

  test('the spec example: Colosseum at 09:00 after the Vatican ends at 08:50', () => {
    const colosseum = item('colosseum', { title: 'Colosseum', startTime: '09:00', durationMin: 120, location: ROME.colosseum, travelMode: 'walk' }) as ScheduledItem;
    const msg = checkPlacement(colosseum, [vatican]);
    expect(msg).toMatch(/Need ~\d+ min to get there from Vatican Museums, only 10 min free/);
  });
  test('overlaps are refused with the other item’s times', () => {
    const clash = item('clash', { startTime: '08:00', durationMin: 60 }) as ScheduledItem;
    expect(checkPlacement(clash, [vatican])).toMatch(/Overlaps Vatican Museums/);
  });
  test('travel into the NEXT item is also checked', () => {
    const before = item('before', { startTime: '05:00', durationMin: 50, location: ROME.colosseum }) as ScheduledItem;
    expect(checkPlacement(before, [vatican])).toMatch(/reach Vatican Museums afterwards/);
  });
  test('no coordinates → no travel check, only overlap', () => {
    const noLoc = item('noloc', { startTime: '08:55', durationMin: 30, location: null }) as ScheduledItem;
    expect(checkPlacement(noLoc, [vatican])).toBeNull();
  });
  test('past midnight is refused', () => {
    expect(checkPlacement(item('late', { startTime: '23:30', durationMin: 60 }) as ScheduledItem, [])).toMatch(/midnight/);
  });
  test('lodging spans days and never clashes', () => {
    const hotel = item('hotel', { kind: 'lodging', day: '2026-04-20', endDay: '2026-04-23', startTime: '15:00' });
    expect(itemsForDay([hotel], '2026-04-22').map((i) => i.id)).toEqual(['hotel']);
    expect(findIssues([hotel, vatican])).toEqual([]);
  });
  test('findIssues reports every problem, including ones hidden behind a long item', () => {
    const long = item('long', { startTime: '09:00', durationMin: 300 });
    const short = item('short', { startTime: '10:00', durationMin: 30 });
    const late = item('late', { startTime: '12:00', durationMin: 30 });
    const issues = findIssues([long, short, late]);
    expect(issues.map((i) => i.itemId).sort()).toEqual(['late', 'short']);
  });
  test('cancelled items are ignored', () => {
    expect(findIssues([vatican, item('x', { startTime: '07:00', status: 'cancelled' })])).toEqual([]);
  });
  test('suggests the first free slot', () => {
    expect(suggestSlot([item('a', { startTime: '09:00', durationMin: 90 })], '2026-04-20', 60)).toBe('10:30');
  });
  test('semantic validators: within trip, lodging range, durations', () => {
    const t = trip();
    expect(Validator.itemWithinTrip('2026-04-26', t)).toBe('Pick a day between Apr 20 and Apr 25.');
    expect(Validator.itemWithinTrip('2026-04-21', t)).toBeNull();
    expect(Validator.lodgingRange('2026-04-22', '2026-04-22', t)).toMatch(/after check-in/);
    expect(Validator.lodgingRange('2026-04-19', '2026-04-26', t)).toBeNull();
    expect(Validator.lodgingRange('2026-04-10', '2026-04-22', t)).toMatch(/inside the trip/);
    expect(Validator.durationMin(3)).toMatch(/5 minutes/);
  });
  test('deck close turns accepted cards into unscheduled proposals, once', () => {
    const cards = [card('x'), card('y')];
    const out = computeConsensus({ cards, swipes: ['a', 'b'].flatMap((u) => [swipe(u, 'x', 'must'), swipe(u, 'y', 'yes')]), vetoes: [], memberUids: ['a', 'b', 'c'] });
    let n = 0;
    const ctx = { tripId: 't', uid: 'a', now: 1, newId: () => `id${n++}` };
    const accepted = out.results.filter((r) => r.status === 'mustDo' || r.status === 'matched');
    const items = itemsFromConsensus(accepted, [], ctx);
    expect(items).toHaveLength(2);
    expect(items.every((i) => i.status === 'proposed' && i.day === null)).toBe(true);
    expect(items.find((i) => i.cardId === 'x')!.tags).toContain('must-do');
    expect(itemsFromConsensus(accepted, items, ctx)).toHaveLength(0);
  });
});

describe('ghost prevention', () => {
  const members = ['a', 'b', 'c', 'd'];
  const d = decision({ deadlineAt: 10_000, warningMs: 2_000 });

  test('open → warning → deadline', () => {
    expect(deriveDecisionState(d, 1_000, members, ['a']).state).toBe('open');
    expect(deriveDecisionState(d, 8_500, members, ['a']).state).toBe('warning');
  });
  test('deadline with silent members → auto opt-out, and they stop counting', () => {
    const v = deriveDecisionState(d, 10_001, members, ['a', 'b', 'c']);
    expect(v.state).toBe('autoOptOut');
    expect(v.optedOutUids).toEqual(['d']);
    expect(v.participantUids).toEqual(['a', 'b', 'c']);
  });
  test('deadline with everyone answered → locked; grace period ends → locked', () => {
    expect(deriveDecisionState(d, 10_001, members, members).state).toBe('locked');
    expect(deriveDecisionState(d, 10_000 + GRACE_MS + 1, members, ['a']).state).toBe('locked');
  });
  test('derivation is pure and idempotent', () => {
    const a = deriveDecisionState(d, 12_345, members, ['a', 'b']);
    const b = deriveDecisionState(d, 12_345, members, ['a', 'b']);
    expect(a).toEqual(b);
  });
  test('organizer lock opts out the silent ones immediately', () => {
    const v = deriveDecisionState({ ...d, lockedAt: 5_000 }, 5_001, members, ['a', 'b']);
    expect(v.state).toBe('locked');
    expect(v.optedOutUids).toEqual(['c', 'd']);
  });
  test('per-head cost rises when a ghost drops out (the villa demo)', () => {
    const villa = item('villa', { estCostCents: 60_000, costModel: 'shared', rsvp: { a: 'in', b: 'in', c: 'in' } });
    const before = deriveDecisionState(d, 1_000, members, respondedFor(d, { memberUids: members, cards: [], swipes: [], items: [villa] }));
    const after = deriveDecisionState(d, 10_001, members, ['a', 'b', 'c']);
    expect(perHeadCents(villa, itemParticipants(villa, members, before).length)).toBe(15_000);
    expect(perHeadCents(villa, itemParticipants(villa, members, after).length)).toBe(20_000);
  });
  test('explicit "out" always counts; per-person costs never change', () => {
    const v = item('v', { rsvp: { a: 'out' }, estCostCents: 3_000, costModel: 'perPerson' });
    expect(itemParticipants(v, members)).toEqual(['b', 'c', 'd']);
    expect(perHeadCents(v, 1)).toBe(3_000);
  });
  test('reopen resets the lock and counts reopenings', () => {
    const r = reopenDecision({ ...d, lockedAt: 1 }, 50_000, 20_000);
    expect(r.lockedAt).toBeNull();
    expect(r.reopenCount).toBe(1);
    expect(deriveDecisionState(r, 20_000, members, []).state).toBe('open');
  });
  test('deadline validators', () => {
    expect(Validator.deadlineInFuture(5, 10)).toMatch(/future/);
    expect(Validator.warningFitsWindow(10_000, 15_000, 10_000)).toMatch(/longer than the whole window/);
    expect(Validator.deadlineBeforeStart(100, 50)).toMatch(/before the activity starts/);
    expect(Validator.deadlineBeforeStart(10, 50)).toBeNull();
  });
});

describe('ripple effect', () => {
  test('cancelling an item opens a gap and suggests the best near-miss that fits', () => {
    const cards = [card('vatican'), card('borghese', { durationMin: 90, estCostCents: 2_500 }), card('club', { durationMin: 300 })];
    const members = ['a', 'b', 'c', 'd', 'e'];
    const swipes = [
      ...members.map((u) => swipe(u, 'vatican', 'yes')),
      swipe('a', 'borghese', 'yes'), swipe('b', 'borghese', 'yes'), swipe('c', 'borghese', 'no'), swipe('d', 'borghese', 'no'), swipe('e', 'borghese', 'no'),
      swipe('a', 'club', 'yes'), swipe('b', 'club', 'yes'), swipe('c', 'club', 'no'), swipe('d', 'club', 'no'), swipe('e', 'club', 'no'),
    ];
    const consensus = computeConsensus({ cards, swipes, vetoes: [], memberUids: members }).results;
    const v = item('v', { title: 'Vatican Museums', cardId: 'vatican', startTime: '09:00', durationMin: 180, estCostCents: 3_500 });
    const lunch = item('lunch', { startTime: '13:00', durationMin: 60 });
    const before = [v, lunch];
    const after = [{ ...v, status: 'cancelled' as const }, lunch];
    const r = rippleEffect({ before, after, changedId: 'v', decisions: [decision({ subject: { type: 'item', refId: 'v' } })], expenses: [], consensus });
    expect(r.gap).toEqual({ day: '2026-04-20', startMin: 8 * 60, endMin: 13 * 60 });
    expect(r.suggestion?.id).toBe('borghese');
    expect(r.orphanedDecisions).toHaveLength(1);
  });
  test('moving an item reports newly created conflicts', () => {
    const a = item('a', { startTime: '09:00', durationMin: 60 });
    const b = item('b', { startTime: '11:00', durationMin: 60 });
    const moved = { ...b, startTime: '09:30' };
    const r = rippleEffect({ before: [a, b], after: [a, moved], changedId: 'b', decisions: [], expenses: [], consensus: [] });
    expect(r.newIssues.map((i) => i.type)).toEqual(['overlap']);
  });
});
