import { fromRow, refFor, toRow } from '@/data/supabaseRows';

const trip = { id: 't1', name: 'Kyoto', organizerUid: 'u1', memberUids: ['u1'], updatedAt: 5 };

describe('refFor', () => {
  test('maps each synced path to its table', () => {
    expect(refFor('trips/t1')).toEqual({ table: 'trips', id: 't1' });
    expect(refFor('trips/t1/expenses/e9')).toEqual({ table: 'trip_docs', tripId: 't1', coll: 'expenses', id: 'e9' });
    expect(refFor('invites/ABC123')).toEqual({ table: 'invites', code: 'ABC123' });
    expect(refFor('users/u1')).toEqual({ table: 'profiles', uid: 'u1' });
  });
  test('device-only, unknown and malformed paths have no row', () => {
    expect(refFor('local/prefs')).toBeNull();
    expect(refFor('trips/t1/unknown/x')).toBeNull();
    expect(refFor('trips/t1/expenses')).toBeNull();
    expect(refFor('trips')).toBeNull();
    expect(refFor('')).toBeNull();
  });
});

describe('toRow / fromRow', () => {
  test('trips lift members and organizer into columns for row level security', () => {
    expect(toRow({ table: 'trips', id: 't1' }, trip)).toEqual({ id: 't1', organizer_uid: 'u1', member_uids: ['u1'], updated_at: 5, data: trip });
  });
  test('every table round-trips back to the same path and document', () => {
    const doc = { id: 'e9', amountCents: 1200, updatedAt: 7 };
    const cases: [string, { id: string; updatedAt: number }][] = [
      ['trips/t1', trip],
      ['trips/t1/expenses/e9', doc],
      ['invites/ABC123', { id: 'ABC123', tripId: 't1', updatedAt: 3 } as { id: string; updatedAt: number }],
      ['users/u1', { id: 'u1', displayName: 'Tess', updatedAt: 2 } as { id: string; updatedAt: number }],
    ];
    for (const [path, data] of cases) {
      const ref = refFor(path)!;
      expect(fromRow(ref.table, toRow(ref, data))).toEqual({ path, data });
    }
  });
  test('undefined fields are dropped and a missing stamp becomes 0', () => {
    const row = toRow({ table: 'trip_docs', tripId: 't1', coll: 'items', id: 'i1' }, { id: 'i1', note: undefined } as unknown as { id: string; updatedAt: number });
    expect(row).toEqual({ trip_id: 't1', coll: 'items', id: 'i1', updated_at: 0, data: { id: 'i1', updatedAt: 0 } });
  });
  test('invites keep only the trip id', () => {
    expect(toRow({ table: 'invites', code: 'ABC123' }, { id: 'ABC123', tripId: 't1', updatedAt: 3 } as { id: string; updatedAt: number })).toEqual({ code: 'ABC123', trip_id: 't1', updated_at: 3 });
  });
});
