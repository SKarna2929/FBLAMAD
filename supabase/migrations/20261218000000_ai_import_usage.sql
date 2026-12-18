-- Atlas — daily cap on AI imports (import-ai Edge Function).
-- Only the Edge Function (service role) touches this, after it has checked who the caller is;
-- signed-in users have no direct access to the table or the function.

create table if not exists public.ai_import_usage (
  uid uuid not null references auth.users (id) on delete cascade,
  day date not null default current_date,
  count integer not null default 0,
  primary key (uid, day)
);

alter table public.ai_import_usage enable row level security;
-- No policies: nobody reads or writes the table directly.

-- Counts one import for the user today and returns the new count. Stops counting at the limit + 1,
-- so a stuck client can't run the number up.
create or replace function public.bump_ai_import(p_uid uuid, p_limit integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  if p_uid is null then
    raise exception 'no user' using errcode = '22004';
  end if;
  insert into public.ai_import_usage as u (uid, day, count)
  values (p_uid, current_date, 1)
  on conflict (uid, day) do update
    set count = least(u.count + 1, p_limit + 1)
  returning u.count into n;
  -- Old days are not needed.
  delete from public.ai_import_usage where uid = p_uid and day < current_date - 7;
  return n;
end;
$$;

revoke all on function public.bump_ai_import(uuid, integer) from public, anon, authenticated;
grant execute on function public.bump_ai_import(uuid, integer) to service_role;
