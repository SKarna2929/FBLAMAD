-- Atlas — account deletion, reporting and blocking (App Store guidelines 5.1.1(v) and 1.2).

/* ─────────────────────────── blocks ─────────────────────────── */

-- Who I don't want to see. Private: the other person is never told and can't find out.
create table public.user_blocks (
  blocker_uid  uuid not null references auth.users (id) on delete cascade,
  blocked_uid  uuid not null references auth.users (id) on delete cascade,
  blocked_name text not null default '' check (char_length(blocked_name) <= 60),
  updated_at   bigint not null default 0,
  primary key (blocker_uid, blocked_uid),
  check (blocker_uid <> blocked_uid)
);
create index user_blocks_blocked_idx on public.user_blocks (blocked_uid);

alter table public.user_blocks enable row level security;
revoke all on public.user_blocks from anon, authenticated;
grant select, insert, delete on public.user_blocks to authenticated;

create policy user_blocks_select on public.user_blocks for select to authenticated
  using (blocker_uid = (select auth.uid()));
create policy user_blocks_insert on public.user_blocks for insert to authenticated
  with check (blocker_uid = (select auth.uid()));
create policy user_blocks_delete on public.user_blocks for delete to authenticated
  using (blocker_uid = (select auth.uid()));

/* ─────────────────────────── reports ─────────────────────────── */

-- Reviewed by the Atlas team in the Supabase dashboard (see docs/app-store-review.md).
-- `snapshot` is copied by the server, so a report can't be faked and survives the author
-- deleting the original. No foreign key to trips, for the same reason.
create table public.content_reports (
  id           uuid primary key default gen_random_uuid(),
  reporter_uid uuid references auth.users (id) on delete set null,
  author_uid   uuid references auth.users (id) on delete set null,
  trip_id      text not null,
  coll         text not null check (coll in ('messages', 'posts')),
  content_id   text not null,
  reason       text not null check (reason in ('harassment', 'hate', 'sexual', 'violence', 'spam', 'other')),
  details      text check (char_length(details) <= 500),
  snapshot     jsonb,
  status       text not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  created_at   timestamptz not null default now(),
  unique (reporter_uid, trip_id, coll, content_id)
);
create index content_reports_author_idx on public.content_reports (author_uid);
create index content_reports_open_idx on public.content_reports (created_at) where status = 'open';

alter table public.content_reports enable row level security;
revoke all on public.content_reports from anon, authenticated;
grant select on public.content_reports to authenticated;

-- You can see the reports you made. Writing happens only through report_content().
create policy content_reports_select on public.content_reports for select to authenticated
  using (reporter_uid = (select auth.uid()));

create or replace function public.report_content(p_trip text, p_coll text, p_id text, p_reason text, p_details text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  d jsonb;
begin
  if me is null then perform public.deny('Sign in to report something.'); end if;
  if p_coll is null or p_coll not in ('messages', 'posts') then perform public.deny('That can’t be reported.'); end if;
  -- Same answer for "not there" and "not your trip", so this can't be used to probe for content.
  if public.is_member(p_trip) then
    select data into d from public.trip_docs where trip_id = p_trip and coll = p_coll and id = p_id;
  end if;
  if d is null then perform public.deny('That isn’t there any more.'); end if;
  if d ->> 'authorUid' = me::text then perform public.deny('You can’t report yourself.'); end if;

  insert into public.content_reports (reporter_uid, author_uid, trip_id, coll, content_id, reason, details, snapshot)
  values (me, (select u.id from auth.users u where u.id::text = d ->> 'authorUid'), p_trip, p_coll, p_id, p_reason,
          nullif(left(btrim(coalesce(p_details, '')), 500), ''), d)
  on conflict (reporter_uid, trip_id, coll, content_id) do nothing;
end $$;

revoke all on function public.report_content(text, text, text, text, text) from public, anon;
grant execute on function public.report_content(text, text, text, text, text) to authenticated;

/* ─────────────────────────── deleting an account ─────────────────────────── */

-- Deletes the caller's own account; there is no way to name anybody else.
--   removed   messages, posts, swipes, vetoes, needs, RSVPs, to-do assignments, member entries
--             (name and avatar), profile, blocks, AI import count, and finally the sign-in itself
--   handed on trips they organize, to the member already marked organizer, else the
--             longest-standing one; a trip with nobody left is deleted
--   kept      shared expenses and payments, so everyone else's balances still add up. They hold
--             only the old random account id, which the app shows as "Former traveler".
-- Anonymous needs carry a random token that only the phone knows, so the phone passes its tokens.
-- Everything happens in one transaction: it all goes, or nothing does. Safe to run twice.
create or replace function public.delete_account(p_need_tokens text[] default '{}') returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  t public.trips;
  rest uuid[];
  heir uuid;
  stamp bigint := public.now_ms();
begin
  if me is null then perform public.deny('Sign in to delete your account.'); end if;

  -- Anonymous needs, only on trips I'm on. Must run while I'm still a member.
  delete from public.trip_docs d
   using public.trips tr
   where tr.id = d.trip_id and me = any (tr.member_uids)
     and d.coll = 'needs' and starts_with(d.id, 'anon-') and d.id = any (coalesce(p_need_tokens, '{}'));

  -- Unpin my announcements before they disappear.
  update public.trips tr
     set data = tr.data || '{"pinnedMessageId": null}'::jsonb, updated_at = greatest(tr.updated_at + 1, stamp)
   where exists (select 1 from public.trip_docs d
                  where d.trip_id = tr.id and d.coll = 'messages' and d.id = tr.data ->> 'pinnedMessageId'
                    and d.data ->> 'authorUid' = me::text);

  for t in select * from public.trips where me = any (member_uids) for update loop
    rest := array_remove(t.member_uids, me);
    if cardinality(rest) = 0 then
      delete from public.trips where id = t.id;
      continue;
    end if;
    heir := t.organizer_uid;
    if heir = me then
      select d.id::uuid into heir from public.trip_docs d
       where d.trip_id = t.id and d.coll = 'members' and d.id = any (rest::text[])
         and coalesce(d.data ->> 'status', 'active') <> 'left'
       order by (d.data ->> 'role' = 'organizer') desc, coalesce((d.data ->> 'joinedAt')::numeric, 0), d.id
       limit 1;
      heir := coalesce(heir, rest[1]);
      update public.trip_docs
         set data = data || '{"role": "organizer"}'::jsonb, updated_at = greatest(updated_at + 1, stamp)
       where trip_id = t.id and coll = 'members' and id = heir::text;
    end if;
    update public.trips
       set member_uids = rest, organizer_uid = heir, updated_at = greatest(updated_at + 1, stamp)
     where id = t.id;
  end loop;

  -- What I wrote, on every trip, including ones I left earlier.
  delete from public.trip_docs
   where (coll in ('messages', 'posts') and data ->> 'authorUid' = me::text)
      or (coll in ('swipes', 'vetoes') and starts_with(id, me::text || '_'))
      or (coll in ('members', 'needs') and id = me::text);
  update public.trip_docs
     set data = data #- array['rsvp', me::text], updated_at = greatest(updated_at + 1, stamp)
   where coll = 'items' and data -> 'rsvp' ->> me::text is not null;
  update public.trip_docs
     set data = data || '{"assigneeUid": null}'::jsonb, updated_at = greatest(updated_at + 1, stamp)
   where coll = 'checklist' and data ->> 'assigneeUid' = me::text;

  -- Reports stay as anonymous records; the words and photos in them go.
  update public.content_reports set snapshot = null where author_uid = me;
  update public.content_reports set details = null where reporter_uid = me;

  -- Profile, blocks and import counts go with the sign-in (on delete cascade).
  delete from auth.users where id = me;
end $$;

revoke all on function public.delete_account(text[]) from public, anon;
grant execute on function public.delete_account(text[]) to authenticated;
