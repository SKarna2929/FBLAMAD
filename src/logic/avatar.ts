import type {
  AvatarAccessory,
  AvatarBrows,
  AvatarBubble,
  AvatarClothing,
  AvatarConfig,
  AvatarEyes,
  AvatarFacialHair,
  AvatarGraphic,
  AvatarMouth,
  AvatarTop,
} from '@/models';

/**
 * Avatar option catalog + pure helpers (randomize, sanitize, describe).
 * Pure TypeScript — the renderer and UI read from here, and Jest tests it directly.
 */

export interface Option<T extends string> {
  id: T;
  label: string;
}

export interface ColorOption {
  id: string; // hex without '#'
  label: string;
}

export interface BubbleOption {
  id: AvatarBubble;
  label: string;
  /** Top-left → bottom-right gradient. */
  colors: readonly [string, string];
}

export const SKIN_TONES: ColorOption[] = [
  { id: 'ffdbb4', label: 'Tone 1' },
  { id: 'edb98a', label: 'Tone 2' },
  { id: 'd08b5b', label: 'Tone 3' },
  { id: 'ae5d29', label: 'Tone 4' },
  { id: '614335', label: 'Tone 5' },
  { id: 'f8d25c', label: 'Sunny' },
  { id: 'fd9841', label: 'Amber' },
];

const HEADWEAR: ReadonlySet<AvatarTop> = new Set<AvatarTop>([
  'hat', 'hijab', 'turban', 'winterHat1', 'winterHat02', 'winterHat03', 'winterHat04',
]);

export const TOPS: Option<AvatarTop>[] = [
  { id: 'shortWaved', label: 'Waves' },
  { id: 'shortFlat', label: 'Crop' },
  { id: 'shortRound', label: 'Round' },
  { id: 'shortCurly', label: 'Curls' },
  { id: 'theCaesar', label: 'Caesar' },
  { id: 'theCaesarAndSidePart', label: 'Side part' },
  { id: 'sides', label: 'Sides' },
  { id: 'shavedSides', label: 'Undercut' },
  { id: 'frizzle', label: 'Frizz' },
  { id: 'shaggy', label: 'Shaggy' },
  { id: 'shaggyMullet', label: 'Mullet' },
  { id: 'dreads01', label: 'Twists' },
  { id: 'dreads02', label: 'Locs' },
  { id: 'dreads', label: 'Long locs' },
  { id: 'fro', label: 'Afro' },
  { id: 'froBand', label: 'Afro band' },
  { id: 'bob', label: 'Bob' },
  { id: 'bun', label: 'Bun' },
  { id: 'curly', label: 'Curly' },
  { id: 'curvy', label: 'Curvy' },
  { id: 'bigHair', label: 'Big hair' },
  { id: 'frida', label: 'Braids' },
  { id: 'longButNotTooLong', label: 'Long' },
  { id: 'miaWallace', label: 'Blunt' },
  { id: 'straight01', label: 'Straight' },
  { id: 'straight02', label: 'Sleek' },
  { id: 'straightAndStrand', label: 'Strand' },
  { id: 'none', label: 'Bald' },
  { id: 'hat', label: 'Fedora' },
  { id: 'hijab', label: 'Hijab' },
  { id: 'turban', label: 'Turban' },
  { id: 'winterHat1', label: 'Beanie' },
  { id: 'winterHat02', label: 'Knit hat' },
  { id: 'winterHat03', label: 'Winter hat' },
  { id: 'winterHat04', label: 'Cozy hat' },
];

export const HAIR_COLORS: ColorOption[] = [
  { id: '2c1b18', label: 'Black' },
  { id: '4a312c', label: 'Espresso' },
  { id: '724133', label: 'Brown' },
  { id: 'a55728', label: 'Auburn' },
  { id: 'b58143', label: 'Caramel' },
  { id: 'd6b370', label: 'Blonde' },
  { id: 'ecdcbf', label: 'Platinum' },
  { id: 'e8e1e1', label: 'Silver' },
  { id: 'c93305', label: 'Copper' },
  { id: 'f59797', label: 'Rose' },
];

/** Shared palette for clothes, hats and frames. Includes the brand yellow. */
export const FABRIC_COLORS: ColorOption[] = [
  { id: '6366f1', label: 'Together indigo' },
  { id: 'f59e0b', label: 'Amber' },
  { id: '262e33', label: 'Charcoal' },
  { id: 'ffffff', label: 'White' },
  { id: '929598', label: 'Gray' },
  { id: '25557c', label: 'Navy' },
  { id: '5199e4', label: 'Blue' },
  { id: '65c9ff', label: 'Sky' },
  { id: 'a7ffc4', label: 'Mint' },
  { id: 'ffafb9', label: 'Blush' },
  { id: 'ff488e', label: 'Hot pink' },
  { id: 'ff5c5c', label: 'Coral' },
  { id: 'ffdeb5', label: 'Sand' },
];

export const EYES: Option<AvatarEyes>[] = [
  { id: 'happy', label: 'Happy' },
  { id: 'default', label: 'Classic' },
  { id: 'wink', label: 'Wink' },
  { id: 'hearts', label: 'Hearts' },
  { id: 'squint', label: 'Squint' },
  { id: 'side', label: 'Side-eye' },
  { id: 'surprised', label: 'Wow' },
  { id: 'winkWacky', label: 'Wacky' },
  { id: 'eyeRoll', label: 'Eye roll' },
  { id: 'closed', label: 'Dreamy' },
  { id: 'cry', label: 'Teary' },
  { id: 'xDizzy', label: 'Dizzy' },
];

export const EYEBROWS: Option<AvatarBrows>[] = [
  { id: 'defaultNatural', label: 'Natural' },
  { id: 'default', label: 'Classic' },
  { id: 'raisedExcitedNatural', label: 'Excited' },
  { id: 'raisedExcited', label: 'Hyped' },
  { id: 'flatNatural', label: 'Flat' },
  { id: 'upDownNatural', label: 'Curious' },
  { id: 'upDown', label: 'Skeptic' },
  { id: 'sadConcernedNatural', label: 'Soft' },
  { id: 'sadConcerned', label: 'Worried' },
  { id: 'frownNatural', label: 'Focused' },
  { id: 'angryNatural', label: 'Fierce' },
  { id: 'angry', label: 'Intense' },
  { id: 'unibrowNatural', label: 'Unibrow' },
];

export const MOUTHS: Option<AvatarMouth>[] = [
  { id: 'smile', label: 'Smile' },
  { id: 'default', label: 'Classic' },
  { id: 'twinkle', label: 'Smirk' },
  { id: 'tongue', label: 'Cheeky' },
  { id: 'eating', label: 'Snacking' },
  { id: 'serious', label: 'Serious' },
  { id: 'disbelief', label: 'No way' },
  { id: 'concerned', label: 'Uh-oh' },
  { id: 'grimace', label: 'Yikes' },
  { id: 'screamOpen', label: 'Scream' },
  { id: 'sad', label: 'Sad' },
];

export const FACIAL_HAIR: Option<AvatarFacialHair>[] = [
  { id: 'none', label: 'None' },
  { id: 'beardLight', label: 'Stubble' },
  { id: 'beardMedium', label: 'Beard' },
  { id: 'beardMajestic', label: 'Majestic' },
  { id: 'moustacheFancy', label: 'Fancy' },
  { id: 'moustacheMagnum', label: 'Magnum' },
];

export const ACCESSORIES: Option<AvatarAccessory>[] = [
  { id: 'none', label: 'None' },
  { id: 'sunglasses', label: 'Sunnies' },
  { id: 'wayfarers', label: 'Wayfarers' },
  { id: 'round', label: 'Round' },
  { id: 'prescription01', label: 'Readers' },
  { id: 'prescription02', label: 'Specs' },
  { id: 'kurt', label: 'Retro' },
  { id: 'eyepatch', label: 'Pirate' },
];

export const CLOTHING: Option<AvatarClothing>[] = [
  { id: 'hoodie', label: 'Hoodie' },
  { id: 'shirtCrewNeck', label: 'Crew tee' },
  { id: 'shirtVNeck', label: 'V-neck' },
  { id: 'shirtScoopNeck', label: 'Scoop tee' },
  { id: 'graphicShirt', label: 'Graphic tee' },
  { id: 'collarAndSweater', label: 'Sweater' },
  { id: 'blazerAndShirt', label: 'Blazer' },
  { id: 'blazerAndSweater', label: 'Smart knit' },
  { id: 'overall', label: 'Overalls' },
];

export const GRAPHICS: Option<AvatarGraphic>[] = [
  { id: 'pizza', label: 'Pizza' },
  { id: 'bear', label: 'Bear' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'hola', label: 'Hola' },
  { id: 'deer', label: 'Deer' },
  { id: 'bat', label: 'Bat' },
  { id: 'cumbia', label: 'Cumbia' },
];

export const BUBBLES: BubbleOption[] = [
  { id: 'sunbeam', label: 'Sunbeam', colors: ['#F7FAB4', '#E2EA3E'] },
  { id: 'peach', label: 'Peach', colors: ['#FFE6DA', '#FFB396'] },
  { id: 'bubblegum', label: 'Bubblegum', colors: ['#FFE3F0', '#FFA3CB'] },
  { id: 'lilac', label: 'Lilac', colors: ['#EEE6FF', '#BFA6FF'] },
  { id: 'sky', label: 'Sky', colors: ['#E0F4FF', '#97D3FF'] },
  { id: 'mint', label: 'Mint', colors: ['#E0FBEC', '#95E6BF'] },
  { id: 'sand', label: 'Sand', colors: ['#F8F0E2', '#DFC59C'] },
  { id: 'cloud', label: 'Cloud', colors: ['#F7F8FA', '#D5D9E1'] },
  { id: 'night', label: 'Night', colors: ['#454A5A', '#1D2028'] },
];

const BUBBLE_BY_ID = new Map(BUBBLES.map((b) => [b.id, b]));

export function bubbleFor(id: AvatarBubble): BubbleOption {
  return BUBBLE_BY_ID.get(id) ?? BUBBLES[0];
}

export function isHeadwear(top: AvatarTop): boolean {
  return HEADWEAR.has(top);
}

export const DEFAULT_AVATAR: AvatarConfig = {
  skin: 'edb98a',
  top: 'shortWaved',
  hairColor: '4a312c',
  hatColor: '25557c',
  eyes: 'happy',
  eyebrows: 'defaultNatural',
  mouth: 'smile',
  facialHair: 'none',
  accessory: 'none',
  accessoryColor: '262e33',
  clothing: 'hoodie',
  clothesColor: '6366f1',
  graphic: 'pizza',
  bubble: 'lilac',
};

export interface CrewPreset {
  name: string;
  vibeEmoji: string;
  avatar: AvatarConfig;
}

/** A diverse sample crew — shown on the welcome screen and used as starting looks. */
export const CREW_PRESETS: CrewPreset[] = [
  {
    name: 'Maya',
    vibeEmoji: '🍜',
    avatar: { ...DEFAULT_AVATAR, skin: 'edb98a', top: 'curvy', hairColor: '2c1b18', eyes: 'happy', mouth: 'smile', clothing: 'hoodie', clothesColor: 'ff5c5c', bubble: 'peach' },
  },
  {
    name: 'Leo',
    vibeEmoji: '🧗',
    avatar: { ...DEFAULT_AVATAR, skin: 'd08b5b', top: 'shortWaved', hairColor: '4a312c', eyebrows: 'raisedExcitedNatural', mouth: 'twinkle', accessory: 'sunglasses', clothing: 'shirtCrewNeck', clothesColor: '65c9ff', bubble: 'sky' },
  },
  {
    name: 'Aisha',
    vibeEmoji: '🏛️',
    avatar: { ...DEFAULT_AVATAR, skin: 'ae5d29', top: 'hijab', hatColor: 'ffafb9', eyes: 'wink', mouth: 'smile', clothing: 'blazerAndShirt', clothesColor: '262e33', bubble: 'lilac' },
  },
  {
    name: 'Kenji',
    vibeEmoji: '📸',
    avatar: { ...DEFAULT_AVATAR, skin: 'ffdbb4', top: 'shortFlat', hairColor: '2c1b18', eyes: 'default', mouth: 'default', accessory: 'round', accessoryColor: '262e33', clothing: 'collarAndSweater', clothesColor: 'a7ffc4', bubble: 'mint' },
  },
  {
    name: 'Zuri',
    vibeEmoji: '🏖️',
    avatar: { ...DEFAULT_AVATAR, skin: '614335', top: 'fro', hairColor: '2c1b18', eyes: 'happy', mouth: 'smile', clothing: 'graphicShirt', clothesColor: 'f59e0b', graphic: 'pizza', bubble: 'sunbeam' },
  },
  {
    name: 'Omar',
    vibeEmoji: '🌃',
    avatar: { ...DEFAULT_AVATAR, skin: 'd08b5b', top: 'theCaesarAndSidePart', hairColor: '2c1b18', facialHair: 'beardMedium', eyes: 'squint', mouth: 'smile', clothing: 'blazerAndSweater', clothesColor: 'e6e6e6', bubble: 'sand' },
  },
  {
    name: 'Sofia',
    vibeEmoji: '🛍️',
    avatar: { ...DEFAULT_AVATAR, skin: 'ffdbb4', top: 'bob', hairColor: 'd6b370', eyes: 'default', mouth: 'twinkle', accessory: 'wayfarers', accessoryColor: '262e33', clothing: 'overall', clothesColor: '25557c', bubble: 'bubblegum' },
  },
];

/* ───────────────────────────── randomness ───────────────────────────── */

export type Rng = () => number;

/** Deterministic PRNG (mulberry32) so "random" looks are reproducible in tests. */
export function createRng(seed: string | number): Rng {
  let h = typeof seed === 'number' ? seed >>> 0 : hashString(seed);
  return () => {
    h = (h + 0x6d2b79f5) >>> 0;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pick<T>(rng: Rng, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length) % items.length];
}

const FRIENDLY_EYES: AvatarEyes[] = ['happy', 'default', 'wink', 'hearts', 'squint', 'side', 'surprised'];
const FRIENDLY_MOUTHS: AvatarMouth[] = ['smile', 'default', 'twinkle', 'tongue'];
const FRIENDLY_BROWS: AvatarBrows[] = ['defaultNatural', 'default', 'raisedExcitedNatural', 'flatNatural', 'upDownNatural'];

/** A random but always-friendly look (no crying or dizzy faces from the dice). */
export function randomAvatar(rng: Rng = Math.random): AvatarConfig {
  const accessoryRoll = rng();
  const beardRoll = rng();
  return {
    skin: pick(rng, SKIN_TONES.slice(0, 5)).id,
    top: pick(rng, TOPS.filter((t) => t.id !== 'none')).id,
    hairColor: pick(rng, HAIR_COLORS).id,
    hatColor: pick(rng, FABRIC_COLORS).id,
    eyes: pick(rng, FRIENDLY_EYES),
    eyebrows: pick(rng, FRIENDLY_BROWS),
    mouth: pick(rng, FRIENDLY_MOUTHS),
    facialHair: beardRoll < 0.72 ? 'none' : pick(rng, FACIAL_HAIR.slice(1)).id,
    accessory:
      accessoryRoll < 0.58 ? 'none' : pick(rng, ACCESSORIES.filter((a) => a.id !== 'none' && a.id !== 'eyepatch')).id,
    accessoryColor: pick(rng, FABRIC_COLORS).id,
    clothing: pick(rng, CLOTHING).id,
    clothesColor: pick(rng, FABRIC_COLORS).id,
    graphic: pick(rng, GRAPHICS).id,
    bubble: pick(rng, BUBBLES.filter((b) => b.id !== 'night')).id,
  };
}

/* ───────────────────────────── validation ───────────────────────────── */

const HEX_RE = /^[0-9a-f]{6}$/;

function oneOf<T extends string>(value: unknown, options: readonly { id: T }[], fallback: T): T {
  return options.some((o) => o.id === value) ? (value as T) : fallback;
}

function hex(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const v = value.replace(/^#/, '').toLowerCase();
  return HEX_RE.test(v) ? v : fallback;
}

/**
 * Semantic validation for avatar data coming from storage or the network: every field is
 * checked against the catalog and replaced with the default if it's unknown or malformed.
 * The renderer therefore never receives a value it can't draw.
 */
export function sanitizeAvatar(raw: unknown): AvatarConfig {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_AVATAR;
  return {
    skin: hex(r.skin, d.skin),
    top: oneOf(r.top, TOPS, d.top),
    hairColor: hex(r.hairColor, d.hairColor),
    hatColor: hex(r.hatColor, d.hatColor),
    eyes: oneOf(r.eyes, EYES, d.eyes),
    eyebrows: oneOf(r.eyebrows, EYEBROWS, d.eyebrows),
    mouth: oneOf(r.mouth, MOUTHS, d.mouth),
    facialHair: oneOf(r.facialHair, FACIAL_HAIR, d.facialHair),
    accessory: oneOf(r.accessory, ACCESSORIES, d.accessory),
    accessoryColor: hex(r.accessoryColor, d.accessoryColor),
    clothing: oneOf(r.clothing, CLOTHING, d.clothing),
    clothesColor: hex(r.clothesColor, d.clothesColor),
    graphic: oneOf(r.graphic, GRAPHICS, d.graphic),
    bubble: oneOf(r.bubble, BUBBLES, d.bubble),
  };
}

/** Stable cache key for a config (field order is fixed by the type). */
export function avatarKey(c: AvatarConfig): string {
  return [
    c.skin, c.top, c.hairColor, c.hatColor, c.eyes, c.eyebrows, c.mouth, c.facialHair,
    c.accessory, c.accessoryColor, c.clothing, c.clothesColor, c.graphic, c.bubble,
  ].join('|');
}

function labelOf<T extends string>(options: readonly Option<T>[], id: T): string {
  return options.find((o) => o.id === id)?.label ?? id;
}

function colorName(options: readonly ColorOption[], id: string): string {
  return options.find((o) => o.id === id)?.label.toLowerCase() ?? 'custom';
}

/** Screen-reader description, e.g. "Avatar: curly black hair, sunnies, coral hoodie". */
export function describeAvatar(c: AvatarConfig): string {
  const parts: string[] = [];
  if (c.top === 'none') parts.push('bald');
  else if (isHeadwear(c.top)) parts.push(`${colorName(FABRIC_COLORS, c.hatColor)} ${labelOf(TOPS, c.top).toLowerCase()}`);
  else parts.push(`${labelOf(TOPS, c.top).toLowerCase()} ${colorName(HAIR_COLORS, c.hairColor)} hair`);
  if (c.facialHair !== 'none') parts.push(labelOf(FACIAL_HAIR, c.facialHair).toLowerCase());
  if (c.accessory !== 'none') parts.push(labelOf(ACCESSORIES, c.accessory).toLowerCase());
  parts.push(`${colorName(FABRIC_COLORS, c.clothesColor)} ${labelOf(CLOTHING, c.clothing).toLowerCase()}`);
  return `Avatar: ${parts.join(', ')}`;
}
