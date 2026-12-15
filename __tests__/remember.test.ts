import { aggregateNeeds, conflictsFor, conflictText, sanitizeNeeds, summaryText } from '../src/logic/needs';
import { progress, sortChecklist, starterTemplate } from '../src/logic/checklist';
import { groupStory, isOutsideTrip, recapStats } from '../src/logic/storyBoard';
import { defaultTitle, parseSocialUrl } from '../src/logic/linkIntake';
import { burnCopy, burnSchedule, burnStatus, postExpireAtMs, validateBurnPolicy, DEFAULT_BURN } from '../src/logic/tripBurn';
import { Validator } from '../src/services/validator';
import type { ChecklistItem, PublishedNeeds, StoryItem } from '../src/models';
import { trip } from './factories';

describe('needs', () => {
  const published: PublishedNeeds[] = [
    { id: 'anon1', flags: ['vegetarian', 'limited-mobility'], displayName: null, updatedAt: 0 },
    { id: 'zuri', flags: ['vegetarian'], displayName: 'Zuri', updatedAt: 0 },
  ];
  test('aggregates counts and never names people who chose to stay anonymous', () => {
    const s = aggregateNeeds(published);
    expect(s[0]).toEqual({ flag: 'vegetarian', count: 2, names: ['Zuri'] });
    expect(s.find((x) => x.flag === 'limited-mobility')?.names).toEqual([]);
    expect(summaryText(s)).toBe('2 vegetarian · 1 limited mobility');
  });
  test('activity tags that clash with group needs get flagged', () => {
    const c = conflictsFor(['stairs', 'seafood'], aggregateNeeds(published));
    expect(c.map((x) => x.flag).sort()).toEqual(['limited-mobility', 'vegetarian']);
    expect(conflictText(c.find((x) => x.flag === 'limited-mobility')!)).toBe('Lots of stairs — 1 traveler: limited mobility');
  });
  test('unknown flags from storage are dropped', () => {
    expect(sanitizeNeeds(['vegan', 'vegan', 'flying', 3])).toEqual(['vegan']);
  });
});

describe('checklist', () => {
  const mk = (id: string, done: boolean, createdAt: number): ChecklistItem => ({ id, tripId: 't', text: id, category: 'packing', done, createdAt, updatedAt: 0 });
  test('progress and ordering', () => {
    const items = [mk('a', true, 1), mk('b', false, 2), mk('c', false, 0)];
    expect(progress(items)).toEqual({ done: 1, total: 3, ratio: 1 / 3 });
    expect(sortChecklist(items).map((i) => i.id)).toEqual(['c', 'b', 'a']);
    expect(progress([]).ratio).toBe(0);
  });
  test('templates adapt to destination and trip length', () => {
    const beach = starterTemplate(7, 'maldives').map((t) => t.text);
    expect(beach).toContain('Sunscreen (reef-safe)');
    expect(beach).toContain('Laundry bag');
    expect(starterTemplate(3, 'rome').map((t) => t.text)).not.toContain('Laundry bag');
  });
});

describe('story board', () => {
  const t = trip({ startDate: '2026-04-20', endDate: '2026-04-25' });
  const post = (id: string, day: string, takenAt: number, placeName?: string): StoryItem => ({
    id, tripId: 't', authorUid: id[0], kind: 'photo', takenAt, day, placeName, createdAt: takenAt, updatedAt: 0,
  });
  test('groups by day in time order with the first place as the chapter title', () => {
    const days = groupStory([post('b2', '2026-04-21', 20, 'Trastevere'), post('a1', '2026-04-20', 5), post('a2', '2026-04-21', 10, 'Trastevere')], t);
    expect(days.map((d) => d.title)).toEqual(['Day 1', 'Day 2 · Trastevere']);
    expect(days[1].items.map((i) => i.id)).toEqual(['a2', 'b2']);
  });
  test('recap stats', () => {
    expect(recapStats([post('a1', '2026-04-20', 1, 'X'), post('b1', '2026-04-20', 2, 'Y')], t)).toMatchObject({ days: 6, photos: 2, places: 2, contributors: 2 });
  });
  test('dates outside the trip are a warning, not an error', () => {
    const far = new Date(2026, 5, 1).getTime();
    expect(isOutsideTrip(far, t)).toBe(true);
    expect(Validator.storyItemDate(far, t)).toMatch(/Heads up/);
    expect(Validator.storyItemDate(new Date(2026, 3, 21, 12).getTime(), t)).toBeNull();
  });
  test('thumbnail size cap', () => {
    expect(Validator.thumbSize('a'.repeat(1000))).toBeNull();
    expect(Validator.thumbSize('a'.repeat(200_000))).toMatch(/too large/);
  });
});

describe('link intake', () => {
  test('accepts TikTok and Instagram links', () => {
    const tt = parseSocialUrl('https://www.tiktok.com/@romefoodie/video/7234567890123456789?lang=en');
    expect(tt.ok && tt.link).toMatchObject({ platform: 'tiktok', kind: 'video', handle: 'romefoodie' });
    expect(parseSocialUrl('https://vm.tiktok.com/ZMabc123/').ok).toBe(true);
    const ig = parseSocialUrl('https://www.instagram.com/reel/Cx1AbC2dEfG/');
    expect(ig.ok && ig.link).toMatchObject({ platform: 'instagram', kind: 'reel' });
    expect(parseSocialUrl('https://instagram.com/p/Cx1AbC2dEfG').ok).toBe(true);
    if (tt.ok) expect(defaultTitle(tt.link)).toBe('TikTok idea from @romefoodie');
  });
  test('rejects http, lookalike hosts and non-content pages', () => {
    expect(parseSocialUrl('http://www.tiktok.com/@a/video/12345678')).toEqual({ ok: false, error: 'Only secure (https) links are accepted.' });
    expect(parseSocialUrl('https://tiktok.com.evil.io/@a/video/12345678').ok).toBe(false);
    expect(parseSocialUrl('https://www.instagram.com/someone/').ok).toBe(false);
    expect(parseSocialUrl('not a url').ok).toBe(false);
    expect(Validator.socialUrl('https://youtube.com/watch?v=1')).toMatch(/Only TikTok and Instagram/);
  });
});

describe('trip burn', () => {
  const t = trip({ endDate: '2026-04-25', burn: { locationAfterDays: 9, personalAfterDays: 30, keepStoryBoard: true } });
  test('schedule and countdown (spec demo: "Location data deletes in 6 days")', () => {
    expect(burnSchedule(t)).toEqual({ locationDay: '2026-05-04', personalDay: '2026-05-25' });
    expect(burnCopy(burnStatus(t, '2026-04-28'))).toBe('Location data deletes in 6 days');
    expect(burnStatus(t, '2026-05-04').locationBurned).toBe(true);
  });
  test('story board kept by default, TTL only when the group opts out', () => {
    expect(postExpireAtMs(t)).toBeNull();
    const expiring = postExpireAtMs({ ...t, burn: { ...t.burn, keepStoryBoard: false } });
    expect(new Date(expiring!).toISOString().slice(0, 10)).toBe('2026-05-25');
  });
  test('policy validation', () => {
    expect(validateBurnPolicy(DEFAULT_BURN)).toBeNull();
    expect(validateBurnPolicy({ ...DEFAULT_BURN, locationAfterDays: 40 })).toMatch(/before/);
    expect(validateBurnPolicy({ ...DEFAULT_BURN, personalAfterDays: 0 })).toMatch(/between/);
  });
});
