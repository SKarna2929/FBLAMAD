import type { Category, CostModel, Place, SocialPlatform, Swipe, SwipeCard, SwipeDecision, Trip, Veto } from '@/models';
import { paths } from '@/data/paths';
import { getStore } from '@/data/session';
import { defaultTitle, parseSocialUrl } from '@/logic/linkIntake';
import { importedPlaceCard, type LocatedPlace } from './importService';
import { ActionError, me } from './me';
import { newId } from './ids';
import { Validator } from './validator';

/** Swipe to Shape writes. Swipe and veto doc ids encode their owner (`uid_…`). */

export function swipe(tripId: string, cardId: string, decision: SwipeDecision, now = Date.now()): Swipe {
  const uid = me().uid;
  const id = `${uid}_${cardId}`;
  const s: Swipe = { id, tripId, cardId, uid, decision, at: now, updatedAt: now };
  getStore().set(paths.doc(tripId, 'swipes', id), s);
  return s;
}

export function undoSwipe(tripId: string, cardId: string): void {
  getStore().remove(paths.doc(tripId, 'swipes', `${me().uid}_${cardId}`));
}

export function myVetoes(tripId: string): Veto[] {
  const uid = me().uid;
  return getStore()
    .list<Veto>(paths.coll(tripId, 'vetoes'))
    .filter((v) => v.uid === uid);
}

export function veto(tripId: string, cardId: string, reason?: string, now = Date.now()): Veto {
  const uid = me().uid;
  const mine = myVetoes(tripId);
  if (mine.some((v) => v.cardId === cardId)) throw new ActionError('You already vetoed this one.');
  const err = Validator.vetoLimit(mine.length) ?? Validator.clean(reason);
  if (err) throw new ActionError(err);
  const slot: 1 | 2 = mine.some((v) => v.slot === 1) ? 2 : 1;
  const id = `${uid}_${slot}`;
  const v: Veto = { id, tripId, uid, slot, cardId, reason: reason ? Validator.sanitize(reason).slice(0, 120) : undefined, at: now, updatedAt: now };
  getStore().set(paths.doc(tripId, 'vetoes', id), v);
  return v;
}

export function removeVeto(tripId: string, vetoId: string): void {
  const v = getStore().get<Veto>(paths.doc(tripId, 'vetoes', vetoId));
  if (!v || v.uid !== me().uid) throw new ActionError('You can only take back your own veto.');
  getStore().remove(paths.doc(tripId, 'vetoes', vetoId));
}

export interface CardDraft {
  title: string;
  emoji: string;
  category: Category;
  description?: string;
  estCostCents: number;
  costModel: CostModel;
  durationMin: number;
  location?: Place | null;
  tags?: string[];
}

export function addCard(trip: Trip, draft: CardDraft, now = Date.now()): SwipeCard {
  const title = Validator.sanitize(draft.title);
  const err =
    Validator.shortText(title, 'Title') ??
    Validator.longText(draft.description, 'Description') ??
    Validator.durationMin(draft.durationMin) ??
    (draft.estCostCents < 0 ? 'Cost must be $0 or more.' : null);
  if (err) throw new ActionError(err);
  const card: SwipeCard = {
    id: newId(),
    tripId: trip.id,
    title,
    emoji: draft.emoji || '✨',
    category: draft.category,
    description: draft.description ? Validator.sanitize(draft.description) : undefined,
    estCostCents: draft.estCostCents,
    costModel: draft.costModel,
    durationMin: draft.durationMin,
    location: draft.location ?? null,
    tags: draft.tags ?? [],
    source: { kind: 'member', addedBy: me().uid },
    createdAt: now,
    updatedAt: now,
  };
  getStore().set(paths.doc(trip.id, 'cards', card.id), card);
  return card;
}

/** Paste a TikTok / Instagram link → a deck card everyone can swipe on. */
export function addLinkCard(trip: Trip, url: string, title: string | null, category: Category, now = Date.now()): SwipeCard {
  const parsed = parseSocialUrl(url);
  if (!parsed.ok) throw new ActionError(parsed.error);
  const existing = getStore()
    .list<SwipeCard>(paths.coll(trip.id, 'cards'))
    .find((c) => c.source.url === parsed.link.url);
  if (existing) throw new ActionError('That link is already in the deck.');
  const cleanTitle = Validator.sanitize(title ?? '') || defaultTitle(parsed.link);
  const err = Validator.shortText(cleanTitle, 'Title');
  if (err) throw new ActionError(err);
  const card: SwipeCard = {
    id: newId(),
    tripId: trip.id,
    title: cleanTitle,
    emoji: parsed.link.platform === 'tiktok' ? '🎵' : '📸',
    category,
    description: `Shared from ${parsed.link.platform === 'tiktok' ? 'TikTok' : 'Instagram'}`,
    estCostCents: 0,
    costModel: 'perPerson',
    durationMin: 90,
    location: null,
    tags: [],
    source: { kind: 'link', url: parsed.link.url, platform: parsed.link.platform, addedBy: me().uid },
    createdAt: now,
    updatedAt: now,
  };
  getStore().set(paths.doc(trip.id, 'cards', card.id), card);
  return card;
}

/** The places the user ticked after an AI link import, as deck cards. One link can hold several places. */
export function addImportedPlaceCards(trip: Trip, chosen: LocatedPlace[], url: string, platform: SocialPlatform, now = Date.now()): SwipeCard[] {
  const store = getStore();
  const deck = store.list<SwipeCard>(paths.coll(trip.id, 'cards'));
  if (deck.some((c) => c.source.url === url)) throw new ActionError('That link is already in the deck.');
  const uid = me().uid;
  return chosen.map((f) => {
    const card = importedPlaceCard(trip, f, url, platform, uid, newId(), now);
    store.set(paths.doc(trip.id, 'cards', card.id), card);
    return card;
  });
}

export function deleteCard(trip: Trip, card: SwipeCard): void {
  const uid = me().uid;
  if (card.source.addedBy !== uid && trip.organizerUid !== uid) throw new ActionError('Only whoever added this card (or the organizer) can remove it.');
  const store = getStore();
  store.batch(() => {
    store.remove(paths.doc(trip.id, 'cards', card.id));
    for (const s of store.list<Swipe>(paths.coll(trip.id, 'swipes')).filter((x) => x.cardId === card.id)) store.remove(paths.doc(trip.id, 'swipes', s.id));
    for (const v of store.list<Veto>(paths.coll(trip.id, 'vetoes')).filter((x) => x.cardId === card.id)) store.remove(paths.doc(trip.id, 'vetoes', v.id));
  });
}
