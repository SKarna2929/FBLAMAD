-- Together We Go — initial schema.
--
-- Conventions
--   * Ids are text. Users get server-generated UUIDv7 strings; trip documents keep the ids the
--     phone generated offline, so a retried create is naturally idempotent.
--   * Money is bigint CENTS with CHECK constraints. Never floats.
--   * `updated_at_ms` is the writer's clock in epoch milliseconds (the same `updatedAt` the app
--     stores); `version` is the server's per-row counter and is what conflict checks use.
--   * Deletes are tombstones (`deleted_at`) so the sync feed can deliver them.
--   * Row-level security is the second line of defence behind the application's own checks:
--     every transaction declares who it runs as (see app_user / app_is_system below).

create extension if not exists citext;

create table schema_migrations (
  name       text primary key,
  applied_at timestamptz not null default now()
);

/* ───────────────────────────── Request context ───────────────────────────── */

create function app_user() returns text language sql stable as $$
  select nullif(current_setting('app.user_id', true), '')
$$;

create function app_is_system() returns boolean language sql stable as $$
  select coalesce(current_setting('app.system', true), '') = 'on'
$$;

/* ───────────────────────────── Identity ───────────────────────────── */

create table users (
  id                text primary key,
  email             citext not null unique,
  email_verified_at timestamptz,
  password_hash     text,                                  -- argon2id; null for social-only accounts
  display_name      text not null check (char_length(display_name) between 1 and 40),
  profile           jsonb not null default '{}'::jsonb,    -- avatar, vibes: what users/{uid} holds in the app
  version           bigint not null default 1,
  updated_at_ms     bigint not null,
  created_at        timestamptz not null default now()
);

create table identities (
  provider text not null check (provider in ('google', 'apple')),
  subject  text not null,
  user_id  text not null references users on delete cascade,
  primary key (provider, subject)
);

create table refresh_tokens (
  id                  text primary key,
  user_id             text not null references users on delete cascade,
  family_id           text not null,                       -- one sign-in = one family
  token_hash          text not null unique,                -- hex sha-256 of the opaque token
  expires_at_ms          bigint not null,                  -- sliding
  absolute_expires_at_ms bigint not null,                  -- hard stop for the family
  rotated_at_ms          bigint,                           -- set when exchanged for a new token
  revoked_at_ms          bigint,
  created_at          timestamptz not null default now()
);
create index refresh_tokens_by_family on refresh_tokens (family_id);
create index refresh_tokens_by_user on refresh_tokens (user_id);

create table one_time_tokens (
  token_hash text primary key,
  user_id    text not null references users on delete cascade,
  purpose    text not null check (purpose in ('verify_email', 'reset_password')),
  expires_at_ms bigint not null,
  used_at_ms    bigint
);

/* ───────────────────────────── Trips & members ───────────────────────────── */

create table trips (
  id            text primary key check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  organizer_id  text not null references users,
  invite_code   text not null unique check (invite_code ~ '^[A-Z0-9]{6}$'),
  name          text not null check (char_length(name) between 1 and 60),
  destination   text not null check (char_length(destination) between 1 and 120),
  start_date    date not null,
  end_date      date not null check (end_date >= start_date),
  data          jsonb not null default '{}'::jsonb,        -- the rest of the trip document
  version       bigint not null default 1,
  updated_at_ms bigint not null,
  deleted_at    timestamptz
);

create table memberships (
  trip_id       text not null references trips on delete cascade,
  user_id       text not null references users on delete cascade,
  role          text not null default 'traveler' check (role in ('organizer', 'traveler')),
  status        text not null default 'active' check (status in ('active', 'left', 'removed')),
  profile       jsonb not null default '{}'::jsonb,        -- displayName + avatar shown to the crew
  joined_at_ms  bigint not null,
  version       bigint not null default 1,
  updated_at_ms bigint not null,
  primary key (trip_id, user_id)
);
create index memberships_by_user on memberships (user_id) where status = 'active';

-- Runs with the owner's rights so policies can ask "is this person on the trip?" without
-- recursing into the memberships policy itself.
create function app_is_member(t text) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from memberships m where m.trip_id = t and m.user_id = app_user() and m.status = 'active')
$$;

create function app_is_organizer(t text) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from trips tr where tr.id = t and tr.organizer_id = app_user())
$$;

/* ───────────────────────────── Money ───────────────────────────── */

create table expenses (
  trip_id        text not null references trips on delete cascade,
  id             text not null check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  payer_id       text not null,
  description    text not null check (char_length(description) between 1 and 80),
  amount_cents   bigint not null check (amount_cents > 0 and amount_cents <= 100000000),
  spend_category text check (spend_category in ('food', 'stay', 'transport', 'activities', 'shopping', 'other')),
  spent_on       date,
  is_open        boolean not null default false,           -- others may still join by QR
  extra          jsonb not null default '{}'::jsonb,       -- split mode, lines, emoji… (no amounts)
  author_id      text not null,
  version        bigint not null default 1,
  updated_at_ms  bigint not null,
  deleted_at     timestamptz,
  primary key (trip_id, id)
);
create index expenses_by_day on expenses (trip_id, spent_on);

create table expense_splits (
  trip_id    text not null,
  expense_id text not null,
  user_id    text not null,
  cents      bigint not null check (cents >= 0),
  primary key (trip_id, expense_id, user_id),
  foreign key (trip_id, expense_id) references expenses on delete cascade
);

-- "Shares add up to the amount" is enforced by the database itself, checked at commit so an
-- expense and its shares can be written in any order inside one transaction.
create function assert_expense_balanced(t text, e text) returns void language plpgsql as $$
declare
  amount bigint;
  shares bigint;
begin
  select amount_cents into amount from expenses where trip_id = t and id = e;
  if not found then
    return;                                                -- expense deleted: nothing to balance
  end if;
  select coalesce(sum(cents), 0) into shares from expense_splits where trip_id = t and expense_id = e;
  if shares <> amount then
    raise exception 'expense % shares (%) do not add up to its amount (%)', e, shares, amount
      using errcode = 'check_violation', constraint = 'expense_balanced';
  end if;
end $$;

create function expense_balanced_from_split() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    perform assert_expense_balanced(old.trip_id, old.expense_id);
  else
    perform assert_expense_balanced(new.trip_id, new.expense_id);
  end if;
  return null;
end $$;

create function expense_balanced_from_expense() returns trigger language plpgsql as $$
begin
  perform assert_expense_balanced(new.trip_id, new.id);
  return null;
end $$;

create constraint trigger expense_balanced_on_splits
  after insert or update or delete on expense_splits
  deferrable initially deferred for each row execute function expense_balanced_from_split();

create constraint trigger expense_balanced_on_expense
  after insert or update of amount_cents on expenses
  deferrable initially deferred for each row execute function expense_balanced_from_expense();

create table payments (                                    -- Settle Up "mark as paid": never edited
  trip_id       text not null references trips on delete cascade,
  id            text not null check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  from_user_id  text not null,
  to_user_id    text not null check (to_user_id <> from_user_id),
  amount_cents  bigint not null check (amount_cents > 0 and amount_cents <= 100000000),
  created_at_ms bigint not null,
  author_id     text not null,
  version       bigint not null default 1,
  updated_at_ms bigint not null,
  deleted_at    timestamptz,
  primary key (trip_id, id)
);

/* ───────────────────────────── Everything else a trip owns ───────────────────────────── */

create table documents (
  trip_id       text not null references trips on delete cascade,
  collection    text not null check (collection in ('cards', 'swipes', 'vetoes', 'items', 'decisions', 'messages', 'checklist', 'posts', 'needs', 'meta')),
  id            text not null check (id ~ '^[A-Za-z0-9_.-]{1,160}$'),
  data          jsonb not null check (pg_column_size(data) <= 400000),
  author_id     text not null,
  version       bigint not null default 1,
  updated_at_ms bigint not null,
  deleted_at    timestamptz,
  primary key (trip_id, collection, id),
  -- Ownership lives in the id, exactly as in the app: a traveler can only ever hold their own
  -- swipes, and at most two vetoes (slots 1 and 2).
  constraint swipe_is_owned check (collection <> 'swipes' or (left(id, char_length(author_id) + 1) = author_id || '_' and data ->> 'uid' = author_id)),
  constraint veto_is_owned check (collection <> 'vetoes' or (id in (author_id || '_1', author_id || '_2') and data ->> 'uid' = author_id)),
  constraint comfort_zone_shape check (
    collection <> 'meta' or (id = 'comfort' and (data ->> 'minTier')::int between 1 and 4 and (data ->> 'epoch')::bigint >= 0 and (data ->> 'publishedCount')::int >= 0)
  ),
  constraint message_length check (collection <> 'messages' or deleted_at is not null or char_length(data ->> 'text') between 1 and 500)
);
create index documents_by_author on documents (author_id);

-- Earlier versions of mergeable documents, kept so two offline edits to different fields can be
-- merged against their common ancestor instead of one overwriting the other.
create table document_history (
  trip_id    text not null references trips on delete cascade,
  path       text not null,
  version    bigint not null,
  data       jsonb not null,
  created_at timestamptz not null default now(),
  primary key (trip_id, path, version)
);

/* ───────────────────────────── Sync feed ───────────────────────────── */

-- One row per committed change, in commit order. Phones pull "everything after seq N".
create table changes (
  seq        bigint generated always as identity primary key,
  trip_id    text,                                         -- null for account-level changes
  user_id    text,                                         -- set when the change concerns one person (their profile, their membership)
  path       text not null,
  version    bigint not null,
  deleted    boolean not null default false,
  created_at timestamptz not null default now()
);
create index changes_by_trip on changes (trip_id, seq);
create index changes_by_user on changes (user_id, seq) where user_id is not null;

create table idempotency_keys (                            -- one row per applied client operation
  op_id      text primary key,
  user_id    text not null,
  result     jsonb not null,
  created_at timestamptz not null default now()
);

create table audit_log (                                   -- who did what; never updated
  id       bigint generated always as identity primary key,
  actor_id text,
  trip_id  text,
  action   text not null,
  detail   jsonb,
  at       timestamptz not null default now()
);

/* ───────────────────────────── Row-level security ───────────────────────────── */

alter table trips enable row level security;
alter table memberships enable row level security;
alter table expenses enable row level security;
alter table expense_splits enable row level security;
alter table payments enable row level security;
alter table documents enable row level security;
alter table document_history enable row level security;

create policy trips_access on trips
  using (app_is_system() or organizer_id = app_user() or app_is_member(id))
  with check (app_is_system() or organizer_id = app_user() or app_is_member(id));

create policy memberships_access on memberships
  using (app_is_system() or user_id = app_user() or app_is_member(trip_id))
  with check (app_is_system() or app_is_member(trip_id) or app_is_organizer(trip_id));

create policy expenses_access on expenses
  using (app_is_system() or app_is_member(trip_id)) with check (app_is_system() or app_is_member(trip_id));
create policy expense_splits_access on expense_splits
  using (app_is_system() or app_is_member(trip_id)) with check (app_is_system() or app_is_member(trip_id));
create policy payments_access on payments
  using (app_is_system() or app_is_member(trip_id)) with check (app_is_system() or app_is_member(trip_id));
create policy documents_access on documents
  using (app_is_system() or app_is_member(trip_id)) with check (app_is_system() or app_is_member(trip_id));
create policy document_history_access on document_history
  using (app_is_system() or app_is_member(trip_id)) with check (app_is_system() or app_is_member(trip_id));

/* ───────────────────────────── Application role ───────────────────────────── */

-- The API assumes this role inside every transaction (DB_APP_ROLE=twg_app), so row-level
-- security applies even when the login role owns the tables.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'twg_app') then
    create role twg_app nologin;
  end if;
end $$;

grant usage on schema public to twg_app;
grant select, insert, update, delete on all tables in schema public to twg_app;
grant usage, select on all sequences in schema public to twg_app;
revoke insert, update, delete on schema_migrations from twg_app;
revoke update, delete on audit_log from twg_app;
