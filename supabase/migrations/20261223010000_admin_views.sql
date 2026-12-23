-- Atlas — easy-to-read views for the team, in the Supabase dashboard only.
--
-- The app's tables hold ids and JSON. These views show the same data with names, dates and dollars.
--   * Read only, and nothing here changes the app's tables or rules.
--   * The `admin` schema isn't served by the API, and app users have no access to it.
--   * Anonymous needs stay anonymous, block lists are left out (the policy calls them private),
--     and so are booking confirmation codes and photo data.
-- To see them: Table Editor → schema menu → admin. To remove them: drop schema admin cascade;

create schema admin;
revoke all on schema admin from public, anon, authenticated;

/* ─────────────────────────── helpers (one odd value must never break a view) ─────────────────────────── */

create function admin.num(v text) returns numeric language sql immutable set search_path = ''
  as $$ select case when v ~ '^-?[0-9]{1,15}(\.[0-9]+)?$' then v::numeric end $$;

create function admin.at(ms text) returns timestamptz language sql stable set search_path = ''
  as $$ select to_timestamp((case when admin.num(ms) between 1 and 9999999999999 then admin.num(ms) end / 1000)::double precision) $$;

create function admin.usd(cents text) returns numeric language sql immutable set search_path = ''
  as $$ select round(admin.num(cents) / 100, 2) $$;

-- A person's name: their profile, else their name on that trip, else "Former traveler".
create function admin.who(u text, trip text default null) returns text language sql stable set search_path = '' as $$
  select case when u is null then null else coalesce(
    (select nullif(p.data ->> 'displayName', '') from public.profiles p where p.uid::text = u),
    (select nullif(d.data ->> 'displayName', '') from public.trip_docs d where d.trip_id = trip and d.coll = 'members' and d.id = u),
    'Former traveler') end $$;

create function admin.trip_name(t text) returns text language sql stable set search_path = ''
  as $$ select data ->> 'name' from public.trips where id = t $$;

create function admin.doc_title(t text, c text, i text) returns text language sql stable set search_path = ''
  as $$ select data ->> 'title' from public.trip_docs where trip_id = t and coll = c and id = i $$;

create function admin.list(v jsonb) returns text language sql immutable set search_path = '' as $$
  select string_agg(x, ', ') from jsonb_array_elements_text(case when jsonb_typeof(v) = 'array' then v else '[]'::jsonb end) x $$;

revoke all on all functions in schema admin from public, anon, authenticated;

/* ─────────────────────────── people and trips ─────────────────────────── */

create view admin.people as
select admin.who(u.id::text) as name, u.email::text as email,
       (select count(*) from public.trips t where u.id = any (t.member_uids)) as trips,
       (select string_agg(t.data ->> 'name', ', ' order by t.data ->> 'startDate') from public.trips t where u.id = any (t.member_uids)) as trip_names,
       admin.list(p.data -> 'vibes') as travel_style, p.data ->> 'pace' as pace,
       u.created_at as joined, u.last_sign_in_at as last_sign_in, u.id as user_id
  from auth.users u left join public.profiles p on p.uid = u.id
 order by u.created_at desc nulls last;

create view admin.trips as
select t.data ->> 'name' as trip, t.data ->> 'destination' as destination,
       t.data ->> 'startDate' as starts, t.data ->> 'endDate' as ends,
       admin.who(t.organizer_uid::text, t.id) as organizer, cardinality(t.member_uids) as people,
       (select string_agg(admin.who(m::text, t.id), ', ') from unnest(t.member_uids) m) as crew,
       (select admin.usd(sum(admin.num(d.data ->> 'amountCents'))::text) from public.trip_docs d where d.trip_id = t.id and d.coll = 'expenses') as spent_usd,
       (select count(*) from public.trip_docs d where d.trip_id = t.id and d.coll = 'messages') as messages,
       t.data ->> 'inviteCode' as invite_code, admin.at(t.data ->> 'createdAt') as created, t.id as trip_id
  from public.trips t
 order by admin.at(t.data ->> 'createdAt') desc nulls last;

create view admin.trip_members as
select admin.trip_name(d.trip_id) as trip, admin.who(d.id, d.trip_id) as name, d.data ->> 'role' as role,
       d.data ->> 'status' as status, admin.at(d.data ->> 'joinedAt') as joined, d.trip_id, d.id as user_id
  from public.trip_docs d where d.coll = 'members'
 order by 1, 5;

/* ─────────────────────────── what people post ─────────────────────────── */

create view admin.messages as
select admin.trip_name(d.trip_id) as trip, admin.who(d.data ->> 'authorUid', d.trip_id) as sender, d.data ->> 'text' as message,
       admin.at(d.data ->> 'createdAt') as sent, d.trip_id, d.id as message_id
  from public.trip_docs d where d.coll = 'messages'
 order by admin.at(d.data ->> 'createdAt') desc nulls last;

create view admin.story_posts as
select admin.trip_name(d.trip_id) as trip, admin.who(d.data ->> 'authorUid', d.trip_id) as author, d.data ->> 'kind' as kind,
       d.data ->> 'caption' as caption, d.data ->> 'placeName' as place, d.data ->> 'day' as day,
       d.data ->> 'thumbBase64' is not null as has_photo, admin.at(d.data ->> 'createdAt') as posted,
       admin.at(d.data ->> 'expireAtMs') as deleted_after, d.trip_id, d.id as post_id
  from public.trip_docs d where d.coll = 'posts'
 order by admin.at(d.data ->> 'createdAt') desc nulls last;

create view admin.reports as
select r.created_at as reported, r.status, r.reason, r.details as note, admin.who(r.reporter_uid::text, r.trip_id) as reported_by,
       admin.who(r.author_uid::text, r.trip_id) as author, admin.trip_name(r.trip_id) as trip,
       case r.coll when 'messages' then 'message' else 'story post' end as what,
       coalesce(r.snapshot ->> 'text', r.snapshot ->> 'caption') as content, r.trip_id, r.content_id, r.id as report_id
  from public.content_reports r
 order by (r.status = 'open') desc, r.created_at desc;

/* ─────────────────────────── planning ─────────────────────────── */

create view admin.plans as
select admin.trip_name(d.trip_id) as trip, d.data ->> 'day' as day, d.data ->> 'startTime' as time, d.data ->> 'title' as plan,
       d.data ->> 'kind' as kind, d.data ->> 'status' as status, d.data -> 'location' ->> 'name' as place,
       admin.usd(d.data ->> 'estCostCents') as est_cost_usd, admin.who(d.data ->> 'proposedBy', d.trip_id) as proposed_by,
       d.data ->> 'notes' as notes, d.trip_id, d.id as plan_id
  from public.trip_docs d where d.coll = 'items'
 order by 1, 2 nulls last, 3 nulls last;

create view admin.trip_ideas as
select admin.trip_name(d.trip_id) as trip, d.data ->> 'title' as idea, d.data ->> 'category' as category,
       admin.usd(d.data ->> 'estCostCents') as est_cost_usd, d.data -> 'source' ->> 'kind' as came_from,
       (select count(*) from public.trip_docs s where s.trip_id = d.trip_id and s.coll = 'swipes' and s.data ->> 'cardId' = d.id and s.data ->> 'decision' in ('yes', 'must')) as yes_votes,
       (select count(*) from public.trip_docs s where s.trip_id = d.trip_id and s.coll = 'swipes' and s.data ->> 'cardId' = d.id and s.data ->> 'decision' = 'no') as no_votes,
       admin.at(d.data ->> 'createdAt') as added, d.trip_id, d.id as idea_id
  from public.trip_docs d where d.coll = 'cards'
 order by 1, 2;

create view admin.swipes as
select admin.trip_name(d.trip_id) as trip, admin.who(d.data ->> 'uid', d.trip_id) as name,
       admin.doc_title(d.trip_id, 'cards', d.data ->> 'cardId') as idea,
       case d.coll when 'vetoes' then 'veto' else d.data ->> 'decision' end as answer, d.data ->> 'reason' as reason,
       admin.at(d.data ->> 'at') as answered, d.trip_id
  from public.trip_docs d where d.coll in ('swipes', 'vetoes')
 order by 1, 3, 2;

create view admin.decisions as
select admin.trip_name(d.trip_id) as trip, d.data ->> 'title' as decision, admin.at(d.data ->> 'deadlineAt') as deadline,
       admin.at(d.data ->> 'lockedAt') as locked, admin.who(d.data ->> 'createdBy', d.trip_id) as created_by, d.trip_id, d.id as decision_id
  from public.trip_docs d where d.coll = 'decisions'
 order by 1, 3;

create view admin.checklist as
select admin.trip_name(d.trip_id) as trip, d.data ->> 'text' as item, d.data ->> 'category' as list,
       admin.who(d.data ->> 'assigneeUid', d.trip_id) as assigned_to, d.data ->> 'done' = 'true' as done, d.trip_id, d.id as item_id
  from public.trip_docs d where d.coll = 'checklist'
 order by 1, 3, 2;

create view admin.needs as
select admin.trip_name(d.trip_id) as trip, coalesce(nullif(d.data ->> 'displayName', ''), 'Anonymous') as name,
       admin.list(d.data -> 'flags') as needs, d.trip_id
  from public.trip_docs d where d.coll = 'needs'
 order by 1, 2;

/* ─────────────────────────── money ─────────────────────────── */

create view admin.expenses as
select admin.trip_name(d.trip_id) as trip, d.data ->> 'description' as expense, admin.usd(d.data ->> 'amountCents') as amount_usd,
       admin.who(d.data ->> 'payerUid', d.trip_id) as paid_by,
       (select string_agg(admin.who(s.key, d.trip_id) || ' $' || coalesce(admin.usd(s.value), 0), ', ')
          from jsonb_each_text(case when jsonb_typeof(d.data -> 'splitCents') = 'object' then d.data -> 'splitCents' else '{}'::jsonb end) s) as split,
       d.data ->> 'spendCategory' as category, d.data ->> 'day' as day, admin.at(d.data ->> 'createdAt') as added, d.trip_id, d.id as expense_id
  from public.trip_docs d where d.coll = 'expenses'
 order by admin.at(d.data ->> 'createdAt') desc nulls last;

create view admin.payments as
select admin.trip_name(d.trip_id) as trip, admin.who(d.data ->> 'fromUid', d.trip_id) as paid_by, admin.who(d.data ->> 'toUid', d.trip_id) as paid_to,
       admin.usd(d.data ->> 'amountCents') as amount_usd, admin.at(d.data ->> 'createdAt') as paid, d.trip_id, d.id as payment_id
  from public.trip_docs d where d.coll = 'payments'
 order by admin.at(d.data ->> 'createdAt') desc nulls last;

revoke all on all tables in schema admin from public, anon, authenticated;
