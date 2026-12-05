-- Batch 6: the waitlist per person, customers brought from an old system, a deposit through the business's own
-- payment link, and a weekly knock for the owner.

-- Somebody waiting for a full day may have asked for one person; `had` = the times that were free for them
-- when they joined (an hour that was already there is not news, only one that opened since).
alter table public.rep_waits
  add column if not exists seat int not null default 0 check (seat between 0 and 10),
  add column if not exists had text not null default '' check (had ~ '^[0-9:,]{0,1200}$'); -- fixed in 20261205204544 (Postgres repetition counts stop at 255)

-- Names and phones of the business's customers, pasted from its old system. Nobody is messaged because of it;
-- the owner sees them in the customer list. They go with the business, or a year after they were brought
-- if that phone had nothing at the business since.
create table if not exists public.rep_contacts (
  profile_id bigint not null references public.rep_profiles (id) on delete cascade,
  phone text not null check (phone ~ '^972[0-9]{8,9}$'),
  name text not null check (char_length(name) between 1 and 60),
  created_at timestamptz not null default now(),
  primary key (profile_id, phone)
);
alter table public.rep_contacts enable row level security;
revoke all on public.rep_contacts from anon, authenticated, public;
grant select, insert, update, delete on public.rep_contacts to service_role;

select cron.schedule('one-contacts-housekeeping', '47 3 * * *', $$
  delete from public.rep_contacts c
  where c.created_at < now() - interval '1 year'
    and not exists (select 1 from public.rep_orders o where o.profile_id = c.profile_id and o.phone = c.phone and o.created_at > now() - interval '1 year');
$$);

-- A deposit (agorot) the business asks for a new appointment, paid through its own link. ONE never sees the
-- payment: the customer says they paid, the owner marks that it arrived.
alter table public.rep_orders
  add column if not exists deposit int not null default 0 check (deposit between 0 and 100000),
  add column if not exists deposit_said_at timestamptz,
  add column if not exists deposit_at timestamptz;

-- the owner is rung when a customer says they paid (the alert has no content; it only opens the console)
drop trigger if exists rep_orders_tell_paid on public.rep_orders;
create trigger rep_orders_tell_paid after update of deposit_said_at on public.rep_orders for each row
  when (old.deposit_said_at is null and new.deposit_said_at is not null)
  execute function rep_private.tell('paid');

-- Sunday morning: an owner who had anything take place last week gets one knock to look at the week.
create or replace function rep_private.week_knock() returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  pid bigint;
  n int := 0;
begin
  for pid in
    select distinct o.profile_id
    from public.rep_orders o
    join public.rep_profiles p on p.id = o.profile_id
    where o.kind in ('booking', 'order') and o.status in ('confirmed', 'done', 'noshow')
      and coalesce(o.starts_at, o.created_at) >= now() - interval '7 days'
      and coalesce(o.starts_at, o.created_at) < now()
      and p.status = 'live'
      and exists (select 1 from public.rep_push x where x.profile_id = o.profile_id)
  loop
    perform net.http_post(
      url := 'https://dkkxecnfqkcpjjapbesy.supabase.co/functions/v1/net?forceFunctionRegion=ap-southeast-2',
      body := jsonb_build_object('action', 'hook', 'profile_id', pid, 'kind', 'week'),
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
  raise log 'rep_private.week_knock: %', sqlerrm;
  return n;
end;
$$;
revoke all on function rep_private.week_knock() from public, anon, authenticated;

-- 05:30 UTC on Sunday = 07:30 in Israel in winter, 08:30 in summer
select cron.schedule('one-week-knock', '30 5 * * 0', $$ select rep_private.week_knock(); $$);
