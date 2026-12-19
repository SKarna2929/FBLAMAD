-- Together We Go — accounts and online trips.
--
-- Principles (ported from the old firestore.rules):
--   * Only a trip's members can read anything inside it. Row level security on every table.
--   * Joining happens only through join_trip(code): it adds the caller and nobody else.
--     Invite codes can't be listed, so knowing a code is the only way in.
--   * Ownership is encoded in ids where it matters: swipes `<uid>_<card>`, vetoes `<uid>_1|2`.
--   * Trip-wide and destructive actions are organizer-only.
--   * Private budget caps have no table at all: they never leave the phone. The shared comfort
--     zone may only hold {minTier, epoch, publishedCount} and its minimum only goes down.
--   * Checks that compare a row before and after an update live in triggers; they raise
--     42501 (insufficient_privilege) so the app drops the change instead of retrying it.

create or replace function public.now_ms() returns bigint
  language sql stable set search_path = '' as $$ select (extract(epoch from now()) * 1000)::bigint $$;

/* ─────────────────────────── tables ─────────────────────────── */

create table public.trips (
  id            text primary key check (char_length(id) between 1 and 64),
  organizer_uid uuid not null,
  member_uids   uuid[] not null,
  data          jsonb not null,
  updated_at    bigint not null default 0
);
create index trips_member_uids_idx on public.trips using gin (member_uids);

create table public.trip_docs (
  trip_id    text not null references public.trips (id) on delete cascade,
  coll       text not null check (coll in ('members','cards','swipes','vetoes','items','decisions','expenses','payments','messages','checklist','posts','needs','meta')),
  id         text not null check (char_length(id) between 1 and 128),
  data       jsonb not null,
  updated_at bigint not null default 0,
  primary key (trip_id, coll, id)
);

create table public.invites (
  code       text primary key check (code ~ '^[A-Z0-9]{4,12}$'),
  trip_id    text not null references public.trips (id) on delete cascade,
  updated_at bigint not null default 0
);
create index invites_trip_id_idx on public.invites (trip_id);

create table public.profiles (
  uid        uuid primary key references auth.users (id) on delete cascade,
  data       jsonb not null,
  updated_at bigint not null default 0
);

alter table public.trips     enable row level security;
alter table public.trip_docs enable row level security;
alter table public.invites   enable row level security;
alter table public.profiles  enable row level security;

revoke all on public.trips, public.trip_docs, public.invites, public.profiles from anon;
grant select, insert, update, delete on public.trips, public.trip_docs, public.invites, public.profiles to authenticated;

/* ─────────────────────────── helpers ─────────────────────────── */

create or replace function public.is_member(t text) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.trips where id = t and (select auth.uid()) = any (member_uids))
$$;

create or replace function public.is_organizer(t text) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.trips where id = t and organizer_uid = (select auth.uid()))
$$;

/** True when the request comes from the app (not a definer function, the dashboard or a migration). */
create or replace function public.from_client() returns boolean
  language sql stable set search_path = '' as $$ select current_user in ('authenticated', 'anon') $$;

create or replace function public.deny(msg text) returns void
  language plpgsql set search_path = '' as $$ begin raise exception '%', msg using errcode = '42501'; end $$;

/* ─────────────────────────── trips ─────────────────────────── */

create policy trips_select on public.trips for select to authenticated
  using ((select auth.uid()) = any (member_uids));

-- The app saves with "insert, or update if it exists", and Postgres checks this insert rule even
-- when the save ends up updating, so it can't demand a one-person member list. The trigger
-- forces a brand-new trip to start with only its creator.
create policy trips_insert on public.trips for insert to authenticated
  with check (organizer_uid = (select auth.uid()));

-- Any member may write; the trigger decides what each of them may change.
create policy trips_update on public.trips for update to authenticated
  using ((select auth.uid()) = any (member_uids)) with check (true);

create policy trips_delete on public.trips for delete to authenticated
  using (organizer_uid = (select auth.uid()));

-- Membership never changes through a trip save: people join with join_trip(), and they leave
-- (or are removed) when their member entry is marked "left" (see trip_docs_after). So a stale
-- copy of the trip can never drop someone who just joined, and nobody can add anyone else.
-- Runs as the caller (not security definer), so from_client() sees who is really writing.
create or replace function public.trips_guard() returns trigger
  language plpgsql set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if public.from_client() then
    if tg_op = 'INSERT' then
      new.member_uids := array[me];
    else
      new.member_uids := old.member_uids;
      if old.organizer_uid is distinct from me then
        -- Not the organizer: nothing in your copy of the trip is saved.
        new.data := old.data;
        new.organizer_uid := old.organizer_uid;
      elsif not (new.organizer_uid = any (new.member_uids)) then
        new.organizer_uid := old.organizer_uid;
      end if;
    end if;
  end if;
  new.data := new.data
    || jsonb_build_object('id', new.id, 'memberUids', to_jsonb(new.member_uids), 'organizerUid', new.organizer_uid::text);
  return new;
end $$;

create trigger trips_guard before insert or update on public.trips
  for each row execute function public.trips_guard();

/* ─────────────────────────── trip documents ─────────────────────────── */

create or replace function public.trip_doc_write_ok(t text, c text, doc_id text, d jsonb, is_insert boolean) returns boolean
  language sql stable set search_path = '' as $$
  select case c
    when 'members' then
      public.is_organizer(t) or (public.is_member(t) and doc_id = (select auth.uid())::text and d ->> 'uid' = (select auth.uid())::text)
    when 'swipes' then
      public.is_member(t) and starts_with(doc_id, (select auth.uid())::text || '_') and d ->> 'uid' = (select auth.uid())::text
    when 'vetoes' then
      public.is_member(t) and doc_id in ((select auth.uid())::text || '_1', (select auth.uid())::text || '_2')
      and d ->> 'uid' = (select auth.uid())::text
    when 'meta' then
      public.is_member(t) and doc_id = 'comfort'
      and (select coalesce(bool_and(k in ('id','minTier','epoch','publishedCount','updatedAt')), true) from jsonb_object_keys(d) k)
      and jsonb_typeof(d -> 'minTier') = 'number' and (d ->> 'minTier')::numeric in (1, 2, 3, 4)
    when 'decisions' then public.is_organizer(t)
    when 'expenses' then
      public.is_member(t) and jsonb_typeof(d -> 'amountCents') = 'number'
      and (d ->> 'amountCents')::numeric > 0 and (d ->> 'amountCents')::numeric = trunc((d ->> 'amountCents')::numeric)
    when 'messages' then
      public.is_member(t) and d ->> 'authorUid' = (select auth.uid())::text
      and jsonb_typeof(d -> 'text') = 'string' and char_length(d ->> 'text') <= 500
    when 'posts' then
      public.is_member(t)
      and (d ->> 'authorUid' = (select auth.uid())::text
           or (public.is_organizer(t) and exists (select 1 from public.trip_docs x where x.trip_id = t and x.coll = 'posts' and x.id = doc_id)))
      and (d -> 'thumbBase64' is null or jsonb_typeof(d -> 'thumbBase64') = 'null' or char_length(d ->> 'thumbBase64') <= 140000)
    when 'needs' then
      public.is_member(t)
      and (select coalesce(bool_and(k in ('id','flags','displayName','updatedAt')), true) from jsonb_object_keys(d) k)
      and (d -> 'displayName' is null or jsonb_typeof(d -> 'displayName') = 'null' or doc_id = (select auth.uid())::text)
    when 'items' then public.is_member(t)
    when 'cards' then public.is_member(t)
    when 'checklist' then public.is_member(t)
    when 'payments' then public.is_member(t)
    else false
  end
$$;

create or replace function public.trip_doc_delete_ok(t text, c text, doc_id text, d jsonb) returns boolean
  language sql stable set search_path = '' as $$
  select case c
    when 'members' then public.is_organizer(t)
    when 'swipes' then public.is_member(t) and starts_with(doc_id, (select auth.uid())::text || '_')
    when 'vetoes' then public.is_organizer(t)
      or (public.is_member(t) and doc_id in ((select auth.uid())::text || '_1', (select auth.uid())::text || '_2'))
    when 'meta' then false
    when 'decisions' then public.is_organizer(t)
    when 'expenses' then public.is_member(t) and (d ->> 'payerUid' = (select auth.uid())::text or public.is_organizer(t))
    when 'messages' then public.is_member(t) and (d ->> 'authorUid' = (select auth.uid())::text or public.is_organizer(t))
    when 'posts' then public.is_member(t) and (d ->> 'authorUid' = (select auth.uid())::text or public.is_organizer(t))
    when 'needs' then public.is_member(t)
    when 'items' then public.is_member(t)
    when 'cards' then public.is_member(t)
    when 'checklist' then public.is_member(t)
    when 'payments' then public.is_member(t)
    else false
  end
$$;

create policy trip_docs_select on public.trip_docs for select to authenticated
  using (public.is_member(trip_id));
create policy trip_docs_insert on public.trip_docs for insert to authenticated
  with check (public.trip_doc_write_ok(trip_id, coll, id, data, true));
create policy trip_docs_update on public.trip_docs for update to authenticated
  using (public.is_member(trip_id))
  with check (public.trip_doc_write_ok(trip_id, coll, id, data, false));
create policy trip_docs_delete on public.trip_docs for delete to authenticated
  using (public.trip_doc_delete_ok(trip_id, coll, id, data));

create or replace function public.trip_docs_guard() returns trigger
  language plpgsql set search_path = '' as $$
declare me text := (select auth.uid())::text;
begin
  new.data := new.data || jsonb_build_object('id', new.id);
  if tg_op = 'UPDATE' and public.from_client() then
    if new.trip_id <> old.trip_id or new.coll <> old.coll or new.id <> old.id then
      perform public.deny('Documents can’t be moved.');
    end if;
    if new.coll = 'members' and not public.is_organizer(new.trip_id) and old.data ->> 'role' is distinct from new.data ->> 'role' then
      perform public.deny('Only the organizer can change roles.');
    end if;
    if new.coll = 'meta' then
      if (new.data ->> 'epoch')::numeric > (old.data ->> 'epoch')::numeric then
        if not public.is_organizer(new.trip_id) then perform public.deny('Only the organizer can start a new budget round.'); end if;
      elsif (new.data ->> 'epoch')::numeric = (old.data ->> 'epoch')::numeric then
        if (new.data ->> 'minTier')::numeric > (old.data ->> 'minTier')::numeric
           or coalesce((new.data ->> 'publishedCount')::numeric, 0) < coalesce((old.data ->> 'publishedCount')::numeric, 0) then
          perform public.deny('The comfort zone can only go down.');
        end if;
      else
        perform public.deny('The comfort zone can’t go back a round.');
      end if;
    end if;
    if new.coll = 'expenses' and not public.is_organizer(new.trip_id) and old.data ->> 'payerUid' is distinct from me
       and (new.data -> 'amountCents') is distinct from (old.data -> 'amountCents') then
      perform public.deny('Only the payer or organizer can change the amount.');
    end if;
    if new.coll = 'messages' then perform public.deny('Messages can’t be edited.'); end if;
  end if;
  return new;
end $$;

create trigger trip_docs_guard before insert or update on public.trip_docs
  for each row execute function public.trip_docs_guard();

-- Someone's member entry was just marked "left" (by them or by the organizer): take them off
-- the trip. If they organized it, hand it to the member already marked organizer, else the
-- longest-standing member; if nobody is left, the trip is deleted.
create or replace function public.trip_docs_after() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  t public.trips;
  leaver uuid;
  heir uuid;
begin
  if new.coll <> 'members' or new.data ->> 'status' is distinct from 'left'
     or (tg_op = 'UPDATE' and old.data ->> 'status' = 'left') then
    return null;
  end if;
  select * into t from public.trips where id = new.trip_id for update;
  if not found then return null; end if;
  leaver := new.id::uuid;
  if not (leaver = any (t.member_uids)) then return null; end if;
  if array_length(array_remove(t.member_uids, leaver), 1) is null then
    delete from public.trips where id = t.id;
    return null;
  end if;
  heir := t.organizer_uid;
  if heir = leaver then
    select d.id::uuid into heir from public.trip_docs d
     where d.trip_id = t.id and d.coll = 'members' and d.id <> leaver::text
       and d.id::uuid = any (t.member_uids) and coalesce(d.data ->> 'status', 'active') <> 'left'
     order by (d.data ->> 'role' = 'organizer') desc, coalesce((d.data ->> 'joinedAt')::numeric, 0), d.id
     limit 1;
    heir := coalesce(heir, (array_remove(t.member_uids, leaver))[1]);
  end if;
  update public.trips
     set member_uids = array_remove(member_uids, leaver), organizer_uid = heir,
         updated_at = greatest(updated_at + 1, public.now_ms())
   where id = t.id;
  return null;
end $$;

create trigger trip_docs_after after insert or update on public.trip_docs
  for each row execute function public.trip_docs_after();
revoke all on function public.trip_docs_after() from public, anon, authenticated;

/* ─────────────────────────── invites ─────────────────────────── */

-- No policy lets anyone list codes. Organizers see their own trips' codes (so the app can upsert).
create policy invites_select on public.invites for select to authenticated using (public.is_organizer(trip_id));
create policy invites_insert on public.invites for insert to authenticated with check (public.is_organizer(trip_id));
create policy invites_delete on public.invites for delete to authenticated using (public.is_organizer(trip_id));

/* ─────────────────────────── profiles ─────────────────────────── */

-- Name and avatar only (the app never writes an email here).
create policy profiles_select on public.profiles for select to authenticated using (true);
create policy profiles_insert on public.profiles for insert to authenticated with check (uid = (select auth.uid()));
create policy profiles_update on public.profiles for update to authenticated
  using (uid = (select auth.uid())) with check (uid = (select auth.uid()));

/* ─────────────────────────── joining ─────────────────────────── */

create or replace function public.join_trip(p_code text, p_member jsonb) returns text
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  t text;
  stamp bigint := public.now_ms();
begin
  if me is null then perform public.deny('Sign in to join a trip.'); end if;
  select trip_id into t from public.invites where code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  if t is null then return null; end if;

  update public.trips
     set member_uids = array_append(member_uids, me), updated_at = greatest(updated_at + 1, stamp)
   where id = t and not (me = any (member_uids));

  insert into public.trip_docs (trip_id, coll, id, data, updated_at)
  values (t, 'members', me::text,
          coalesce(p_member, '{}'::jsonb) || jsonb_build_object('id', me::text, 'uid', me::text, 'role', 'traveler', 'status', 'active', 'updatedAt', stamp),
          stamp)
  on conflict (trip_id, coll, id) do update
     set data = public.trip_docs.data || jsonb_build_object('status', 'active', 'updatedAt', stamp), updated_at = stamp
   where public.trip_docs.data ->> 'status' = 'left';
  return t;
end $$;

revoke all on function public.join_trip(text, jsonb) from public, anon;
grant execute on function public.join_trip(text, jsonb) to authenticated;
revoke all on function public.trips_guard(), public.trip_docs_guard() from public, anon, authenticated;
revoke all on function public.is_member(text), public.is_organizer(text) from public, anon;
grant execute on function public.is_member(text), public.is_organizer(text) to authenticated;

/* ─────────────────────────── live updates ─────────────────────────── */

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.trips, public.trip_docs;
  end if;
end $$;
