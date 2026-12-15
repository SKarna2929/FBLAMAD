import type { Category, CostModel, CoverKey, DestinationKey, Place, SwipeCard } from '@/models';

/**
 * Bundled destination catalogs — the starting Swipe to Shape deck for a new trip. Written for
 * this app (descriptions are our own); prices are rough per-person estimates in USD cents, or
 * the whole group's cost for `shared` items. Coordinates power the travel-time validator.
 */

export interface CatalogCard {
  title: string;
  emoji: string;
  category: Category;
  description: string;
  estCostCents: number;
  costModel: CostModel;
  durationMin: number;
  location: Place | null;
  tags: string[];
}

export interface Destination {
  key: DestinationKey;
  name: string;
  country: string;
  cover: CoverKey;
  blurb: string;
}

export const DESTINATIONS: Destination[] = [
  { key: 'rome', name: 'Rome', country: 'Italy', cover: 'rome', blurb: 'Ruins, pasta and golden-hour piazzas' },
  { key: 'kyoto', name: 'Kyoto', country: 'Japan', cover: 'kyoto', blurb: 'Temples, tea and cherry blossoms' },
  { key: 'amalfi', name: 'Amalfi Coast', country: 'Italy', cover: 'amalfi', blurb: 'Cliffside towns and boat days' },
  { key: 'cappadocia', name: 'Cappadocia', country: 'Türkiye', cover: 'cappadocia', blurb: 'Balloons over fairy chimneys' },
  { key: 'maldives', name: 'Maldives', country: 'Maldives', cover: 'maldives', blurb: 'Lagoons, reefs and sandbanks' },
];

export function destinationFor(key: DestinationKey): Destination | null {
  return DESTINATIONS.find((d) => d.key === key) ?? null;
}

/** Best-effort match of free text ("rome, italy") to a bundled catalog. */
export function matchDestination(text: string): DestinationKey {
  const t = text.trim().toLowerCase();
  if (!t) return 'other';
  for (const d of DESTINATIONS) {
    if (t.includes(d.name.toLowerCase()) || t.includes(d.key)) return d.key;
  }
  if (t.includes('amalfi') || t.includes('positano')) return 'amalfi';
  if (t.includes('goreme') || t.includes('göreme')) return 'cappadocia';
  if (t.includes('male') && t.includes('mald')) return 'maldives';
  return 'other';
}

const p = (name: string, lat?: number, lng?: number): Place => (lat == null ? { name } : { name, lat, lng });

const c = (
  title: string,
  emoji: string,
  category: Category,
  description: string,
  dollars: number,
  durationMin: number,
  location: Place | null,
  tags: string[] = [],
  costModel: CostModel = 'perPerson',
): CatalogCard => ({ title, emoji, category, description, estCostCents: dollars * 100, costModel, durationMin, location, tags });

export const CATALOGS: Record<DestinationKey, CatalogCard[]> = {
  rome: [
    c('Colosseum & Forum tour', '🏟️', 'sight', 'Skip-the-line entry to the arena and a walk through the Roman Forum.', 30, 180, p('Colosseum', 41.8902, 12.4922), ['long-walk', 'stairs']),
    c('Vatican Museums', '🎨', 'sight', 'Raphael Rooms and the Sistine Chapel — go early to beat the crowds.', 35, 180, p('Vatican Museums', 41.9065, 12.4536), ['long-walk']),
    c('Trastevere food walk', '🍝', 'food', 'Supplì, cacio e pepe and wine in Rome’s most charming neighbourhood.', 85, 180, p('Trastevere', 41.8897, 12.47), ['meat-heavy', 'alcohol']),
    c('Pasta-making class', '👩‍🍳', 'activity', 'Make fettuccine and ravioli from scratch, then eat your work.', 70, 150, p('Campo de’ Fiori kitchen', 41.8956, 12.4722), ['gluten-heavy']),
    c('Borghese Gallery', '🗿', 'sight', 'Bernini sculptures in a villa surrounded by gardens. Timed tickets.', 25, 120, p('Galleria Borghese', 41.9142, 12.4922)),
    c('Sunset at Gianicolo', '🌇', 'nature', 'The best free view over Rome’s domes at golden hour.', 0, 60, p('Gianicolo Terrace', 41.8919, 12.461), ['stairs']),
    c('Vespa tour', '🛵', 'activity', 'Ride pillion through the city with a local driver.', 95, 180, p('Piazza Venezia', 41.8959, 12.4826)),
    c('Gelato crawl', '🍨', 'food', 'Three of the city’s best gelaterias in one evening stroll.', 15, 90, p('Pantheon', 41.8986, 12.4769)),
    c('Rooftop aperitivo', '🍹', 'nightlife', 'Spritzes and snacks above the rooftops of the centro storico.', 40, 120, p('Rooftop near Trevi', 41.9009, 12.4833), ['alcohol', 'late-night']),
    c('Catacombs of San Callisto', '🕯️', 'sight', 'Underground early-Christian tunnels on the Appian Way.', 20, 90, p('Appian Way', 41.859, 12.511), ['stairs']),
    c('Campo de’ Fiori market', '🧺', 'shopping', 'Morning market for spices, pasta and picnic supplies.', 20, 60, p('Campo de’ Fiori', 41.8956, 12.4722)),
    c('Villa pool day', '🏊', 'activity', 'Rent a villa with a pool outside the city for the day — cost is split by whoever comes.', 600, 300, p('Villa on the Appia Antica', 41.835, 12.535), [], 'shared'),
  ],
  kyoto: [
    c('Fushimi Inari sunrise hike', '⛩️', 'nature', 'Thousands of vermilion gates, almost empty at dawn.', 0, 150, p('Fushimi Inari Taisha', 34.9671, 135.7727), ['hike', 'stairs']),
    c('Arashiyama bamboo grove', '🎋', 'nature', 'Walk the bamboo path, then the river and monkey park.', 0, 90, p('Arashiyama', 35.017, 135.6713), ['long-walk']),
    c('Kinkaku-ji Golden Pavilion', '🏯', 'sight', 'The gold-leaf temple reflected in its pond.', 4, 60, p('Kinkaku-ji', 35.0394, 135.7292)),
    c('Nishiki Market tasting', '🍢', 'food', '“Kyoto’s kitchen”: skewers, pickles, matcha sweets.', 30, 90, p('Nishiki Market', 35.005, 135.7649), ['seafood']),
    c('Tea ceremony', '🍵', 'activity', 'A traditional matcha ceremony in a machiya townhouse.', 45, 90, p('Gion tea house', 35.0037, 135.7788)),
    c('Gion evening walk', '🏮', 'sight', 'Lantern-lit lanes of the old geisha district.', 0, 90, p('Gion', 35.0037, 135.7752)),
    c('Kaiseki dinner', '🍱', 'food', 'A seasonal multi-course dinner — the splurge night.', 150, 150, p('Pontocho', 35.0063, 135.7712), ['seafood']),
    c('Fushimi sake tasting', '🍶', 'nightlife', 'Taste local sake at historic breweries.', 35, 90, p('Fushimi brewery district', 34.9327, 135.7608), ['alcohol']),
    c('Kiyomizu-dera', '🛕', 'sight', 'The wooden stage temple with views across the city.', 4, 90, p('Kiyomizu-dera', 34.9949, 135.785), ['stairs']),
    c('Kimono photo walk', '👘', 'activity', 'Rent a kimono and stroll Ninenzaka for photos.', 40, 180, p('Ninenzaka', 34.9967, 135.78), ['long-walk']),
    c('Philosopher’s Path', '🌸', 'nature', 'A canal-side walk lined with cherry trees.', 0, 60, p('Philosopher’s Path', 35.027, 135.7948)),
    c('Ramen in Pontocho', '🍜', 'food', 'Slurp-worthy bowls in a narrow riverside alley.', 15, 60, p('Pontocho Alley', 35.0063, 135.7712), ['meat-heavy']),
  ],
  amalfi: [
    c('Private boat day', '🛥️', 'activity', 'Cruise the coast, swim in grottoes — split by whoever comes.', 900, 360, p('Positano marina', 40.628, 14.485), ['boat'], 'shared'),
    c('Path of the Gods hike', '🥾', 'nature', 'The famous cliff-top trail from Bomerano to Nocelle.', 0, 240, p('Bomerano', 40.625, 14.515), ['hike', 'stairs', 'long-walk']),
    c('Limoncello tasting', '🍋', 'nightlife', 'Lemon groves and a tasting of the local liqueur.', 20, 60, p('Amalfi town', 40.634, 14.6027), ['alcohol']),
    c('Positano beach day', '🏖️', 'nature', 'Sunbeds on Spiaggia Grande under the pastel houses.', 35, 240, p('Spiaggia Grande', 40.6281, 14.485)),
    c('Ravello gardens', '🌺', 'sight', 'Villa Rufolo’s terraces high above the sea.', 10, 90, p('Villa Rufolo', 40.6491, 14.6116), ['stairs']),
    c('Seafood dinner on the water', '🦐', 'food', 'Catch of the day on a terrace over the waves.', 80, 120, p('Amalfi waterfront', 40.633, 14.602), ['seafood', 'alcohol']),
    c('Vietri ceramics shopping', '🏺', 'shopping', 'Hand-painted plates and tiles from the ceramic town.', 40, 120, p('Vietri sul Mare', 40.672, 14.729)),
    c('Capri day trip', '⛴️', 'activity', 'Ferry to Capri for the Blue Grotto and Anacapri.', 120, 480, p('Capri', 40.5532, 14.2222), ['boat', 'long-walk']),
    c('Pizza class', '🍕', 'activity', 'Learn Neapolitan dough and wood-fired baking.', 65, 150, p('Amalfi kitchen', 40.634, 14.6027), ['gluten-heavy']),
    c('Sunset aperitivo', '🥂', 'nightlife', 'Spritz o’clock on a cliff-edge bar.', 30, 90, p('Positano cliff bar', 40.6285, 14.4855), ['alcohol', 'late-night']),
  ],
  cappadocia: [
    c('Sunrise balloon ride', '🎈', 'activity', 'Float over the fairy chimneys as the sun comes up.', 250, 180, p('Göreme launch field', 38.6431, 34.8289)),
    c('Red Valley sunset hike', '🌄', 'nature', 'Rose-coloured rock and a sunset viewpoint.', 0, 150, p('Red Valley', 38.66, 34.85), ['hike']),
    c('Derinkuyu underground city', '🕳️', 'sight', 'Eight levels of tunnels carved deep into the rock.', 15, 120, p('Derinkuyu', 38.3736, 34.7347), ['stairs']),
    c('Göreme Open-Air Museum', '⛪', 'sight', 'Rock-cut churches with thousand-year-old frescoes.', 20, 120, p('Göreme Open-Air Museum', 38.64, 34.846), ['stairs']),
    c('Avanos pottery workshop', '🏺', 'activity', 'Throw a pot on a kick wheel with a master potter.', 30, 120, p('Avanos', 38.715, 34.848)),
    c('Turkish night show', '💃', 'nightlife', 'Folk dancing and live music in a cave venue.', 60, 180, p('Göreme', 38.6431, 34.8289), ['late-night', 'alcohol']),
    c('Testi kebab dinner', '🍲', 'food', 'Stew slow-cooked in a clay pot that’s cracked at the table.', 25, 90, p('Göreme', 38.644, 34.83), ['meat-heavy']),
    c('ATV sunset tour', '🏍️', 'activity', 'Ride the valleys to a sunset point.', 45, 120, p('Göreme', 38.65, 34.84)),
    c('Horseback ride', '🐎', 'activity', 'Cappadocia means “land of beautiful horses”.', 50, 120, p('Göreme stables', 38.645, 34.835)),
    c('Cave hammam', '🧖', 'other', 'A traditional bath and scrub after a day of hiking.', 40, 90, p('Göreme', 38.6431, 34.8289)),
    c('Uçhisar Castle climb', '🏰', 'sight', 'The highest point in the region, carved into one rock.', 5, 60, p('Uçhisar Castle', 38.6303, 34.8058), ['stairs']),
  ],
  maldives: [
    c('Manta ray snorkel', '🐠', 'activity', 'Snorkel with mantas at a cleaning station.', 120, 180, p('Hanifaru Bay', 5.1778, 73.1406), ['boat']),
    c('Sandbank picnic', '🏝️', 'activity', 'A private sandbank for the day — split by whoever comes.', 500, 240, p('Sandbank', 4.18, 73.43), ['boat'], 'shared'),
    c('Sunset dolphin cruise', '🐬', 'nature', 'Spinner dolphins at golden hour from a dhoni boat.', 80, 120, p('North Malé Atoll', 4.18, 73.51), ['boat']),
    c('Overwater spa', '💆', 'other', 'A massage above the lagoon.', 150, 90, p('Resort spa', 4.1755, 73.5093)),
    c('Malé fish market', '🐟', 'shopping', 'The capital’s lively morning fish and produce market.', 10, 60, p('Malé market', 4.177, 73.507), ['seafood']),
    c('Intro scuba dive', '🤿', 'activity', 'A first open-water dive on the house reef.', 180, 240, p('House reef', 4.176, 73.51), ['boat']),
    c('Beach BBQ night', '🔥', 'food', 'Grilled seafood under the stars.', 70, 120, p('Resort beach', 4.175, 73.508), ['seafood', 'meat-heavy']),
    c('Kayak & paddleboard', '🛶', 'activity', 'Glide over the lagoon’s glassy water.', 40, 90, p('Lagoon', 4.174, 73.509)),
    c('Beach stargazing', '✨', 'nature', 'Lie on the sand far from any light pollution.', 0, 60, p('Resort beach', 4.175, 73.508), ['late-night']),
    c('Local island visit', '🏘️', 'sight', 'Ferry to Maafushi to see everyday island life.', 30, 300, p('Maafushi', 3.9405, 73.4902), ['boat']),
  ],
  other: [
    c('Local food tour', '🍽️', 'food', 'A guided walk through the dishes locals actually eat.', 70, 180, null, ['meat-heavy']),
    c('The big museum', '🏛️', 'sight', 'The city’s must-see museum or landmark.', 25, 150, null, ['long-walk']),
    c('Sunset viewpoint', '🌅', 'nature', 'Find the best free view in town for golden hour.', 0, 60, null),
    c('Free walking tour', '🚶', 'sight', 'Tip-based tour to get your bearings on day one.', 10, 150, null, ['long-walk']),
    c('Morning market', '🧺', 'shopping', 'Snacks, souvenirs and people-watching.', 20, 90, null),
    c('Live music night', '🎶', 'nightlife', 'Catch a local band or jazz bar.', 30, 150, null, ['late-night', 'alcohol']),
    c('Cooking class', '👨‍🍳', 'activity', 'Learn the signature dish of the region.', 60, 180, null),
    c('Day hike', '⛰️', 'nature', 'A trail just outside town with a view at the top.', 0, 240, null, ['hike']),
    c('Bike rental day', '🚲', 'activity', 'Cover more ground on two wheels.', 25, 240, null),
    c('Spa afternoon', '🧖', 'other', 'Recharge halfway through the trip.', 80, 120, null),
    c('Rooftop drinks', '🍸', 'nightlife', 'A bar with a view to toast the trip.', 35, 120, null, ['alcohol', 'late-night']),
    c('Escape room', '🔐', 'activity', 'Team-building, vacation edition.', 30, 75, null),
  ],
};

export function catalogFor(key: DestinationKey): CatalogCard[] {
  return CATALOGS[key] ?? CATALOGS.other;
}

/** Turns catalog entries into trip deck cards. */
export function buildDeck(
  key: DestinationKey,
  ctx: { tripId: string; addedBy: string; now: number; newId: () => string },
): SwipeCard[] {
  return catalogFor(key).map((card, i) => ({
    id: ctx.newId(),
    tripId: ctx.tripId,
    ...card,
    source: { kind: 'catalog', addedBy: ctx.addedBy },
    createdAt: ctx.now + i,
    updatedAt: ctx.now + i,
  }));
}

export const CATEGORY_INFO: Record<Category, { label: string; emoji: string }> = {
  food: { label: 'Food', emoji: '🍽️' },
  sight: { label: 'Sights', emoji: '🏛️' },
  activity: { label: 'Activities', emoji: '🎟️' },
  nightlife: { label: 'Nightlife', emoji: '🌙' },
  nature: { label: 'Nature', emoji: '🌿' },
  shopping: { label: 'Shopping', emoji: '🛍️' },
  other: { label: 'Other', emoji: '✨' },
};
