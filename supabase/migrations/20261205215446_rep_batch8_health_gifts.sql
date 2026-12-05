-- Batch 8: a health declaration before an appointment, and gift vouchers. Additive only.

-- What a customer declared about their health, for one business. Sensitive: read only through the shop
-- function (service role), shown only to that business. Deleted two years after it was signed.
create table public.rep_health (
  id bigint generated always as identity primary key,
  profile_id bigint not null references public.rep_profiles(id) on delete cascade,
  phone text not null check (phone ~ '^972[0-9]+$' and char_length(phone) between 11 and 12),
  name text not null check (char_length(name) between 2 and 60),
  answers jsonb not null check (jsonb_typeof(answers) = 'array' and jsonb_array_length(answers) between 1 and 15),
  more text not null default '' check (char_length(more) <= 500),
  order_id bigint,
  created_at timestamptz not null default now()
);
create index rep_health_phone on public.rep_health (profile_id, phone, created_at desc);
alter table public.rep_health enable row level security;

-- A gift voucher: sold at the business (active at once), or asked for on the page and turned on by the
-- business once it was paid through the business's own link. ONE never sees or moves the money.
create table public.rep_gifts (
  id bigint generated always as identity primary key,
  profile_id bigint not null references public.rep_profiles(id) on delete cascade,
  code text not null unique check (code ~ '^[a-km-np-z2-9]+$' and char_length(code) = 10),
  ref_hash text unique,
  amount integer check (amount is null or amount between 100 and 10000000),
  items bigint[] not null default '{}',
  what text not null default '' check (char_length(what) <= 300),
  from_name text not null default '' check (char_length(from_name) <= 60),
  to_name text not null default '' check (char_length(to_name) <= 60),
  greeting text not null default '' check (char_length(greeting) <= 300),
  buyer_name text not null default '' check (char_length(buyer_name) <= 60),
  buyer_phone text check (buyer_phone is null or (buyer_phone ~ '^972[0-9]+$' and char_length(buyer_phone) between 11 and 12)),
  until date not null,
  status text not null check (status in ('asked', 'active', 'used', 'void')),
  by_owner boolean not null default false,
  paid_said_at timestamptz,
  active_at timestamptz,
  used_at timestamptz,
  created_at timestamptz not null default now(),
  check (amount is not null or cardinality(items) > 0)
);
create index rep_gifts_profile on public.rep_gifts (profile_id, status, created_at desc);
alter table public.rep_gifts enable row level security;

-- an appointment or order made with a voucher (no FK: keeps PostgREST embeds of rep_orders unambiguous)
alter table public.rep_orders add column gift_id bigint;

-- the owner hears (content-free) when somebody asks for a voucher on the page, and when they say they paid
create trigger rep_gifts_tell after insert on public.rep_gifts for each row when (new.status = 'asked') execute function rep_private.tell('gift');
create trigger rep_gifts_tell_paid after update of paid_said_at on public.rep_gifts for each row
  when (old.paid_said_at is null and new.paid_said_at is not null) execute function rep_private.tell('paid');

select cron.schedule('one-health-housekeeping', '53 3 * * *', $$ delete from public.rep_health where created_at < now() - interval '2 years'; $$);
select cron.schedule('one-gifts-housekeeping', '57 3 * * *', $$
  delete from public.rep_gifts
  where (status = 'asked' and created_at < now() - interval '60 days')
     or (status in ('used', 'void') and coalesce(used_at, active_at, created_at) < now() - interval '2 years')
     or (status = 'active' and until < current_date - interval '2 years');
$$);
