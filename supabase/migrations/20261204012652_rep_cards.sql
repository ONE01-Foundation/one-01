-- A punch card (כרטיסייה) the business sold by hand: N visits of some services, paid at the business, not through ONE.
-- How many were used is counted from the appointments themselves (a visit that took place between the card's opening
-- and its closing or last day), plus the owner's own corrections in `manual`, so it never drifts from the calendar.
create table public.rep_cards (
  id bigint generated always as identity primary key,
  profile_id bigint not null references public.rep_profiles (id) on delete cascade,
  phone text not null check (phone ~ '^972[0-9]{8,9}$'),
  name text not null check (char_length(name) between 1 and 60),
  items bigint[] not null check (cardinality(items) between 1 and 10),
  what text not null check (char_length(what) between 1 and 300),
  total int not null check (total between 1 and 100),
  price int not null default 0 check (price between 0 and 100000000),
  manual int not null default 0 check (manual between -100 and 100),
  until date,
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
-- one open card per customer of a business
create unique index rep_cards_open on public.rep_cards (profile_id, phone) where closed_at is null;
create index rep_cards_profile on public.rep_cards (profile_id, created_at desc);
alter table public.rep_cards enable row level security;
revoke all on public.rep_cards from anon, authenticated, public;
grant select, insert, update, delete on public.rep_cards to service_role;

-- a card closed two years ago goes, with its name and phone
select cron.schedule('one-cards-housekeeping', '37 3 * * *', $$ delete from public.rep_cards where closed_at < now() - interval '2 years'; $$);
