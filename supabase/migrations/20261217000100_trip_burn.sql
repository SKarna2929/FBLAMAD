-- Trip Burn, server side: a Story Board post carries `expireAtMs` (set from the organizer's burn
-- policy). Once that time passes, the post is deleted from the database, not just hidden on
-- phones. Phones purge their own copies on launch; this removes the shared copy.

create or replace function public.burn_expired_posts() returns integer
language plpgsql security definer set search_path = public as $$
declare
  n integer;
begin
  delete from trip_docs
   where coll = 'posts'
     and jsonb_typeof(data -> 'expireAtMs') = 'number'
     and (data ->> 'expireAtMs')::numeric <= now_ms();
  get diagnostics n = row_count;
  return n;
end $$;

-- Only the scheduler runs it; nobody can call it from the app.
revoke execute on function public.burn_expired_posts() from public, anon, authenticated;

-- Every hour, where the pg_cron extension is available (it is on Supabase).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('trip-burn-expired-posts', '7 * * * *', 'select public.burn_expired_posts()');
  end if;
end $$;
