-- The owner opened a reminder for this appointment in WhatsApp. Whether it was
-- really sent stays with WhatsApp, so only "opened" is kept.
alter table public.rep_orders add column reminded_at timestamptz;
create index rep_orders_unreminded_idx on public.rep_orders (starts_at)
  where kind = 'booking' and status = 'confirmed' and reminded_at is null;

-- In the evening, an owner with appointments tomorrow that have no reminder yet
-- gets one alert. Alerts carry no content; it only opens the console.
create function rep_private.remind_tomorrow() returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  day date := (now() at time zone 'Asia/Jerusalem')::date + 1;
  pid bigint;
  n int := 0;
begin
  for pid in
    select distinct o.profile_id
    from public.rep_orders o
    join public.rep_profiles p on p.id = o.profile_id
    where o.kind = 'booking' and o.status = 'confirmed' and o.reminded_at is null and o.phone is not null
      and o.starts_at >= (day::timestamp at time zone 'Asia/Jerusalem')
      and o.starts_at < ((day + 1)::timestamp at time zone 'Asia/Jerusalem')
      and p.status = 'live'
      and exists (select 1 from public.rep_push x where x.profile_id = o.profile_id)
  loop
    perform net.http_post(
      url := 'https://dkkxecnfqkcpjjapbesy.supabase.co/functions/v1/net?forceFunctionRegion=ap-southeast-2',
      body := jsonb_build_object('action', 'hook', 'profile_id', pid, 'kind', 'remind'),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', 'sb_publishable_gDnOUz82cx0AflfmFoTL5A_SNbWeasq',
        'Authorization', 'Bearer sb_publishable_gDnOUz82cx0AflfmFoTL5A_SNbWeasq',
        'x-hook-secret', (select value #>> '{}' from public.rep_settings where key = 'hook_secret')
      ),
      timeout_milliseconds := 8000
    );
    n := n + 1;
  end loop;
  return n;
exception when others then
  raise log 'rep_private.remind_tomorrow: %', sqlerrm;
  return n;
end;
$$;
revoke all on function rep_private.remind_tomorrow() from public, anon, authenticated;

-- 17:00 UTC = 19:00 in Israel in winter, 20:00 in summer
select cron.schedule('one-remind-tomorrow', '0 17 * * *', $$ select rep_private.remind_tomorrow(); $$);
