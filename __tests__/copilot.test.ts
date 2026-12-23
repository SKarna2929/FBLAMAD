import { buildPlan, buildProfile, parsePrompt, planStops, profileChips, QuizAnswers, rankSuggestions, suitsTime } from '../src/logic/copilot';
import { dayIdeas } from '../src/logic/dayIdeas';
import { findIssues } from '../src/logic/schedule';
import { TIERS } from '../src/logic/comfortZone';
import { card, item, ROME } from './factories';

describe('parsePrompt — understanding a typed or dictated plan', () => {
  test('interests, pace, budget and energy', () => {
    const s = parsePrompt('A chill trip with lots of street food and gelato, cheap, and no early mornings please');
    expect(s.loves.food).toBeGreaterThan(0);
    expect(s.pace).toBe('chill');
    expect(s.budgetTier).toBe(1);
    expect(s.energy).toBe('night');
    expect(s.heard.map((h) => h.label)).toEqual(expect.arrayContaining(['Food', 'Relaxed pace', 'Late starts']));
  });
  test('negation: "no museums" lowers museums instead of raising them', () => {
    const s = parsePrompt('beaches and sunsets, no museums, not into clubs');
    expect(s.loves.nature).toBeGreaterThan(0);
    expect(s.loves.sight).toBeLessThan(0);
    expect(s.loves.nightlife).toBeLessThan(0);
  });
  test('who is coming implies what to avoid', () => {
    const g = parsePrompt('My grandma is coming so nothing with tons of stairs');
    expect(g.crew).toBe('multigen');
    expect(g.avoidTags).toEqual(expect.arrayContaining(['stairs', 'long-walk']));
    const k = parsePrompt('family trip with the kids');
    expect(k.avoidTags).toEqual(expect.arrayContaining(['late-night', 'alcohol']));
    expect(parsePrompt("I'm vegetarian and sober").avoidTags).toEqual(expect.arrayContaining(['meat-heavy', 'alcohol']));
  });
  test('budget words: “moderate budget” is not “on a budget”', () => {
    expect(parsePrompt('moderate budget please').budgetTier).toBe(2);
    expect(parsePrompt('we are on a budget').budgetTier).toBe(1);
    expect(parsePrompt('splurge on one fancy dinner').budgetTier).toBe(4);
  });
  test('keeps specific keywords for matching place names', () => {
    expect(parsePrompt('I want to see the Colosseum and eat carbonara').keywords).toEqual(expect.arrayContaining(['colosseum', 'carbonara']));
  });
  test('empty input is harmless', () => {
    expect(parsePrompt('   ')).toEqual({ loves: {}, avoidTags: [], keywords: [], heard: [] });
  });
});

describe('buildProfile', () => {
  test('prompt overrides quiz; group comfort zone caps the budget', () => {
    const p = buildProfile({ quiz: { pace: 'packed', budgetTier: 4, loves: ['sight'] }, prompt: parsePrompt('relaxed food trip'), groupTier: 2 });
    expect(p.pace).toBe('chill');
    expect(p.budgetTier).toBe(2);
    expect(p.weights.sight).toBeGreaterThan(1);
    expect(p.weights.food).toBeGreaterThan(p.weights.shopping);
  });
  test('private needs become things to avoid', () => {
    expect(buildProfile({ needs: ['wheelchair'] }).avoidTags).toEqual(expect.arrayContaining(['stairs', 'hike']));
  });
  test('chips summarise the profile', () => {
    const chips = profileChips(buildProfile({ quiz: { loves: ['food'], budgetTier: 1 } }));
    expect(chips.map((c) => c.label)).toEqual(expect.arrayContaining(['Food', `$ ${TIERS[1].label}`]));
  });
});

describe('rankSuggestions', () => {
  const cards = [
    card('ramen', { title: 'Ramen alley', category: 'food', estCostCents: 1_500 }),
    card('museum', { title: 'Art museum', category: 'sight', estCostCents: 2_000 }),
    card('club', { title: 'Techno club', category: 'nightlife', estCostCents: 4_000, tags: ['late-night', 'alcohol'] }),
    card('stairs', { title: 'Hilltop temple', category: 'sight', estCostCents: 0, tags: ['stairs'] }),
    card('spa', { title: 'Luxury spa', category: 'other', estCostCents: 40_000 }),
  ];

  test('loves and keywords push cards up, with reasons', () => {
    const p = buildProfile({ prompt: parsePrompt('ramen ramen ramen, food all day') });
    const r = rankSuggestions(cards, p, { memberCount: 4 });
    expect(r[0].card.id).toBe('ramen');
    expect(r[0].reasons.join(' ')).toMatch(/food|ramen/i);
  });
  test('avoid tags and over-budget cards sink', () => {
    const p = buildProfile({ prompt: parsePrompt('cheap trip with my grandma') });
    const order = rankSuggestions(cards, p, { memberCount: 4 }).map((s) => s.card.id);
    expect(order.indexOf('stairs')).toBeGreaterThan(order.indexOf('museum'));
    // Things to avoid sink furthest (-6), then over-budget (-3).
    expect(order.indexOf('spa')).toBeLessThan(order.indexOf('stairs'));
    expect(order.at(-1)).toBe('club'); // avoided AND over budget
  });
  test('group swipes count: matches rise, vetoed/rejected disappear', () => {
    const consensus = new Map([
      ['museum', 'mustDo' as const],
      ['club', 'vetoed' as const],
    ]);
    const r = rankSuggestions(cards, buildProfile({}), { memberCount: 4, consensus });
    expect(r[0].card.id).toBe('museum');
    expect(r[0].reasons).toContain('A group must-do');
    expect(r.some((s) => s.card.id === 'club')).toBe(false);
  });
  test('shared costs are split per person', () => {
    const villa = card('villa', { estCostCents: 60_000, costModel: 'shared' });
    expect(rankSuggestions([villa], buildProfile({}), { memberCount: 4 })[0].perPersonCents).toBe(15_000);
  });
  test('different seeds can reorder near-ties but never invent cards', () => {
    const a = rankSuggestions(cards, buildProfile({}), { memberCount: 4, seed: 1 }).map((s) => s.card.id).sort();
    const b = rankSuggestions(cards, buildProfile({}), { memberCount: 4, seed: 2 }).map((s) => s.card.id).sort();
    expect(a).toEqual(b);
  });
});

describe('buildPlan', () => {
  const cards = [
    card('v', { title: 'Vatican Museums', category: 'sight', durationMin: 150, location: ROME.vatican }),
    card('c', { title: 'Colosseum', category: 'sight', durationMin: 120, location: ROME.colosseum }),
    card('p', { title: 'Pantheon', category: 'sight', durationMin: 45, location: ROME.pantheon }),
    card('t', { title: 'Trevi', category: 'sight', durationMin: 30, location: ROME.trevi }),
    card('g', { title: 'Gelato crawl', category: 'food', durationMin: 60, estCostCents: 1_500, location: ROME.pantheon }),
    card('d', { title: 'Trattoria dinner', category: 'food', durationMin: 90, estCostCents: 4_000, location: ROME.trevi }),
    card('n', { title: 'Rooftop bar', category: 'nightlife', durationMin: 120, estCostCents: 3_000, location: ROME.trevi }),
  ];
  const days = ['2026-04-20', '2026-04-21'];

  test('fills slots that suit the pace and never creates conflicts', () => {
    const p = buildProfile({ quiz: { pace: 'balanced', budgetTier: 3 } });
    const plan = buildPlan(days, rankSuggestions(cards, p, { memberCount: 3 }), [], p);
    const stops = planStops(plan);
    expect(stops.length).toBeGreaterThan(3);
    // Meal slots get food, evenings get food or nightlife, explore slots never get nightlife.
    for (const { stop } of stops) if (stop.card.category === 'nightlife') expect(stop.startTime >= '19:00').toBe(true);
    const asItems = stops.map(({ day, stop }, i) => item(`x${i}`, { day, startTime: stop.startTime, durationMin: stop.card.durationMin, location: stop.card.location, travelMode: 'transit' }));
    expect(findIssues(asItems)).toEqual([]);
    expect(new Set(stops.map((s) => s.stop.card.id)).size).toBe(stops.length);
  });
  test('respects existing itinerary items and the day budget', () => {
    const p = buildProfile({ quiz: { pace: 'packed', budgetTier: 1 } });
    const existing = [item('busy', { day: days[0], startTime: '09:00', durationMin: 6 * 60 })];
    const plan = buildPlan(days, rankSuggestions(cards, p, { memberCount: 3 }), existing, p);
    for (const d of plan) expect(d.totalPerPersonCents).toBeLessThanOrEqual(TIERS[1].maxCents!);
    const day1 = plan[0].stops.map(({ startTime, card: c }) => item(c.id, { day: days[0], startTime, durationMin: c.durationMin }));
    expect(findIssues([...existing, ...day1])).toEqual([]);
  });
  test('slots nudge around existing plans instead of giving up', () => {
    const p = buildProfile({ quiz: { pace: 'chill', budgetTier: 3 } });
    const only = [card('m', { title: 'Museum', category: 'sight', durationMin: 60 })];
    const existing = [item('busy', { day: days[0], startTime: '10:00', durationMin: 60 })];
    const plan = buildPlan([days[0]], rankSuggestions(only, p, { memberCount: 2 }), existing, p);
    expect(plan[0].stops.map((s) => s.startTime)).toEqual(['11:00']);
  });
  test('early birds start earlier than night owls; each day gets a theme', () => {
    const early = buildProfile({ quiz: { energy: 'early' } });
    const night = buildProfile({ quiz: { energy: 'night' } });
    const e = buildPlan([days[0]], rankSuggestions(cards, early, { memberCount: 3 }), [], early)[0];
    const n = buildPlan([days[0]], rankSuggestions(cards, night, { memberCount: 3 }), [], night)[0];
    expect(e.stops[0].startTime < n.stops[0].startTime).toBe(true);
    expect(e.theme.label).toMatch(/day|crawl|shopping/i);
  });
});

describe('a plan for every day of the trip', () => {
  const tripDays = Array.from({ length: 14 }, (_, i) => `2026-06-${String(i + 1).padStart(2, '0')}`);
  const places = [
    ...Array.from({ length: 9 }, (_, i) => card(`s${i}`, { title: `Sight ${i}`, category: 'sight', durationMin: 90, estCostCents: 1_000 })),
    card('f', { title: 'Famous trattoria', category: 'food', durationMin: 90, estCostCents: 2_000 }),
  ];
  const plan = (quiz: Partial<QuizAnswers>, over: { cards?: typeof places; existing?: ReturnType<typeof item>[]; days?: string[] } = {}) => {
    const p = buildProfile({ quiz });
    const rank = (c: typeof places) => rankSuggestions(c, p, { memberCount: 3 });
    return buildPlan(over.days ?? tripDays, rank(over.cards ?? places), over.existing ?? [], p, rank(dayIdeas('Rome, Italy', 't')));
  };

  const combos = (['chill', 'balanced', 'packed'] as const).flatMap((pace) => ([1, 2, 3, 4] as const).flatMap((budgetTier) => (['early', 'balanced', 'night'] as const).map((energy) => ({ pace, budgetTier, energy }))));
  test.each(combos)('$pace, budget $budgetTier, $energy: every day has things to do, lunch and dinner', (quiz) => {
    for (const cards of [places, []]) {
      const out = plan(quiz, { cards });
      expect(out.map((d) => d.day)).toEqual(tripDays);
      for (const d of out) {
        expect(d.stops.length).toBeGreaterThanOrEqual(3);
        expect(d.stops.filter((s) => s.card.category === 'food').length).toBeGreaterThanOrEqual(2);
        expect(d.totalPerPersonCents).toBeLessThanOrEqual(TIERS[quiz.budgetTier].maxCents ?? Infinity);
        expect(new Set(d.stops.map((s) => s.card.title)).size).toBe(d.stops.length);
        const asItems = d.stops.map((s) => item(s.card.id, { day: d.day, startTime: s.startTime, durationMin: s.card.durationMin }));
        expect(findIssues(asItems)).toEqual([]);
      }
    }
  });
  test('real places are spread over the trip, and used once', () => {
    const real = plan({ pace: 'balanced' }).map((d) => d.stops.filter((s) => s.card.title.startsWith('Sight')).length);
    expect(real.slice(0, 9)).toEqual(Array(9).fill(1));
  });
  test('neighbouring days differ', () => {
    const out = plan({ pace: 'balanced' }, { cards: [] });
    for (let i = 1; i < out.length; i++) expect(out[i].stops.map((s) => s.card.title)).not.toEqual(out[i - 1].stops.map((s) => s.card.title));
  });
  test('a day that is already booked solid is left alone', () => {
    const existing = [item('tour', { day: tripDays[1], startTime: '07:00', durationMin: 16 * 60 + 30 })];
    const out = plan({ pace: 'balanced' }, { existing });
    expect(out[1].stops).toEqual([]);
    expect(out[2].stops.length).toBeGreaterThanOrEqual(3);
  });
});

test('dinners, mornings and sunsets land at the right time of day', () => {
  expect(suitsTime('Dinner at a local favourite', 12 * 60 + 30)).toBe(false);
  expect(suitsTime('Dinner at a local favourite', 19 * 60)).toBe(true);
  expect(suitsTime('Slow morning & spa', 14 * 60 + 30)).toBe(false);
  expect(suitsTime('Sunrise or sunset viewpoint', 19 * 60)).toBe(true);
  expect(suitsTime('Picnic lunch', 19 * 60)).toBe(false);
  expect(suitsTime('Louvre', 9 * 60)).toBe(true);
});

test('when places come best-known first, the famous one leads', () => {
  const two = [card('louvre', { title: 'Louvre', category: 'sight' }), ...Array.from({ length: 15 }, (_, i) => card(`q${i}`, { title: `Quiet square ${i}`, category: 'sight' }))];
  for (const seed of [0, 1, 2, 3]) expect(rankSuggestions(two, buildProfile({}), { memberCount: 2, seed, famousFirst: true }).slice(0, 6).map((s) => s.card.id)).toContain('louvre');
});
