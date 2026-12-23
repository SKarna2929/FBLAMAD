import type { Category, ComfortTier, ItineraryItem, SwipeCard, TravelPace, TravelVibeId , NeedFlag } from '@/models';
import { createRng, hashString } from './avatar';
import { TIERS } from './comfortZone';
import type { ConsensusStatus } from './consensus';
import { minToTime, timeToMin } from './dates';
import { VIBE_CATEGORIES } from './deckBuilder';
import { NEED_INFO } from './needs';
import { checkPlacement, ScheduledItem } from './schedule';

/**
 * Atlas AI — the on-device planning assistant.
 *
 * It is NOT a chatbot: it's a transparent recommendation engine that runs entirely on the phone
 * (works offline, sends nothing anywhere). Three steps:
 *
 *   1. UNDERSTAND  parsePrompt() reads a typed or dictated description ("chill food trip, no early
 *                  mornings, my grandma's coming") and turns it into signals: interests, pace,
 *                  budget, energy, things to avoid, keywords — including simple negations
 *                  ("no museums", "not into clubs").
 *   2. RANK        rankSuggestions() scores every candidate place against the taste profile and the
 *                  group's swipes, and records the human-readable reasons behind each score.
 *   3. PLAN        buildPlan() drops the best picks into time slots that suit the traveler's pace and
 *                  energy, keeping each day inside the budget and passing the same overlap and
 *                  travel-time checks as the itinerary validator.
 */

export type CrewType = 'solo' | 'couple' | 'friends' | 'family' | 'multigen';
export type Energy = 'early' | 'balanced' | 'night';
export type AvoidId = 'stairs' | 'late-night' | 'alcohol' | 'seafood' | 'crowds' | 'hike';

export interface QuizAnswers {
  crew: CrewType;
  pace: TravelPace;
  budgetTier: ComfortTier;
  loves: Category[];
  energy: Energy;
  avoid: AvoidId[];
}

export const DEFAULT_QUIZ: QuizAnswers = { crew: 'friends', pace: 'balanced', budgetTier: 2, loves: [], energy: 'balanced', avoid: [] };

/* ───────────────────────────── 1. Understand ───────────────────────────── */

const LEXICON: { cat: Category; words: string[] }[] = [
  { cat: 'food', words: ['food', 'foodie', 'eat', 'eating', 'restaurant', 'restaurants', 'street food', 'cuisine', 'dinner', 'lunch', 'brunch', 'cafe', 'cafes', 'coffee', 'pasta', 'pizza', 'ramen', 'sushi', 'tacos', 'dessert', 'desserts', 'gelato', 'tasting', 'bakery', 'bakeries', 'snacks', 'local dishes'] },
  { cat: 'sight', words: ['museum', 'museums', 'history', 'historic', 'historical', 'art', 'culture', 'cultural', 'temple', 'temples', 'church', 'churches', 'cathedral', 'castle', 'castles', 'palace', 'palaces', 'architecture', 'ruins', 'monument', 'monuments', 'sightseeing', 'landmarks', 'landmark', 'gallery', 'galleries', 'shrine', 'shrines'] },
  { cat: 'nature', words: ['nature', 'hike', 'hikes', 'hiking', 'trail', 'trails', 'mountain', 'mountains', 'beach', 'beaches', 'ocean', 'sea', 'lake', 'lakes', 'park', 'parks', 'garden', 'gardens', 'outdoors', 'outdoor', 'sunset', 'sunsets', 'sunrise', 'views', 'view', 'waterfall', 'waterfalls', 'forest', 'scenery', 'scenic'] },
  { cat: 'nightlife', words: ['nightlife', 'party', 'parties', 'bars', 'bar', 'club', 'clubs', 'clubbing', 'drinks', 'cocktails', 'live music', 'concert', 'concerts', 'dancing', 'rooftop', 'rooftops'] },
  { cat: 'shopping', words: ['shopping', 'shop', 'shops', 'souvenirs', 'boutique', 'boutiques', 'mall', 'fashion', 'thrift', 'thrifting', 'markets', 'market'] },
  { cat: 'activity', words: ['adventure', 'adventures', 'adrenaline', 'tour', 'tours', 'class', 'classes', 'cooking class', 'kayak', 'kayaking', 'snorkel', 'snorkeling', 'diving', 'surf', 'surfing', 'bike', 'biking', 'cycling', 'boat', 'sailing', 'balloon', 'theme park', 'rides', 'activities', 'experiences'] },
  { cat: 'other', words: ['spa', 'relax', 'wellness', 'yoga', 'massage', 'hot spring', 'onsen'] },
];

const PACE_WORDS: { pace: TravelPace; words: string[] }[] = [
  { pace: 'chill', words: ['chill', 'relaxed', 'relaxing', 'slow', 'lazy', 'laid back', 'laid-back', 'easy going', 'easygoing', 'unwind', 'no rush', 'take it easy', 'low key', 'low-key'] },
  { pace: 'packed', words: ['packed', 'busy', 'see everything', 'nonstop', 'non-stop', 'action packed', 'action-packed', 'as much as possible', 'jam packed', 'jam-packed', 'every minute'] },
];

const BUDGET_WORDS: { tier: ComfortTier; words: string[] }[] = [
  { tier: 1, words: ['cheap', 'broke', 'affordable', 'low cost', 'low-cost', 'save money', 'student budget', 'frugal', 'free stuff', 'on a budget', 'tight budget', 'low budget', 'small budget', 'budget trip', 'budget friendly', 'budget-friendly'] },
  { tier: 2, words: ['moderate', 'mid range', 'mid-range', 'reasonable', 'not too pricey', 'nothing too pricey', 'normal budget'] },
  { tier: 3, words: ['comfortable', 'nice dinners', 'treat', 'moderate splurge'] },
  { tier: 4, words: ['luxury', 'luxurious', 'splurge', 'fancy', 'treat ourselves', 'bougie', 'five star', '5 star', 'high end', 'high-end', 'money is no object'] },
];

const ENERGY_WORDS: { energy: Energy; words: string[] }[] = [
  { energy: 'early', words: ['early bird', 'early riser', 'morning person', 'early mornings', 'up early', 'catch the sunrise', 'sunrise'] },
  { energy: 'night', words: ['night owl', 'sleep in', 'sleeping in', 'late nights', 'no early mornings', 'not a morning person', 'stay up late', 'late start'] },
];

const AVOID_WORDS: { avoid: string[]; words: string[]; label: string }[] = [
  { avoid: ['stairs', 'long-walk', 'hike'], words: ['no stairs', 'wheelchair', 'mobility', 'grandma', 'grandpa', 'grandmother', 'grandfather', 'grandparents', 'elderly', 'bad knees', 'cane', 'walker', 'not much walking', "can't walk far"], label: 'Easy on the legs' },
  { avoid: ['late-night', 'alcohol', '18+'], words: ['kids', 'kid', 'children', 'toddler', 'toddlers', 'baby', 'family friendly', 'family-friendly'], label: 'Kid-friendly' },
  { avoid: ['alcohol'], words: ['no alcohol', 'sober', "don't drink", 'dont drink', 'not drinking', 'alcohol free', 'alcohol-free', 'halal'], label: 'No alcohol' },
  { avoid: ['meat-heavy', 'seafood'], words: ['vegetarian', 'veggie', 'no meat'], label: 'Vegetarian' },
  { avoid: ['meat-heavy', 'seafood', 'dairy-heavy'], words: ['vegan', 'plant based', 'plant-based'], label: 'Vegan' },
  { avoid: ['seafood'], words: ['no seafood', 'shellfish', 'allergic to fish', 'hate seafood'], label: 'No seafood' },
  { avoid: ['hike'], words: ['no hiking', 'hate hiking', 'no hikes'], label: 'No hiking' },
  { avoid: ['boat'], words: ['seasick', 'no boats', 'hate boats'], label: 'No boats' },
];

const CREW_WORDS: { crew: CrewType; words: string[] }[] = [
  { crew: 'multigen', words: ['grandma', 'grandpa', 'grandparents', 'three generations', 'whole family'] },
  { crew: 'family', words: ['family', 'kids', 'children', 'parents', 'mom and dad', 'my mom', 'my dad'] },
  { crew: 'couple', words: ['couple', 'partner', 'girlfriend', 'boyfriend', 'wife', 'husband', 'honeymoon', 'romantic', 'anniversary', 'date'] },
  { crew: 'solo', words: ['solo', 'by myself', 'alone', 'just me'] },
  { crew: 'friends', words: ['friends', 'crew', 'squad', 'group trip', 'besties', 'the boys', 'the girls', 'classmates', 'team'] },
];

const NEGATORS = ['no', 'not', 'without', 'hate', 'avoid', 'skip', "don't", 'dont', 'never', 'less', 'zero', 'nothing'];
const STOPWORDS = new Set(
  'the a an and or but of to in on for with at by from into about over after before this that these those want wanna would like love really very just some lots lot much many more most trip travel go going we our us my me i you your they them their be is are was were been have has had do does did can could should will shall may might also plus get got see seeing visit visiting day days week time place places thing things good great nice cool fun best maybe kind sort around there here near'.split(' '),
);

export interface PromptSignals {
  loves: Partial<Record<Category, number>>;
  pace?: TravelPace;
  budgetTier?: ComfortTier;
  energy?: Energy;
  crew?: CrewType;
  avoidTags: string[];
  /** Specific words to look for in place names ("ramen", "eiffel", "sunset"). */
  keywords: string[];
  /** What the app "heard", as chips: "🍜 Food", "🐢 Relaxed", "$ Budget"… */
  heard: { emoji: string; label: string }[];
}

const CAT_CHIP: Record<Category, { emoji: string; label: string }> = {
  food: { emoji: '🍜', label: 'Food' },
  sight: { emoji: '🏛️', label: 'Culture & sights' },
  nature: { emoji: '🌿', label: 'Nature' },
  nightlife: { emoji: '🌙', label: 'Nightlife' },
  shopping: { emoji: '🛍️', label: 'Shopping' },
  activity: { emoji: '🎟️', label: 'Activities' },
  other: { emoji: '🧖', label: 'Wellness' },
};

function normalize(text: string): string {
  return ` ${text.toLowerCase().replace(/[’`]/g, "'").replace(/[^a-z0-9'\s-]/g, ' ').replace(/\s+/g, ' ').trim()} `;
}

/** Finds `phrase` as whole words; returns the index of each hit in the normalized text. */
function hits(text: string, phrase: string): number[] {
  const out: number[] = [];
  const needle = ` ${phrase} `;
  let i = text.indexOf(needle);
  while (i >= 0) {
    out.push(i);
    i = text.indexOf(needle, i + 1);
  }
  return out;
}

/** True when one of the 3 words before position `i` is a negator ("no museums", "not into clubs"). */
function negated(text: string, i: number): boolean {
  const before = text.slice(0, i).trim().split(' ').slice(-3);
  return before.some((w) => NEGATORS.includes(w));
}

export function parsePrompt(raw: string): PromptSignals {
  const text = normalize(raw);
  const signals: PromptSignals = { loves: {}, avoidTags: [], keywords: [], heard: [] };
  if (text.trim().length === 0) return signals;

  // Avoid-phrases first ("no seafood" must not count as liking seafood).
  const avoidLabels: string[] = [];
  for (const a of AVOID_WORDS) {
    if (a.words.some((w) => hits(text, w).length > 0)) {
      signals.avoidTags.push(...a.avoid);
      avoidLabels.push(a.label);
    }
  }

  for (const { cat, words } of LEXICON) {
    let score = 0;
    for (const w of words) {
      for (const i of hits(text, w)) score += negated(text, i) ? -1 : 1;
    }
    if (score !== 0) signals.loves[cat] = Math.max(-1, Math.min(2, score));
  }

  for (const p of PACE_WORDS) if (p.words.some((w) => hits(text, w).length > 0)) signals.pace = p.pace;
  for (const b of BUDGET_WORDS) if (b.words.some((w) => hits(text, w).length > 0)) signals.budgetTier = b.tier;
  for (const e of ENERGY_WORDS) if (e.words.some((w) => hits(text, w).length > 0)) signals.energy = e.energy;
  for (const c of CREW_WORDS) {
    if (c.words.some((w) => hits(text, w).length > 0)) {
      signals.crew = c.crew;
      break;
    }
  }
  if (signals.crew === 'multigen') signals.avoidTags.push('stairs', 'long-walk', 'hike');
  signals.avoidTags = [...new Set(signals.avoidTags)];

  const lexiconWords = new Set(LEXICON.flatMap((l) => l.words));
  signals.keywords = [...new Set(text.trim().split(' '))].filter((w) => w.length >= 4 && !STOPWORDS.has(w) && !NEGATORS.includes(w) && !lexiconWords.has(w)).slice(0, 12);

  // What we heard, in a friendly order.
  for (const [cat, v] of Object.entries(signals.loves) as [Category, number][]) {
    if (v > 0) signals.heard.push(CAT_CHIP[cat]);
    else signals.heard.push({ emoji: '🚫', label: `Less ${CAT_CHIP[cat].label.toLowerCase()}` });
  }
  if (signals.pace) signals.heard.push(signals.pace === 'chill' ? { emoji: '🐢', label: 'Relaxed pace' } : { emoji: '⚡', label: 'Packed days' });
  if (signals.budgetTier) signals.heard.push({ emoji: '💵', label: `${TIERS[signals.budgetTier].symbol} budget` });
  if (signals.energy) signals.heard.push(signals.energy === 'early' ? { emoji: '🌅', label: 'Early starts' } : { emoji: '🌙', label: 'Late starts' });
  if (signals.crew) signals.heard.push({ emoji: CREW_INFO[signals.crew].emoji, label: CREW_INFO[signals.crew].label });
  for (const l of avoidLabels) signals.heard.push({ emoji: '🛡️', label: l });
  return signals;
}

export const CREW_INFO: Record<CrewType, { emoji: string; label: string }> = {
  solo: { emoji: '🎒', label: 'Solo' },
  couple: { emoji: '💞', label: 'Couple' },
  friends: { emoji: '👯', label: 'Friends' },
  family: { emoji: '👨‍👩‍👧', label: 'Family with kids' },
  multigen: { emoji: '👵', label: 'With grandparents' },
};

/* ───────────────────────────── Taste profile ───────────────────────────── */

export interface TasteProfile {
  weights: Record<Category, number>;
  pace: TravelPace;
  budgetTier: ComfortTier;
  energy: Energy;
  crew: CrewType;
  avoidTags: string[];
  keywords: string[];
}

const ALL_CATS: Category[] = ['food', 'sight', 'nature', 'nightlife', 'shopping', 'activity', 'other'];

export function buildProfile(input: {
  quiz?: Partial<QuizAnswers> | null;
  prompt?: PromptSignals | null;
  vibes?: TravelVibeId[];
  needs?: NeedFlag[];
  /** The group's comfort zone caps the budget even if you'd spend more. */
  groupTier?: ComfortTier | null;
}): TasteProfile {
  const quiz = { ...DEFAULT_QUIZ, ...(input.quiz ?? {}) };
  const prompt = input.prompt;
  const weights = Object.fromEntries(ALL_CATS.map((c) => [c, 0.2])) as Record<Category, number>;
  for (const v of input.vibes ?? []) for (const c of VIBE_CATEGORIES[v] ?? []) weights[c] += 0.4;
  for (const c of input.quiz?.loves ?? []) weights[c] += 1;
  for (const [c, v] of Object.entries(prompt?.loves ?? {}) as [Category, number][]) weights[c] = Math.max(-1, weights[c] + v * 0.7);

  const avoid = new Set<string>(prompt?.avoidTags ?? []);
  for (const a of input.quiz?.avoid ?? []) {
    if (a === 'stairs') ['stairs', 'long-walk'].forEach((t) => avoid.add(t));
    else if (a === 'crowds') avoid.add('crowds');
    else avoid.add(a);
  }
  for (const n of input.needs ?? []) for (const t of NEED_INFO[n]?.conflicts ?? []) avoid.add(t);
  const crew = prompt?.crew ?? quiz.crew;
  if (crew === 'family') ['late-night', 'alcohol', '18+'].forEach((t) => avoid.add(t));
  if (crew === 'multigen') ['stairs', 'long-walk', 'hike', 'late-night'].forEach((t) => avoid.add(t));

  const wanted = prompt?.budgetTier ?? quiz.budgetTier;
  const budgetTier = (input.groupTier ? Math.min(wanted, input.groupTier) : wanted) as ComfortTier;

  return {
    weights,
    pace: prompt?.pace ?? quiz.pace,
    budgetTier,
    energy: prompt?.energy ?? quiz.energy,
    crew,
    avoidTags: [...avoid],
    keywords: prompt?.keywords ?? [],
  };
}

/** Short chips that summarise the profile ("🍜 Food · 🐢 Relaxed · $$"). */
export function profileChips(p: TasteProfile): { emoji: string; label: string }[] {
  const top = (Object.entries(p.weights) as [Category, number][])
    .filter(([, w]) => w >= 0.8)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([c]) => CAT_CHIP[c]);
  return [
    ...top,
    { emoji: p.pace === 'chill' ? '🐢' : p.pace === 'packed' ? '⚡' : '⚖️', label: p.pace === 'chill' ? 'Relaxed' : p.pace === 'packed' ? 'Packed' : 'Balanced' },
    { emoji: '💵', label: `${TIERS[p.budgetTier].symbol} ${TIERS[p.budgetTier].label}` },
    { emoji: p.energy === 'early' ? '🌅' : p.energy === 'night' ? '🌙' : '☀️', label: p.energy === 'early' ? 'Early bird' : p.energy === 'night' ? 'Night owl' : 'Flexible hours' },
    CREW_INFO[p.crew],
  ];
}

/* ───────────────────────────── 2. Rank ───────────────────────────── */

export interface Suggestion {
  card: SwipeCard;
  score: number;
  reasons: string[];
  perPersonCents: number;
}

export interface RankContext {
  memberCount: number;
  /** Group consensus per card id (from the swipe deck). */
  consensus?: Map<string, ConsensusStatus>;
  seed?: number;
  /** The cards arrive best-known first, so the leading ones (the Louvre) get a head start. */
  famousFirst?: boolean;
}

/** Budget per single activity: half the tier's daily cap (so a day can hold more than one plan). */
export function activityBudgetCents(tier: ComfortTier): number {
  const max = TIERS[tier].maxCents;
  return max == null ? Number.POSITIVE_INFINITY : Math.round(max * 0.6);
}

export function rankSuggestions(cards: SwipeCard[], profile: TasteProfile, ctx: RankContext): Suggestion[] {
  const out: Suggestion[] = [];
  for (const [position, card] of cards.entries()) {
    const status = ctx.consensus?.get(card.id);
    if (status === 'vetoed' || status === 'rejected') continue;
    const perPerson = card.costModel === 'shared' ? Math.ceil(card.estCostCents / Math.max(1, ctx.memberCount)) : card.estCostCents;
    const reasons: { w: number; text: string }[] = [];
    let score = 1;

    const w = profile.weights[card.category] ?? 0;
    score += 2 * w;
    if (w >= 0.8) reasons.push({ w: 2 * w, text: `You love ${CAT_CHIP[card.category].label.toLowerCase()}` });
    if (w < 0) score -= 2;

    const hay = normalize(`${card.title} ${card.description ?? ''}`);
    const matched = profile.keywords.filter((k) => hay.includes(k.length > 4 ? k.slice(0, -1) : k));
    if (matched.length) {
      score += 1.5 * matched.length;
      reasons.push({ w: 1.5 * matched.length, text: `Matches “${matched[0]}”` });
    }

    const clash = card.tags.find((t) => profile.avoidTags.includes(t));
    if (clash) score -= 6;

    const cap = activityBudgetCents(profile.budgetTier);
    if (perPerson > cap) score -= 3;
    else if (perPerson === 0) {
      score += 0.3;
      reasons.push({ w: 0.3, text: 'Free' });
    } else if (profile.budgetTier <= 2 && perPerson <= cap / 2) {
      score += 0.3;
      reasons.push({ w: 0.3, text: `Fits your ${TIERS[profile.budgetTier].symbol} budget` });
    }

    if (status === 'mustDo') {
      score += 3;
      reasons.push({ w: 3, text: 'A group must-do' });
    } else if (status === 'matched') {
      score += 2;
      reasons.push({ w: 2, text: 'The crew matched on it' });
    }

    if (profile.energy === 'night' && card.category === 'nightlife') score += 0.8;
    if (profile.pace === 'chill' && card.durationMin <= 150) score += 0.3;
    if (profile.crew === 'friends' && (card.category === 'activity' || card.category === 'nightlife')) score += 0.3;
    if (profile.crew === 'couple' && /sunset|view|dinner|garden|boat|wine/i.test(card.title)) {
      score += 0.6;
      reasons.push({ w: 0.6, text: 'Romantic pick' });
    }
    if ((profile.crew === 'family' || profile.crew === 'multigen') && card.category === 'nightlife') score -= 2;
    if (card.imageUrl) score += 0.1;
    if (ctx.famousFirst) score += Math.max(0, 1.5 - position * 0.1);

    // Seeded jitter: "Shuffle" gives a different but still sensible plan.
    const jitter = (createRng(hashString(`${ctx.seed ?? 0}:${card.id}`))() - 0.5) * 0.8;
    score += jitter;

    out.push({ card, score, perPersonCents: perPerson, reasons: reasons.sort((a, b) => b.w - a.w).slice(0, 2).map((r) => r.text) });
  }
  return out.sort((a, b) => b.score - a.score || a.card.title.localeCompare(b.card.title));
}

/* ───────────────────────────── 3. Plan ───────────────────────────── */

type SlotKind = 'explore' | 'meal' | 'evening' | 'late';

interface Slot {
  start: number;
  kind: SlotKind;
}

const SLOTS: Record<TravelPace, Slot[]> = {
  chill: [
    { start: 10 * 60 + 30, kind: 'explore' },
    { start: 13 * 60, kind: 'meal' },
    { start: 16 * 60, kind: 'explore' },
    { start: 19 * 60 + 30, kind: 'evening' },
  ],
  balanced: [
    { start: 9 * 60 + 30, kind: 'explore' },
    { start: 12 * 60 + 30, kind: 'meal' },
    { start: 14 * 60 + 30, kind: 'explore' },
    { start: 17 * 60, kind: 'explore' },
    { start: 19 * 60 + 30, kind: 'evening' },
  ],
  packed: [
    { start: 8 * 60 + 30, kind: 'explore' },
    { start: 11 * 60, kind: 'explore' },
    { start: 13 * 60, kind: 'meal' },
    { start: 14 * 60 + 30, kind: 'explore' },
    { start: 17 * 60, kind: 'explore' },
    { start: 19 * 60 + 30, kind: 'evening' },
    { start: 22 * 60, kind: 'late' },
  ],
};

const STOPS_PER_DAY: Record<TravelPace, number> = { chill: 3, balanced: 4, packed: 6 };

function fits(slot: SlotKind, card: SwipeCard, energy: Energy): boolean {
  if (slot === 'meal') return card.category === 'food';
  if (slot === 'late') return card.category === 'nightlife';
  if (slot === 'evening') return card.category === 'food' || card.category === 'nightlife' || (energy !== 'night' && card.category === 'nature' && /sunset|view/i.test(card.title));
  return card.category !== 'nightlife' && card.category !== 'food';
}

/** "Dinner at…" belongs in the evening and "Slow morning…" in the morning, whatever slot is free. */
export function suitsTime(title: string, startMinute: number): boolean {
  if (/\b(dinner|evening|night|sunset|aperitivo)\b/i.test(title)) return startMinute >= 16 * 60;
  if (/\b(breakfast|brunch|morning|sunrise)\b/i.test(title)) return startMinute < 12 * 60;
  if (/\blunch\b/i.test(title)) return startMinute >= 11 * 60 && startMinute < 16 * 60;
  return true;
}

export interface PlannedStop {
  card: SwipeCard;
  startTime: string;
  reasons: string[];
  perPersonCents: number;
}

export interface DayPlan {
  day: string;
  stops: PlannedStop[];
  totalPerPersonCents: number;
  theme: { emoji: string; label: string };
}

const THEMES: Record<Category, { emoji: string; label: string }> = {
  food: { emoji: '🍜', label: 'Food crawl day' },
  sight: { emoji: '🏛️', label: 'Culture day' },
  nature: { emoji: '🌿', label: 'Outdoors day' },
  nightlife: { emoji: '🌙', label: 'Late-night day' },
  shopping: { emoji: '🛍️', label: 'Markets & shopping' },
  activity: { emoji: '🎟️', label: 'Adventure day' },
  other: { emoji: '🧖', label: 'Recharge day' },
};

/** What to fill first, so even a relaxed day gets something to do, lunch and dinner. */
function slotOrder(pace: TravelPace): Slot[] {
  const slots = SLOTS[pace];
  const explore = slots.filter((s) => s.kind === 'explore');
  const rest = (['meal', 'evening', 'late'] as SlotKind[]).flatMap((k) => slots.filter((s) => s.kind === k));
  return [explore[0], ...rest, ...explore.slice(1)];
}

const NUDGES = [0, 30, 60, 90, -30];

/**
 * Greedy day planner. It works across the whole trip one slot at a time (everyone's morning, then
 * every lunch, …) so the best places are spread over all the days instead of used up on the first
 * few. Each slot takes the best unused suggestion that suits it; when none does, one of the
 * open-ended `fillers` (see dayIdeas.ts) keeps the day from being left empty, repeating as little as
 * possible. Every stop must keep the day's per-person total inside the budget tier and pass
 * checkPlacement: no overlaps with what's already planned, and enough travel time between places.
 */
export function buildPlan(days: string[], suggestions: Suggestion[], existing: ItineraryItem[], profile: TasteProfile, fillers: Suggestion[] = []): DayPlan[] {
  const active = existing.filter((i) => i.status !== 'cancelled');
  const used = new Set(active.filter((i) => i.cardId).map((i) => i.cardId));
  const dayCap = TIERS[profile.budgetTier].maxCents ?? Number.POSITIVE_INFINITY;
  const shift = profile.energy === 'early' ? -60 : profile.energy === 'night' ? 60 : 0;
  const drafts = days.map((day) => ({ day, placed: [] as ScheduledItem[], stops: [] as PlannedStop[], total: 0 }));
  const fillerUses = new Map<string, number>();
  for (const f of fillers) fillerUses.set(f.card.id, active.filter((i) => i.title === f.card.title).length);
  const safeFillers = fillers.filter((f) => !f.card.tags.some((t) => profile.avoidTags.includes(t)));

  type Draft = (typeof drafts)[number];
  const tryPlace = (draft: Draft, s: Suggestion, start: number, id: string): boolean => {
    if (draft.total + s.perPersonCents > dayCap || !suitsTime(s.card.title, start)) return false;
    const candidate = {
      id: `plan-${id}`,
      tripId: s.card.tripId,
      title: s.card.title,
      emoji: s.card.emoji,
      kind: s.card.category === 'food' ? 'food' : 'activity',
      status: 'proposed',
      day: draft.day,
      startTime: minToTime(start),
      durationMin: s.card.durationMin,
      location: s.card.location ?? null,
      travelMode: 'transit',
      rsvp: {},
      tags: s.card.tags,
      proposedBy: 'copilot',
      createdAt: 0,
      updatedAt: 0,
    } as ScheduledItem;
    if (checkPlacement(candidate, [...existing, ...draft.placed])) return false;
    draft.placed.push(candidate);
    draft.total += s.perPersonCents;
    draft.stops.push({ card: { ...s.card, id }, startTime: candidate.startTime, reasons: s.reasons, perPersonCents: s.perPersonCents });
    return true;
  };

  for (const slot of slotOrder(profile.pace)) {
    const base = Math.max(7 * 60, Math.min(22 * 60 + 30, slot.start + (slot.kind === 'explore' ? shift : slot.kind === 'late' ? 0 : Math.round(shift / 2))));
    // On time first, then nudged around existing plans: up to 90 min later, then 30 min earlier.
    const starts = NUDGES.map((n) => base + n).filter((t) => t >= 7 * 60 && t <= 22 * 60 + 30);
    for (const draft of drafts) {
      if (draft.stops.length >= STOPS_PER_DAY[profile.pace]) continue;
      const real = () =>
        starts.some((start) =>
          suggestions.some((s) => {
            if (used.has(s.card.id) || s.score < 1 || !fits(slot.kind, s.card, profile.energy)) return false;
            if (!tryPlace(draft, s, start, s.card.id)) return false;
            used.add(s.card.id);
            return true;
          }),
        );
      const filler = () => {
        const today = new Set(draft.stops.map((s) => s.card.title));
        const options = safeFillers
          .filter((f) => !today.has(f.card.title) && fillerSlot(f.card) === slot.kind)
          .sort((a, b) => fillerUses.get(a.card.id)! - fillerUses.get(b.card.id)! || b.score - a.score);
        return starts.some((start) =>
          options.some((f) => {
            if (!tryPlace(draft, f, start, `${f.card.id}-${draft.day}`)) return false;
            fillerUses.set(f.card.id, fillerUses.get(f.card.id)! + 1);
            return true;
          }),
        );
      };
      if (!real()) filler();
    }
  }

  return drafts.map(({ day, stops, total }) => {
    stops.sort((a, b) => timeToMin(a.startTime) - timeToMin(b.startTime));
    const counts = new Map<Category, number>();
    for (const st of stops) if (st.card.category !== 'food') counts.set(st.card.category, (counts.get(st.card.category) ?? 0) + 1);
    const topCat = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? (stops.length ? 'food' : 'other');
    return { day, stops, totalPerPersonCents: total, theme: stops.length ? THEMES[topCat] : { emoji: '🌤️', label: 'Free day' } };
  });
}

/** Lunch ideas are the quick ones; dinner ideas take 75 minutes or more. */
function fillerSlot(card: SwipeCard): SlotKind {
  if (card.category !== 'food') return 'explore';
  return card.durationMin >= 75 ? 'evening' : 'meal';
}

/** Everything the plan would add, flattened (for "Add to itinerary"). */
export function planStops(plan: DayPlan[]): { day: string; stop: PlannedStop }[] {
  return plan.flatMap((d) => d.stops.map((stop) => ({ day: d.day, stop })));
}
