import fs from 'fs';
import path from 'path';

import { DEMO_IDS } from '@/components/tour/demos/ids';
import { TIP_SETS, tipSet } from '@/logic/tourContent';

const ROOT = path.join(__dirname, '..');
const MAY_BE_ONE = new Set(['deck', 'itemEditor', 'addExpense', 'scanReceipt', 'budgetCap', 'settleUp', 'checklist']);
const ALL_IDS = [
  'intro',
  'trips', 'createTrip', 'joinTrip', 'tripOverview', 'tripSettings',
  'deck', 'groupDeck', 'copilot', 'plan', 'itemEditor', 'decision',
  'budget', 'addExpense', 'scanReceipt', 'budgetCap', 'settleUp',
  'feed', 'checklist', 'book', 'flightResults',
  'storyBoard', 'recap',
  'profile', 'needs', 'editVibes',
];

test('there is one tip set for each screen, with unique ids', () => {
  const ids = TIP_SETS.map((s) => s.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect([...ids].sort()).toEqual([...ALL_IDS].sort());
  expect(tipSet('budget')?.id).toBe('budget');
  expect(tipSet('nope')).toBeUndefined();
});

test('the intro has 6 steps, starting with a welcome that points at nothing', () => {
  const intro = tipSet('intro')!;
  expect(intro.steps).toHaveLength(6);
  expect(intro.steps[0].target).toBeUndefined();
  expect(intro.steps.slice(1).map((s) => s.target)).toEqual(['trips.newTrip', 'trips.join', 'trips.samples', 'tabs.bar', 'tabs.profile']);
});

test.each(TIP_SETS.filter((s) => s.id !== 'intro').map((s) => [s.id, s] as const))('%s has 2–4 steps (or 1 where allowed)', (id, set) => {
  expect(set.steps.length).toBeLessThanOrEqual(4);
  expect(set.steps.length).toBeGreaterThanOrEqual(MAY_BE_ONE.has(id) ? 1 : 2);
});

test('every step plays a demo that exists', () => {
  for (const s of TIP_SETS) for (const step of s.steps) expect(DEMO_IDS).toContain(step.demo);
});

test('copy is short and tidy', () => {
  for (const s of TIP_SETS)
    for (const step of s.steps) {
      expect(step.title.length).toBeLessThanOrEqual(60);
      expect(step.body.length).toBeLessThanOrEqual(160);
      expect(step.title.length).toBeGreaterThan(0);
      expect(step.body.length).toBeGreaterThan(0);
      for (const t of [step.title, step.body]) expect(t).toBe(t.trim());
    }
});

test('each target belongs to its own screen (or the tab bar)', () => {
  for (const s of TIP_SETS)
    for (const step of s.steps)
      if (step.target) expect(step.target.startsWith(`${s.id}.`) || step.target.startsWith('tabs.') || (s.id === 'intro' && step.target.startsWith('trips.'))).toBe(true);
});

test('every Help & features area is covered by a tip', () => {
  const help = fs.readFileSync(path.join(ROOT, 'src/screens/help/HelpScreen.tsx'), 'utf8');
  const keywords = [...help.matchAll(/keyword: '([^']+)'/g)].map((m) => m[1]);
  expect(keywords.length).toBeGreaterThan(0);
  const covered = new Set(TIP_SETS.flatMap((s) => s.covers));
  expect(keywords.filter((k) => !covered.has(k))).toEqual([]);
});

describe('wiring (source scan)', () => {
  test.todo('every set except the intro is started by exactly one useScreenTips call');
  test.todo('every step target is wrapped by a TourTarget');
  test.todo('no TourTarget id goes unused');
});
