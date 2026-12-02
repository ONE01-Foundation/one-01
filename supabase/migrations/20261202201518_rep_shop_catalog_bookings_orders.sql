-- ONE for business, part 4: a catalog, a calendar and orders.
-- Same access model: only edge functions (service role) touch these tables.

create extension if not exists btree_gist with schema extensions;

alter table public.rep_profiles
  -- null = conversation only; 'service' = appointments; 'shop' = products or food
  add column mode text check (mode in ('service', 'shop')),
  add column shop jsonb not null default '{}'::jsonb check (jsonb_typeof(shop) = 'object');

create table public.rep_items (
  id bigint generated always as identity primary key,
  profile_id bigint not null references public.rep_profiles (id) on delete cascade,
  kind text not null check (kind in ('service', 'product')),
  section text not null default '' check (char_length(section) <= 40),
  name text not null check (char_length(name) between 1 and 80),
  about text not null default '' check (char_length(about) <= 300),
  price int check (price is null or price between 0 and 100000000), -- agorot; null = by arrangement
  minutes int check (minutes is null or minutes between 5 and 600),
  options jsonb not null default '[]'::jsonb check (jsonb_typeof(options) = 'array'),
  state text not null default 'on' check (state in ('on', 'out', 'off')),
  photo text check (photo is null or char_length(photo) <= 200),
  created_at timestamptz not null default now()
);
create index rep_items_profile_idx on public.rep_items (profile_id, id);

create table public.rep_orders (
  id bigint generated always as identity primary key,
  profile_id bigint not null references public.rep_profiles (id) on delete cascade,
  ref_hash text unique, -- the customer's own secret; null for a block the owner made
  kind text not null check (kind in ('booking', 'order', 'block')),
  lines jsonb not null default '[]'::jsonb check (jsonb_typeof(lines) = 'array'), -- names and prices as they were
  total int not null default 0,
  open_total boolean not null default false,
  starts_at timestamptz,
  ends_at timestamptz,
  seat int not null default 1 check (seat between 1 and 10),
  how text check (how in ('pickup', 'delivery')),
  address text not null default '' check (char_length(address) <= 160),
  name text not null default '' check (char_length(name) <= 60),
  phone text check (phone is null or phone ~ '^972[0-9]{8,9}$'),
  note text not null default '' check (char_length(note) <= 300),
  reply text not null default '' check (char_length(reply) <= 300),
  status text not null default 'new' check (status in ('new', 'confirmed', 'declined', 'cancelled', 'done')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind = 'order' or (starts_at is not null and ends_at > starts_at)),
  -- two people can't hold the same chair at the same time, whatever the code does
  constraint rep_orders_no_double exclude using gist (
    profile_id with =, seat with =, tstzrange(starts_at, ends_at) with &&
  ) where (kind in ('booking', 'block') and status in ('new', 'confirmed', 'done'))
);
create index rep_orders_profile_idx on public.rep_orders (profile_id, id desc);

alter table public.rep_items enable row level security;
alter table public.rep_orders enable row level security;
revoke all on public.rep_items, public.rep_orders from anon, authenticated, public;
grant select, insert, update, delete on public.rep_items, public.rep_orders to service_role;

-- the owner is rung for a new request and when a customer cancels
create trigger rep_orders_tell after insert on public.rep_orders
  for each row when (new.kind <> 'block') execute function rep_private.tell('order');
create trigger rep_orders_tell_cancel after update of status on public.rep_orders
  for each row when (new.status = 'cancelled' and old.status in ('new', 'confirmed')) execute function rep_private.tell('cancel');

-- a deleted item takes its picture along
create function rep_private.item_gone() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform net.http_post(
    url := 'https://dkkxecnfqkcpjjapbesy.supabase.co/functions/v1/media?forceFunctionRegion=ap-southeast-2',
    body := jsonb_build_object('action', 'gone', 'path', old.photo),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', 'sb_publishable_gDnOUz82cx0AflfmFoTL5A_SNbWeasq',
      'Authorization', 'Bearer sb_publishable_gDnOUz82cx0AflfmFoTL5A_SNbWeasq',
      'x-hook-secret', (select value #>> '{}' from public.rep_settings where key = 'hook_secret')
    ),
    timeout_milliseconds := 8000
  );
  return old;
exception when others then
  raise log 'rep_private.item_gone: %', sqlerrm;
  return old;
end;
$$;
revoke all on function rep_private.item_gone() from public, anon, authenticated;
create trigger rep_items_gone after delete on public.rep_items
  for each row when (old.photo is not null) execute function rep_private.item_gone();

-- orders hold names, phones and addresses: a year, then they go
select cron.schedule('one-net-housekeeping', '17 3 * * *', $$
  delete from public.net_wants where expires_at < now() - interval '29 days';
  delete from public.rep_usage where window_start < now() - interval '3 days';
  delete from public.rep_conversations c using public.rep_profiles p
    where p.id = c.profile_id and p.status = 'web' and c.last_at < now() - interval '30 days';
  delete from public.rep_profiles where status = 'web' and plan_until < now() - interval '30 days';
  delete from public.rep_orders where created_at < now() - interval '12 months';
$$);
