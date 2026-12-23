/**
 * Domain models. Pure TypeScript — no React Native / Supabase imports — so every rule that
 * touches them (consensus, splitting, settle-up, deadlines, validation) is unit-testable.
 *
 * CONVENTIONS
 *   Money      integer CENTS, never floats.
 *   Dates      calendar days are ISO `YYYY-MM-DD` strings (timezone-agnostic);
 *              clock times are `HH:mm` (24 h); instants are epoch milliseconds.
 *   Documents  every synced document has `id` and `updatedAt` (last-write-wins merge).
 *   Ownership  doc ids encode ownership where it matters: swipes are `${uid}_${cardId}`,
 *              vetoes `${uid}_${slot}` (which is also how "two vetoes max" is enforced).
 */

export interface AppUser {
  uid: string;
  email: string;
  displayName: string;
  photoUrl?: string | null;
}

/** Shared shape of every synced document. */
export interface Doc {
  id: string;
  updatedAt: number;
}

/* ───────────────────────────── Trips & members ───────────────────────────── */

export type TripStage = 'dream' | 'plan' | 'go' | 'remember'; // derived, never stored
export type MemberRole = 'organizer' | 'traveler';
export type CoverKey = 'kyoto' | 'amalfi' | 'cappadocia' | 'rome' | 'maldives';
export type DestinationKey = CoverKey | 'other';

export interface TripBurnPolicy {
  /** Check-in places and photo locations are wiped this many days after the trip ends. */
  locationAfterDays: number;
  /** Needs, private budget caps and local photo originals are wiped after this many days. */
  personalAfterDays: number;
  keepStoryBoard: boolean;
}

/** Where a trip goes, as picked in destination search (any place on Earth). */
export interface TripPlace {
  name: string;
  subtitle: string;
  country: string | null;
  lat: number;
  lng: number;
  imageUrl: string | null;
}

export interface Trip extends Doc {
  name: string;
  destination: string;
  destinationKey: DestinationKey;
  /** Bundled photo — always available offline (also the fallback when `coverUrl` can't load). */
  coverKey: CoverKey;
  /** Photo of the chosen place (Wikipedia / Wikimedia Commons), when there is one. */
  coverUrl?: string | null;
  place?: TripPlace | null;
  startDate: string;
  endDate: string;
  organizerUid: string;
  /** Mirrors the trips.member_uids column, which row level security checks for every read. */
  memberUids: string[];
  inviteCode: string;
  currency: 'USD';
  stageOverride?: 'plan' | 'remember' | null;
  deckClosedAt?: number | null;
  pinnedMessageId?: string | null;
  burn: TripBurnPolicy;
  createdAt: number;
}

export interface Member extends Doc {
  /** Same as the user's uid. */
  uid: string;
  displayName: string;
  role: MemberRole;
  avatar: AvatarConfig;
  status: 'active' | 'left';
  joinedAt: number;
  /** My hearts: 'trip' or a story's id → when. Kept on my own entry, which only I (or the organizer) can write. */
  likes?: Record<string, number>;
}

/** invites/{code} → which trip a code opens. The code itself is the capability. */
export interface Invite extends Doc {
  tripId: string;
}

/* ───────────────────────────── Dream: Swipe to Shape ───────────────────────────── */

export type Category = 'food' | 'sight' | 'activity' | 'nightlife' | 'nature' | 'shopping' | 'other';
export type CostModel = 'perPerson' | 'shared';
export type SocialPlatform = 'tiktok' | 'instagram' | 'youtube' | 'web';

export interface Place {
  name: string;
  lat?: number;
  lng?: number;
}

export interface SwipeCard extends Doc {
  tripId: string;
  title: string;
  category: Category;
  emoji: string;
  description?: string;
  estCostCents: number;
  costModel: CostModel;
  durationMin: number;
  location?: Place | null;
  /** Needs-conflict tags, e.g. 'stairs', 'long-walk', 'late-night', 'seafood'. */
  tags: string[];
  /** Photo of the real place (Wikipedia), when the card came from destination search. */
  imageUrl?: string | null;
  source: { kind: 'catalog' | 'member' | 'link' | 'nearby' | 'copilot'; url?: string; platform?: SocialPlatform; addedBy: string };
  createdAt: number;
}

export type SwipeDecision = 'yes' | 'no' | 'must';

export interface Swipe extends Doc {
  tripId: string;
  cardId: string;
  uid: string;
  decision: SwipeDecision;
  at: number;
}

export interface Veto extends Doc {
  tripId: string;
  uid: string;
  slot: 1 | 2;
  cardId: string;
  reason?: string;
  at: number;
}

/* ───────────────────────────── Plan: itinerary & decisions ───────────────────────────── */

export type ItemKind = 'activity' | 'food' | 'lodging' | 'transport' | 'free';
export type ItemStatus = 'proposed' | 'confirmed' | 'cancelled';
export type TravelMode = 'walk' | 'transit';

/** What a flight on the plan remembers about itself (times are local to each airport). */
export interface FlightBookingInfo {
  airline: string;
  /** The first leg's number, e.g. "Skylark 214". */
  number: string;
  fromCode: string | null;
  fromCity: string;
  toCode: string | null;
  toCity: string;
  arriveDay: string;
  arriveTime: string;
  stops: number;
  /** Where it changes planes, as codes or city names. */
  via: string[];
  fare: string;
  cabin: string;
  passengers: number;
}

export interface BookingDetails {
  confirmationCode?: string;
  address?: string;
  checkInTime?: string;
  checkOutTime?: string;
  provider?: string;
  /** Present on flights (kind 'transport', tagged 'flight'). */
  flight?: FlightBookingInfo;
}

export interface ItineraryItem extends Doc {
  tripId: string;
  title: string;
  emoji: string;
  kind: ItemKind;
  status: ItemStatus;
  /** null while the idea is still unscheduled. */
  day: string | null;
  startTime: string | null;
  durationMin: number;
  /** Lodging check-out day. */
  endDay?: string | null;
  location?: Place | null;
  estCostCents?: number;
  costModel?: CostModel;
  travelMode?: TravelMode;
  /** Explicit "I'm in / I'm out" answers. Silence is resolved by the item's decision deadline. */
  rsvp: Record<string, 'in' | 'out'>;
  tags: string[];
  cardId?: string | null;
  decisionId?: string | null;
  notes?: string;
  details?: BookingDetails;
  proposedBy: string;
  createdAt: number;
}

export interface Decision extends Doc {
  tripId: string;
  title: string;
  subject: { type: 'deck' | 'item'; refId: string };
  deadlineAt: number;
  /** How long before the deadline the countdown turns amber. */
  warningMs: number;
  /** Organizer locked early (everyone answered, or they called it). */
  lockedAt?: number | null;
  reopenCount: number;
  createdBy: string;
  createdAt: number;
}

export type DecisionState = 'open' | 'warning' | 'autoOptOut' | 'locked';

/* ───────────────────────────── Go: money ───────────────────────────── */

export type ComfortTier = 1 | 2 | 3 | 4;
export type SplitMode = 'equal' | 'percent' | 'itemized';
export type SpendCategory = 'food' | 'stay' | 'transport' | 'activities' | 'shopping' | 'other';

export interface ExpenseLine {
  label: string;
  cents: number;
  uids: string[];
}

export interface Expense extends Doc {
  tripId: string;
  description: string;
  emoji: string;
  amountCents: number;
  payerUid: string;
  splitMode: SplitMode;
  /** Who shares this bill. For itemized bills this is the union of line uids. */
  participantUids: string[];
  /** Percent mode only: uid → whole percent (sums to 100). */
  percents?: Record<string, number>;
  /** Itemized mode only. Tax/tip = amountCents − Σ lines, spread proportionally. */
  lines?: ExpenseLine[];
  /** Shares in cents, keyed by uid. Σ MUST equal amountCents (enforced by the splitter). */
  splitCents: Record<string, number>;
  category?: Category;
  /** Budgeting category (Food & drink, Stay, Transport…). Older expenses are inferred. */
  spendCategory?: SpendCategory;
  day?: string | null;
  /** Open = others can still join by scanning the payer's QR code. */
  open: boolean;
  joinKey?: string | null;
  createdAt: number;
}

/** A "mark as paid" transfer from Settle Up. */
export interface Payment extends Doc {
  tripId: string;
  fromUid: string;
  toUid: string;
  amountCents: number;
  createdAt: number;
}

/** trips/{id}/meta/comfort — the ONLY budget data that leaves a device. No uid, no amount. */
export interface ComfortZone extends Doc {
  minTier: ComfortTier;
  epoch: number;
  publishedCount: number;
}

/** Local only (SecureStore). There is deliberately no synced path for this type. */
export interface BudgetCap {
  tripId: string;
  dailyCapCents: number;
  publishedEpoch: number;
  updatedAt: number;
}

/* ───────────────────────────── Feed & organization ───────────────────────────── */

export interface Message extends Doc {
  tripId: string;
  authorUid: string;
  text: string;
  createdAt: number;
}

export interface ChecklistItem extends Doc {
  tripId: string;
  text: string;
  category: 'packing' | 'todo';
  assigneeUid?: string | null;
  done: boolean;
  createdAt: number;
}

/* ───────────────────────────── Needs ───────────────────────────── */

export type NeedFlag =
  | 'vegetarian' | 'vegan' | 'halal' | 'kosher' | 'gluten-free' | 'nut-allergy'
  | 'limited-mobility' | 'wheelchair' | 'early-riser' | 'kids' | 'no-alcohol';

export interface TravelerNeeds {
  flags: NeedFlag[];
  notes?: string;
}

/**
 * trips/{id}/needs/{key} — one per member who shares. When `displayName` is null the key is a
 * random local token, so the group sees "2 vegetarians" without learning who.
 */
export interface PublishedNeeds extends Doc {
  flags: NeedFlag[];
  displayName: string | null;
}

/* ───────────────────────────── Remember ───────────────────────────── */

export interface StoryItem extends Doc {
  tripId: string;
  authorUid: string;
  kind: 'photo' | 'checkin' | 'note';
  takenAt: number;
  day: string;
  caption?: string;
  placeName?: string | null;
  location?: Place | null;
  /** ≤ 100 KB JPEG thumbnail. Full-resolution originals never leave the author's device. */
  thumbBase64?: string | null;
  /** Bundled demo art for seeded memories (instead of a thumbnail). */
  coverKey?: CoverKey | null;
  itemId?: string | null;
  /** Epoch ms after which the server deletes this post (hourly Trip Burn job). */
  expireAtMs?: number | null;
  createdAt: number;
}

/* ───────────────────────────── Safety ───────────────────────────── */

/** blocks/{my uid}/people/{their uid} — private to me; the other person is never told. */
export interface BlockedPerson extends Doc {
  /** Their name when I blocked them, so I can find them to unblock. */
  displayName: string;
}

export type ReportReason = 'harassment' | 'hate' | 'sexual' | 'violence' | 'spam' | 'other';

/* ───────────────────────────── Sync ───────────────────────────── */

export interface SyncOp {
  id: string;
  path: string;
  op: 'set' | 'delete';
  data?: Doc | null;
  createdAt: number;
  attempts: number;
  nextAttemptAt: number;
}

/* ───────────────────────────── Traveler profile + avatar ───────────────────────────── */

/** Hair styles and headwear share one slot, matching the avatar art's `top` layer. */
export type AvatarTop =
  | 'none'
  | 'shortFlat' | 'shortRound' | 'shortWaved' | 'shortCurly' | 'theCaesar' | 'theCaesarAndSidePart'
  | 'sides' | 'shavedSides' | 'frizzle' | 'shaggy' | 'shaggyMullet' | 'dreads01' | 'dreads02'
  | 'dreads' | 'fro' | 'froBand' | 'bob' | 'bun' | 'curly' | 'curvy' | 'bigHair' | 'frida'
  | 'longButNotTooLong' | 'miaWallace' | 'straight01' | 'straight02' | 'straightAndStrand'
  | 'hat' | 'hijab' | 'turban' | 'winterHat1' | 'winterHat02' | 'winterHat03' | 'winterHat04';

export type AvatarEyes =
  | 'default' | 'happy' | 'wink' | 'hearts' | 'squint' | 'side' | 'surprised'
  | 'winkWacky' | 'eyeRoll' | 'closed' | 'cry' | 'xDizzy';

export type AvatarBrows =
  | 'defaultNatural' | 'default' | 'raisedExcitedNatural' | 'raisedExcited' | 'flatNatural'
  | 'upDownNatural' | 'upDown' | 'sadConcernedNatural' | 'sadConcerned' | 'frownNatural'
  | 'angryNatural' | 'angry' | 'unibrowNatural';

export type AvatarMouth =
  | 'smile' | 'default' | 'twinkle' | 'tongue' | 'eating' | 'serious'
  | 'disbelief' | 'concerned' | 'grimace' | 'screamOpen' | 'sad';

export type AvatarFacialHair =
  | 'none' | 'beardLight' | 'beardMedium' | 'beardMajestic' | 'moustacheFancy' | 'moustacheMagnum';

export type AvatarAccessory =
  | 'none' | 'sunglasses' | 'wayfarers' | 'round' | 'prescription01' | 'prescription02' | 'kurt' | 'eyepatch';

export type AvatarClothing =
  | 'hoodie' | 'shirtCrewNeck' | 'shirtVNeck' | 'shirtScoopNeck' | 'graphicShirt'
  | 'collarAndSweater' | 'blazerAndShirt' | 'blazerAndSweater' | 'overall';

export type AvatarGraphic = 'bear' | 'pizza' | 'diamond' | 'hola' | 'deer' | 'bat' | 'cumbia';

export type AvatarBubble =
  | 'sunbeam' | 'peach' | 'bubblegum' | 'lilac' | 'sky' | 'mint' | 'sand' | 'cloud' | 'night';

/** Colors are 6-digit hex WITHOUT '#', the format the avatar renderer expects. */
export interface AvatarConfig {
  skin: string;
  top: AvatarTop;
  hairColor: string;
  hatColor: string;
  eyes: AvatarEyes;
  eyebrows: AvatarBrows;
  mouth: AvatarMouth;
  facialHair: AvatarFacialHair;
  accessory: AvatarAccessory;
  accessoryColor: string;
  clothing: AvatarClothing;
  clothesColor: string;
  graphic: AvatarGraphic;
  bubble: AvatarBubble;
}

export type TravelVibeId =
  | 'adventure' | 'foodie' | 'culture' | 'beach' | 'nightlife'
  | 'photo' | 'nature' | 'shopping' | 'wellness' | 'roadtrip';

export type TravelPace = 'chill' | 'balanced' | 'packed';

/** Stored at users/{uid} (merged with the auth profile) and cached on-device. */
export interface TravelerProfile {
  uid: string;
  displayName: string;
  avatar: AvatarConfig;
  vibes: TravelVibeId[];
  pace: TravelPace;
  createdAt: number; // epoch ms
  updatedAt: number; // epoch ms
}
