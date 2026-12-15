import type { Category, SwipeCard, Swipe, Veto } from '@/models';

/**
 * Swipe to Shape consensus (product spec §4.1).
 *
 * Everyone swipes privately; this turns the raw swipes into GROUP-LEVEL results only:
 *   mustDo     at least one must-do, nobody said no, and a strict majority is in
 *   matched    a strict majority said yes or must-do
 *   contested  some yes and some no, majority not reached yet  → "Talk about it"
 *   rejected   so many no's that a majority is no longer possible
 *   vetoed     someone spent one of their two vetoes on it
 *   pending    not enough answers yet
 *
 * The denominator is every member — or, once a deadline has auto-opted-out the silent ones,
 * only the people who actually responded (so ghosts can't block a decision).
 */

export type ConsensusStatus = 'mustDo' | 'matched' | 'contested' | 'pending' | 'rejected' | 'vetoed';

export interface ConsensusResult {
  card: SwipeCard;
  yes: number;
  no: number;
  must: number;
  responded: number;
  needed: number;
  denominator: number;
  /** 2·must + yes − no. Must-dos weigh double. */
  score: number;
  status: ConsensusStatus;
  /** One more "yes" would have made it — candidates for compromise and Ripple Effect. */
  nearMiss: boolean;
}

export interface ConsensusInput {
  cards: SwipeCard[];
  swipes: Swipe[];
  vetoes: Veto[];
  memberUids: string[];
  /** Pass the respondents once a deck decision has passed its deadline. */
  denominatorUids?: string[];
}

export interface CategoryAgreement {
  matched: number;
  total: number;
  /** 0–1, or null when nobody has finished a card in this category. */
  ratio: number | null;
}

export interface ConsensusOutput {
  results: ConsensusResult[];
  byStatus: Record<ConsensusStatus, ConsensusResult[]>;
  /** Share of each member's must-dos that made it (null = they haven't picked any must-dos). */
  equity: Record<string, number | null>;
  agreementByCategory: Partial<Record<Category, CategoryAgreement>>;
  /** For anyone whose equity is 0: their best near-miss card, to offer as a compromise. */
  compromise: Record<string, string | null>;
}

const STATUS_RANK: Record<ConsensusStatus, number> = {
  mustDo: 0,
  matched: 1,
  contested: 2,
  pending: 3,
  rejected: 4,
  vetoed: 5,
};

export const STATUS_LABEL: Record<ConsensusStatus, string> = {
  mustDo: 'Group must-dos',
  matched: 'Matched',
  contested: 'Talk about it',
  pending: 'Still swiping',
  rejected: 'Dropped',
  vetoed: 'Vetoed',
};

export function isAccepted(status: ConsensusStatus): boolean {
  return status === 'mustDo' || status === 'matched';
}

export function computeConsensus(input: ConsensusInput): ConsensusOutput {
  const voters = new Set(input.denominatorUids ?? input.memberUids);
  const denominator = voters.size;
  const needed = Math.floor(denominator / 2) + 1;
  const vetoed = new Set(input.vetoes.filter((v) => input.memberUids.includes(v.uid)).map((v) => v.cardId));

  const byCard = new Map<string, Swipe[]>();
  for (const s of input.swipes) {
    if (!voters.has(s.uid)) continue;
    const list = byCard.get(s.cardId) ?? [];
    list.push(s);
    byCard.set(s.cardId, list);
  }

  const results: ConsensusResult[] = input.cards.map((card) => {
    const swipes = byCard.get(card.id) ?? [];
    const yes = swipes.filter((s) => s.decision === 'yes').length;
    const no = swipes.filter((s) => s.decision === 'no').length;
    const must = swipes.filter((s) => s.decision === 'must').length;
    const inFavor = yes + must;
    let status: ConsensusStatus;
    if (vetoed.has(card.id)) status = 'vetoed';
    else if (denominator === 0) status = 'pending';
    else if (denominator - no < needed) status = 'rejected';
    else if (must >= 1 && no === 0 && inFavor >= needed) status = 'mustDo';
    else if (inFavor >= needed) status = 'matched';
    else if (inFavor >= 1 && no >= 1) status = 'contested';
    else status = 'pending';
    return {
      card,
      yes,
      no,
      must,
      responded: swipes.length,
      needed,
      denominator,
      score: 2 * must + yes - no,
      status,
      nearMiss: (status === 'contested' || status === 'rejected') && needed - inFavor === 1,
    };
  });

  results.sort(
    (a, b) =>
      STATUS_RANK[a.status] - STATUS_RANK[b.status] ||
      b.score - a.score ||
      a.card.createdAt - b.card.createdAt ||
      a.card.id.localeCompare(b.card.id),
  );

  const byStatus: Record<ConsensusStatus, ConsensusResult[]> = {
    mustDo: [],
    matched: [],
    contested: [],
    pending: [],
    rejected: [],
    vetoed: [],
  };
  for (const r of results) byStatus[r.status].push(r);

  const statusOf = new Map(results.map((r) => [r.card.id, r]));

  // Preference Equity Meter: did each traveler get at least some of what they really wanted?
  const equity: Record<string, number | null> = {};
  const compromise: Record<string, string | null> = {};
  for (const uid of input.memberUids) {
    const mine = input.swipes.filter((s) => s.uid === uid);
    const musts = mine.filter((s) => s.decision === 'must');
    if (musts.length === 0) {
      equity[uid] = null;
    } else {
      const hits = musts.filter((s) => {
        const r = statusOf.get(s.cardId);
        return r ? isAccepted(r.status) : false;
      }).length;
      equity[uid] = hits / musts.length;
    }
    if (equity[uid] === 0) {
      const liked = new Set(mine.filter((s) => s.decision !== 'no').map((s) => s.cardId));
      const best = results
        .filter((r) => r.nearMiss && liked.has(r.card.id))
        .sort((a, b) => b.score - a.score)[0];
      compromise[uid] = best ? best.card.id : null;
    } else {
      compromise[uid] = null;
    }
  }

  // Compatibility Map: agreement per category, over cards every voter has swiped.
  const agreementByCategory: Partial<Record<Category, CategoryAgreement>> = {};
  for (const r of results) {
    if (r.status === 'vetoed') continue;
    const c = r.card.category;
    const entry = agreementByCategory[c] ?? { matched: 0, total: 0, ratio: null };
    if (denominator > 0 && r.responded >= denominator) {
      entry.total += 1;
      if (isAccepted(r.status)) entry.matched += 1;
    }
    entry.ratio = entry.total > 0 ? entry.matched / entry.total : null;
    agreementByCategory[c] = entry;
  }

  return { results, byStatus, equity, agreementByCategory, compromise };
}

/** Members who have swiped every card in the deck (the deck decision's respondents). */
export function finishedSwipers(cards: SwipeCard[], swipes: Swipe[], memberUids: string[]): string[] {
  if (cards.length === 0) return [];
  const ids = new Set(cards.map((c) => c.id));
  return memberUids.filter((uid) => {
    const done = new Set(swipes.filter((s) => s.uid === uid && ids.has(s.cardId)).map((s) => s.cardId));
    return done.size >= ids.size;
  });
}
