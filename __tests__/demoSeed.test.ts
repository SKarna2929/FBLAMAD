import { buildSeed, SAMPLE_TRIP_IDS } from '../src/demo/seed';
import { DEFAULT_AVATAR } from '../src/logic/avatar';
import { deriveStage } from '../src/logic/lifecycle';
import { isoFromEpoch } from '../src/logic/dates';
import { findIssues } from '../src/logic/schedule';
import { isValidInviteCode } from '../src/logic/inviteCode';
import { sumShares } from '../src/logic/splitter';
import { Validator } from '../src/services/validator';
import type { Expense, ItineraryItem, Member, Trip } from '../src/models';

const me = { uid: 'me-123', displayName: 'Sam', avatar: DEFAULT_AVATAR };
const NOW = new Date(2026, 10, 5, 13, 0).getTime();
const rows = buildSeed(me, NOW);
const of = <T,>(prefix: RegExp) => rows.filter((r) => prefix.test(r.path)).map((r) => r.data as unknown as T);

describe('demo seed', () => {
  const trips = of<Trip>(/^trips\/[^/]+$/);

  test('exactly one trip per lifecycle stage for any "now"', () => {
    for (const now of [NOW, new Date(2027, 0, 1, 0, 5).getTime(), new Date(2026, 2, 29, 23, 55).getTime()]) {
      const seeded = buildSeed(me, now);
      const today = isoFromEpoch(now);
      const ts = seeded.filter((r) => /^trips\/[^/]+$/.test(r.path)).map((r) => r.data as unknown as Trip);
      const stages = ts.map((t) => {
        const confirmed = seeded.filter((r) => r.path.startsWith(`trips/${t.id}/items/`) && (r.data as unknown as ItineraryItem).status === 'confirmed').length;
        return deriveStage(t, today, confirmed);
      });
      expect(stages.sort()).toEqual(['dream', 'go', 'plan', 'remember']);
    }
  });

  test('every seeded itinerary is valid: inside the trip, no overlaps, feasible travel', () => {
    for (const t of trips) {
      const items = of<ItineraryItem>(new RegExp(`^trips/${t.id}/items/`));
      expect(findIssues(items)).toEqual([]);
      for (const i of items.filter((x) => x.day)) {
        if (i.kind === 'lodging') expect(Validator.lodgingRange(i.day, i.endDay, t)).toBeNull();
        else expect(Validator.itemWithinTrip(i.day, t)).toBeNull();
      }
    }
  });

  test('every expense split sums to its bill and only includes members', () => {
    for (const t of trips) {
      const members = of<Member>(new RegExp(`^trips/${t.id}/members/`));
      for (const e of of<Expense>(new RegExp(`^trips/${t.id}/expenses/`))) {
        expect(sumShares(e.splitCents)).toBe(e.amountCents);
        expect(Validator.splitMembersAreTripMembers(Object.keys(e.splitCents), members)).toBeNull();
      }
    }
  });

  test('membership is consistent and invite codes are valid', () => {
    for (const t of trips) {
      const members = of<Member>(new RegExp(`^trips/${t.id}/members/`)).map((m) => m.uid).sort();
      expect([...t.memberUids].sort()).toEqual(members);
      expect(t.memberUids).toContain(me.uid);
      expect(isValidInviteCode(t.inviteCode)).toBe(true);
      expect(rows.some((r) => r.path === `invites/${t.inviteCode}`)).toBe(true);
    }
  });

  test('the Ghost Prevention demo decision expires about 90 s after seeding', () => {
    const villa = rows.find((r) => r.path === `trips/${SAMPLE_TRIP_IDS.plan}/decisions/${SAMPLE_TRIP_IDS.plan}-villa`)!.data as unknown as { deadlineAt: number };
    expect(villa.deadlineAt - NOW).toBe(90_000);
  });

  test('no private data in the seed: no budget caps anywhere', () => {
    expect(rows.some((r) => /\/caps?\//i.test(r.path))).toBe(false);
    expect(JSON.stringify(rows)).not.toMatch(/dailyCapCents/);
  });

  test('stable ids so two demo phones hold identical sample trips', () => {
    const again = buildSeed({ ...me, uid: 'other' }, NOW).map((r) => r.path).filter((p) => !p.includes('other'));
    const mine = rows.map((r) => r.path).filter((p) => !p.includes(me.uid));
    expect(again).toEqual(mine);
  });
});
