import { DocStore } from '@/data/docStore';
import { paths } from '@/data/paths';
import type { ItineraryItem, SwipeCard } from '@/models';
import { applyPlan, gatherCandidates, runCopilot } from '@/services/copilotService';
import { trip as makeTrip } from './factories';

let mockStore: DocStore;
jest.mock('@/data/session', () => ({ getStore: () => mockStore, useDataStore: { getState: () => ({ online: false }) } }));
jest.mock('@/services/me', () => ({ me: () => ({ uid: 'a', displayName: 'Ann' }), ActionError: class extends Error {} }));
jest.mock('@/services/ids', () => { let n = 0; return { newId: () => `id${++n}` }; });
jest.mock('@/services/placeService', () => ({ nearbyAttractions: async () => [] }));

const trip = makeTrip({ id: 't', organizerUid: 'a', memberUids: ['a', 'b'], destination: 'Lisbon, Portugal', startDate: '2099-06-01', endDate: '2099-06-10' });
const items = () => mockStore.list<ItineraryItem>(paths.coll('t', 'items'));
const cards = () => mockStore.list<SwipeCard>(paths.coll('t', 'cards'));
const plan = async (seed = 0) =>
  runCopilot({ trip, mode: 'voice', prompt: 'food and sunsets', quiz: null, candidates: await gatherCandidates(trip, cards()), existing: items(), memberCount: 2, consensus: new Map(), vibes: [], needs: [], groupTier: null, seed });

beforeEach(() => {
  mockStore = new DocStore();
  mockStore.set(paths.trip('t'), trip);
});

test('even offline with an empty deck, all ten days reach the itinerary', async () => {
  const s = await plan();
  const r = applyPlan(trip, s.plan, true);
  expect(r.skipped).toBe(0);
  expect(new Set(items().map((i) => i.day)).size).toBe(10);
  // Open-ended ideas are plans, not things to vote on.
  expect(cards().some((c) => c.id.startsWith('fill-'))).toBe(false);
});

test('planning again replaces the last plan and keeps what someone changed', async () => {
  applyPlan(trip, (await plan()).plan, true);
  const before = items().length;
  const kept = items()[0];
  mockStore.update<ItineraryItem>(paths.doc('t', 'items', kept.id), { rsvp: { b: 'in' } });
  const mine = { ...kept, id: 'own', title: 'Aunt’s house', day: '2099-06-03', startTime: '15:30', durationMin: 30, tags: [], cardId: null };
  mockStore.set(paths.doc('t', 'items', 'own'), mine);
  const deck = cards().length;

  const second = await plan(1);
  expect(second.plan.every((d) => d.stops.length > 0)).toBe(true);
  expect(applyPlan(trip, second.plan, true).skipped).toBe(0);
  const ids = items().map((i) => i.id);
  expect(ids).toEqual(expect.arrayContaining([kept.id, 'own']));
  expect(items().length).toBeLessThanOrEqual(before + 2);
  expect(new Set(items().map((i) => i.day)).size).toBe(10);
  expect(new Set(cards().map((c) => c.title)).size).toBe(cards().length);
  expect(cards().length).toBeLessThanOrEqual(deck + 6);
});
