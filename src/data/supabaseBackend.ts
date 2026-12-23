import type { SupabaseClient } from '@supabase/supabase-js';

import type { Doc } from '@/models';
import type { RowRef } from './supabaseRows';
import type { RemoteChange, SyncBackend } from './supabaseSync';

/**
 * The real server side of sync, on supabase-js. Every request runs as the signed-in person, so
 * row level security (supabase/migrations) decides what they can read and write; nothing here is
 * trusted to enforce access.
 */
type Row = Record<string, unknown>;
type PgError = { code?: string; message?: string } | null;

const PAGE = 1000; // the server's default maximum rows per request

const KEYS: Record<RowRef['table'], string> = {
  trips: 'id',
  trip_docs: 'trip_id,coll,id',
  invites: 'code',
  profiles: 'uid',
  user_blocks: 'blocker_uid,blocked_uid',
};

function keyOf(ref: RowRef): Record<string, string> {
  switch (ref.table) {
    case 'trips':
      return { id: ref.id };
    case 'trip_docs':
      return { trip_id: ref.tripId, coll: ref.coll, id: ref.id };
    case 'invites':
      return { code: ref.code };
    case 'profiles':
      return { uid: ref.uid };
    case 'user_blocks':
      return { blocker_uid: ref.blocker, blocked_uid: ref.blocked };
  }
}

/** Keeps the Postgres error code (42501 = refused, 23505 = duplicate, …) for the sync rules. */
function fail(error: PgError): never {
  throw Object.assign(new Error(error?.message || 'request failed'), { code: error?.code ?? '' });
}

export function createSyncBackend(sb: SupabaseClient): SyncBackend {
  return {
    async upsert(ref, row) {
      // An invite code is created once and never changes hands, so a resend never overwrites.
      // A block is only ever added or removed, so the same goes for those.
      const once = ref.table === 'invites' || ref.table === 'user_blocks';
      const opts = once ? { onConflict: KEYS[ref.table], ignoreDuplicates: true } : { onConflict: KEYS[ref.table] };
      const { error } = await sb.from(ref.table).upsert(row, opts);
      if (error) fail(error);
    },

    async remove(ref) {
      const { error } = await sb.from(ref.table).delete().match(keyOf(ref));
      if (error) fail(error);
    },

    async fetchTrips() {
      const { data, error } = await sb.from('trips').select('*');
      if (error) fail(error);
      return (data ?? []) as Row[];
    },

    async fetchTripDocs(tripIds) {
      const out: Row[] = [];
      for (let from = 0; ; from += PAGE) {
        const { data, error } = await sb
          .from('trip_docs')
          .select('*')
          .in('trip_id', tripIds)
          .order('trip_id')
          .order('coll')
          .order('id')
          .range(from, from + PAGE - 1);
        if (error) fail(error);
        const rows = (data ?? []) as Row[];
        out.push(...rows);
        if (rows.length < PAGE) return out;
      }
    },

    async fetchBlocks() {
      const { data, error } = await sb.from('user_blocks').select('*');
      if (error) fail(error);
      return (data ?? []) as Row[];
    },

    async getRow(ref) {
      const { data, error } = await sb.from(ref.table).select('*').match(keyOf(ref)).maybeSingle();
      if (error) fail(error);
      return (data as Row | null) ?? null;
    },

    async updateIf(ref, row, expectedUpdatedAt) {
      const { data, error } = await sb.from(ref.table).update(row).match(keyOf(ref)).eq('updated_at', expectedUpdatedAt).select('updated_at');
      if (error) fail(error);
      return Array.isArray(data) && data.length > 0;
    },

    async insertIfAbsent(ref, row) {
      const { error } = await sb.from(ref.table).insert(row);
      if (!error) return true;
      if (error.code === '23505') return false;
      return fail(error);
    },

    async joinTrip(code: string, member: Doc) {
      const { data, error } = await sb.rpc('join_trip', { p_code: code, p_member: member });
      if (error) fail(error);
      return typeof data === 'string' && data ? data : null;
    },

    subscribe(onChange: (c: RemoteChange) => void, onReconnect?: () => void) {
      const channel = sb.channel(`twg-sync-${Date.now()}`);
      for (const table of ['trips', 'trip_docs'] as const) {
        channel.on('postgres_changes', { event: '*', schema: 'public', table }, (p) => {
          const type = p.eventType as RemoteChange['type'];
          onChange({ table, type, row: (type === 'DELETE' ? p.old : p.new) as Row });
        });
      }
      let joined = false;
      channel.subscribe((status) => {
        // Live updates (re)connected: catch up on anything missed while away.
        if (status === 'SUBSCRIBED') {
          if (joined) onReconnect?.();
          joined = true;
        }
      });
      return () => void sb.removeChannel(channel);
    },
  };
}
