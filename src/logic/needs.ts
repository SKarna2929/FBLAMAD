import type { NeedFlag, PublishedNeeds } from '@/models';

/**
 * Traveler Needs. Each traveler's needs stay on their phone; what the group sees is an
 * AGGREGATE ("2 vegetarian · 1 limited mobility"). Names only appear for people who chose to
 * share them. Activities carry tags, and a tag that clashes with a group need gets a badge.
 */

export interface NeedInfo {
  label: string;
  emoji: string;
  /** Activity/item tags this need clashes with. */
  conflicts: string[];
  group: 'diet' | 'access' | 'rhythm';
}

export const NEED_INFO: Record<NeedFlag, NeedInfo> = {
  vegetarian: { label: 'Vegetarian', emoji: '🥕', conflicts: ['meat-heavy', 'seafood'], group: 'diet' },
  vegan: { label: 'Vegan', emoji: '🌱', conflicts: ['meat-heavy', 'seafood', 'dairy-heavy'], group: 'diet' },
  halal: { label: 'Halal', emoji: '🍽️', conflicts: ['pork', 'alcohol'], group: 'diet' },
  kosher: { label: 'Kosher', emoji: '🍽️', conflicts: ['pork', 'seafood'], group: 'diet' },
  'gluten-free': { label: 'Gluten-free', emoji: '🌾', conflicts: ['gluten-heavy'], group: 'diet' },
  'nut-allergy': { label: 'Nut allergy', emoji: '🥜', conflicts: ['nuts'], group: 'diet' },
  'no-alcohol': { label: 'No alcohol', emoji: '🧃', conflicts: ['alcohol'], group: 'diet' },
  'limited-mobility': { label: 'Limited mobility', emoji: '🦯', conflicts: ['stairs', 'long-walk', 'hike'], group: 'access' },
  wheelchair: { label: 'Wheelchair user', emoji: '♿', conflicts: ['stairs', 'long-walk', 'hike', 'boat'], group: 'access' },
  'early-riser': { label: 'Early riser', emoji: '🌅', conflicts: ['late-night'], group: 'rhythm' },
  kids: { label: 'Kids in the party', emoji: '🧸', conflicts: ['late-night', 'alcohol', '18+'], group: 'rhythm' },
};

export const ALL_NEEDS = Object.keys(NEED_INFO) as NeedFlag[];

export function sanitizeNeeds(raw: unknown): NeedFlag[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((f): f is NeedFlag => typeof f === 'string' && f in NEED_INFO))];
}

export interface NeedSummary {
  flag: NeedFlag;
  count: number;
  /** Only the names of people who chose to share them. */
  names: string[];
}

export function aggregateNeeds(published: PublishedNeeds[]): NeedSummary[] {
  const map = new Map<NeedFlag, NeedSummary>();
  for (const p of published) {
    for (const flag of sanitizeNeeds(p.flags)) {
      const s = map.get(flag) ?? { flag, count: 0, names: [] };
      s.count += 1;
      if (p.displayName) s.names.push(p.displayName);
      map.set(flag, s);
    }
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.flag.localeCompare(b.flag));
}

export function summaryText(summary: NeedSummary[]): string {
  if (summary.length === 0) return 'No needs shared yet';
  return summary.map((s) => `${s.count} ${NEED_INFO[s.flag].label.toLowerCase()}`).join(' · ');
}

export interface NeedConflict {
  flag: NeedFlag;
  tag: string;
  count: number;
}

/** Which group needs clash with an activity's tags. */
export function conflictsFor(tags: string[], summary: NeedSummary[]): NeedConflict[] {
  const out: NeedConflict[] = [];
  for (const s of summary) {
    const tag = NEED_INFO[s.flag].conflicts.find((t) => tags.includes(t));
    if (tag) out.push({ flag: s.flag, tag, count: s.count });
  }
  return out;
}

export function conflictText(c: NeedConflict): string {
  const who = c.count === 1 ? '1 traveler' : `${c.count} travelers`;
  return `${tagLabel(c.tag)} — ${who}: ${NEED_INFO[c.flag].label.toLowerCase()}`;
}

export function tagLabel(tag: string): string {
  const labels: Record<string, string> = {
    stairs: 'Lots of stairs',
    'long-walk': 'Long walk',
    hike: 'Hiking',
    boat: 'Boat',
    'late-night': 'Late night',
    alcohol: 'Alcohol',
    seafood: 'Seafood',
    'meat-heavy': 'Meat-heavy',
    'dairy-heavy': 'Dairy-heavy',
    'gluten-heavy': 'Gluten-heavy',
    nuts: 'Contains nuts',
    pork: 'Pork',
    '18+': '18+ only',
  };
  return labels[tag] ?? tag;
}
