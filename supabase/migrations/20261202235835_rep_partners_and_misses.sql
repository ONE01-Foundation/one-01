-- Two businesses that send each other whoever they have no room for, and a count of
-- the hours people asked for and didn't get. Same access model: edge functions only.

create table public.rep_partners (
  id bigint generated always as identity primary key,
  from_id bigint not null references public.rep_profiles (id) on delete cascade, -- who asked
  to_id bigint not null references public.rep_profiles (id) on delete cascade,
  status text not null default 'asked' check (status in ('asked', 'on')),
  created_at timestamptz not null default now(),
  check (from_id <> to_id)
);
-- one agreement for each pair, whoever asked first
create unique index rep_partners_pair_idx on public.rep_partners (least(from_id, to_id), greatest(from_id, to_id));
create index rep_partners_to_idx on public.rep_partners (to_id);
create index rep_partners_from_idx on public.rep_partners (from_id);

-- nothing about the person: which service, which hour, and what it would have cost
create table public.rep_misses (
  id bigint generated always as identity primary key,
  profile_id bigint not null references public.rep_profiles (id) on delete cascade,
  ref text not null unique check (ref ~ '^[0-9a-f]{32}$'), -- so a booking a minute later is not called lost
  kind text not null check (kind in ('full', 'closed')),
  date date not null,
  time text check (time is null or time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  price int not null default 0 check (price >= 0),
  status text not null default 'open' check (status in ('open', 'won', 'sent')),
  created_at timestamptz not null default now()
);
create index rep_misses_profile_idx on public.rep_misses (profile_id, created_at desc);

-- the business a customer came from, when it had no room
alter table public.rep_orders add column via bigint references public.rep_profiles (id) on delete set null;
create index rep_orders_via_idx on public.rep_orders (via) where via is not null;

alter table public.rep_partners enable row level security;
alter table public.rep_misses enable row level security;
revoke all on public.rep_partners, public.rep_misses from anon, authenticated, public;
grant select, insert, update, delete on public.rep_partners, public.rep_misses to service_role;

select cron.schedule('one-misses-housekeeping', '31 3 * * *', $$ delete from public.rep_misses where created_at < now() - interval '60 days'; $$);
