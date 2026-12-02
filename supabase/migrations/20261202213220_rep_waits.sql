-- A full day: customers leave a name and a phone, and hear about it when somebody cancels.
create table public.rep_waits (
  id bigint generated always as identity primary key,
  profile_id bigint not null references public.rep_profiles (id) on delete cascade,
  ref_hash text not null unique, -- the customer's own secret, to leave the list
  what text not null check (char_length(what) between 1 and 300),
  ids text not null default '' check (ids ~ '^[0-9,]{0,200}$'),
  minutes int not null check (minutes between 5 and 1200),
  date date not null,
  name text not null check (char_length(name) between 1 and 60),
  phone text not null check (phone ~ '^972[0-9]{8,9}$'),
  created_at timestamptz not null default now(),
  unique (profile_id, date, phone)
);
alter table public.rep_waits enable row level security;
revoke all on public.rep_waits from anon, authenticated, public;
grant select, insert, update, delete on public.rep_waits to service_role;

-- the day passed: the name and phone go with it
select cron.schedule('one-waits-housekeeping', '23 3 * * *', $$ delete from public.rep_waits where date < current_date - 1; $$);
