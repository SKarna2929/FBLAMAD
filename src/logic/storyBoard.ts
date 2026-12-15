import type { StoryItem, Trip } from '@/models';
import { addDays, diffDays, formatDay, isoFromEpoch } from './dates';

/**
 * The Story Board: everyone's photos, check-ins and notes, auto-sorted by when they happened
 * and grouped into "Day 2 · Trastevere" chapters.
 */

export interface StoryDay {
  day: string;
  /** 1-based day of the trip, or null for before/after-trip posts. */
  dayNumber: number | null;
  title: string;
  places: string[];
  items: StoryItem[];
}

export function groupStory(posts: StoryItem[], trip: Pick<Trip, 'startDate' | 'endDate'>): StoryDay[] {
  const byDay = new Map<string, StoryItem[]>();
  for (const p of [...posts].sort((a, b) => a.takenAt - b.takenAt || a.createdAt - b.createdAt)) {
    const list = byDay.get(p.day) ?? [];
    list.push(p);
    byDay.set(p.day, list);
  }
  return [...byDay.keys()].sort().map((day) => {
    const items = byDay.get(day)!;
    const n = diffDays(trip.startDate, day) + 1;
    const inTrip = day >= trip.startDate && day <= trip.endDate;
    const places = [...new Set(items.map((i) => i.placeName).filter((p): p is string => !!p))];
    const head = inTrip ? `Day ${n}` : formatDay(day);
    return { day, dayNumber: inTrip ? n : null, title: places.length ? `${head} · ${places[0]}` : head, places, items };
  });
}

/** Posts more than a day outside the trip are allowed but flagged (a warning, not an error). */
export function isOutsideTrip(takenAt: number, trip: Pick<Trip, 'startDate' | 'endDate'>): boolean {
  const day = isoFromEpoch(takenAt);
  return day < addDays(trip.startDate, -1) || day > addDays(trip.endDate, 1);
}

export interface RecapStats {
  days: number;
  photos: number;
  checkins: number;
  places: number;
  contributors: number;
}

export function recapStats(posts: StoryItem[], trip: Pick<Trip, 'startDate' | 'endDate'>): RecapStats {
  return {
    days: diffDays(trip.startDate, trip.endDate) + 1,
    photos: posts.filter((p) => p.kind === 'photo').length,
    checkins: posts.filter((p) => p.kind === 'checkin').length,
    places: new Set(posts.map((p) => p.placeName).filter(Boolean)).size,
    contributors: new Set(posts.map((p) => p.authorUid)).size,
  };
}
