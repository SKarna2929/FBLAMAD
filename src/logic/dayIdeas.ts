import type { Category, SwipeCard } from '@/models';

/**
 * Open-ended ideas that suit any town ("Lunch at a neighbourhood café"). Atlas AI uses them only
 * where it has run out of real places, so every day of the trip gets a plan, however long it is.
 * They stay cheap enough for the lowest budget, name no particular business, and never join the
 * group deck.
 */

const FILLER_PREFIX = 'fill-';

type Row = [title: string, emoji: string, category: Category, description: string, dollars: number, durationMin: number, tags?: string[]];

const ROWS = (d: string): Row[] => [
  // Mornings and afternoons
  [`Wander the old streets of ${d}`, '🚶', 'sight', 'Pick a historic quarter and follow whatever catches your eye.', 0, 90],
  ['Browse a local market', '🧺', 'shopping', 'Snacks, crafts and people-watching.', 5, 60],
  ['Relax in a local park', '🌳', 'nature', 'Bring a coffee and slow down for a while.', 0, 60],
  ['See a small museum or gallery', '🖼️', 'sight', 'The lesser-known ones are often the most fun.', 10, 90],
  ['Photo walk', '📸', 'activity', 'Everyone picks a theme, then compare the best shots.', 0, 90],
  ['Find the best view in town', '🌇', 'nature', 'A tower, a bridge or a quiet square.', 0, 60],
  ['Hunt for souvenirs', '🛍️', 'shopping', 'Look for things made nearby, not magnets.', 10, 60],
  ['Try something the locals do', '🎟️', 'activity', 'Ask at your stay what’s on this week.', 10, 90],
  ['See local architecture', '🏛️', 'sight', 'Old churches, grand stations, odd modern towers.', 0, 60],
  ['Walk by the water or a garden', '🌿', 'nature', 'An easy stroll away from the traffic.', 0, 60],
  ['Slow coffee and people-watching', '☕', 'other', 'No plans, just a good seat.', 5, 60],
  ['Explore a neighbourhood you haven’t seen', '🧭', 'sight', 'Get off a stop early and look around.', 0, 90],
  // Lunch
  ['Lunch at a neighbourhood café', '🥪', 'food', 'Go where the menu isn’t translated.', 12, 60],
  ['Picnic lunch', '🧃', 'food', 'Bread, fruit and something local from a shop.', 8, 60],
  ['Street-food lunch', '🌮', 'food', 'Join the longest queue.', 8, 45],
  ['Lunch at the market', '🍲', 'food', 'Share a few plates so everyone tries more.', 10, 60],
  ['Bakery stop', '🥐', 'food', 'A savoury thing, a sweet thing, and a bench.', 7, 45],
  // Dinner
  ['Dinner in a family-run spot', '🍽️', 'food', 'Ask what they’re proud of tonight.', 20, 90],
  [`Try a dish ${d} is known for`, '🥘', 'food', 'One regional speciality, shared.', 18, 90],
  ['Casual dinner near your stay', '🍜', 'food', 'An easy one after a full day.', 15, 75],
  ['Crew’s-choice dinner', '🎲', 'food', 'Whoever hasn’t picked yet decides.', 20, 90],
  ['Cook something together', '🍳', 'food', 'Shop local, then share the kitchen.', 10, 90],
  ['Dinner and dessert somewhere new', '🍨', 'food', 'Eat in one place, sweets in another.', 18, 90],
];

export function dayIdeas(destinationName: string, tripId: string): SwipeCard[] {
  const d = destinationName.split(',')[0].trim();
  return ROWS(d).map(([title, emoji, category, description, dollars, durationMin, tags = []], i) => ({
    id: `${FILLER_PREFIX}${i}`,
    tripId,
    title,
    emoji,
    category,
    description,
    estCostCents: dollars * 100,
    costModel: 'perPerson',
    durationMin,
    location: null,
    tags,
    imageUrl: null,
    source: { kind: 'copilot', addedBy: '' },
    createdAt: i,
    updatedAt: i,
  }));
}

export function isDayIdea(card: Pick<SwipeCard, 'id'>): boolean {
  return card.id.startsWith(FILLER_PREFIX);
}
