-- ONE for business, part 3: pages built from the public web, and claiming them.
-- 'web' = read from public pages; nobody from the business wrote or approved it.
-- Such a page is never an official channel until its owner proves who they are.

alter table public.rep_profiles drop constraint rep_profiles_status_check;
alter table public.rep_profiles
  add constraint rep_profiles_status_check check (status in ('demo', 'live', 'off', 'web')),
  add column sources jsonb not null default '[]'::jsonb check (jsonb_typeof(sources) = 'array'),
  -- the site (or the listing page) it was read from: one page per source
  add column source_key text unique,
  add column own_site boolean not null default false,
  -- how ownership was proven: a mark on the site, or a link the operator sent to the published contact
  add column verified text check (verified in ('site', 'operator')),
  add column claim_hash text,
  add column claim_until timestamptz,
  -- taken down on request; the row stays so the same source can't be rebuilt
  add column removed_at timestamptz,
  add constraint rep_profiles_web_has_source check (status <> 'web' or (source_key is not null and jsonb_array_length(sources) > 0));

create table public.rep_claims (
  id bigint generated always as identity primary key,
  profile_id bigint not null references public.rep_profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  phone text not null check (phone ~ '^972[0-9]{8,9}$'),
  note text not null default '' check (char_length(note) <= 200),
  status text not null default 'open' check (status in ('open', 'done')),
  created_at timestamptz not null default now()
);
create index rep_claims_profile_idx on public.rep_claims (profile_id);
create index rep_claims_open_idx on public.rep_claims (id) where status = 'open';
alter table public.rep_claims enable row level security;
revoke all on public.rep_claims from anon, authenticated, public;
grant select, insert, update, delete on public.rep_claims to service_role;

-- rings the operator (kind 'claim'), not the page
create trigger rep_claims_tell after insert on public.rep_claims
  for each row execute function rep_private.tell('claim');

-- A page nobody claimed disappears a month after it stops answering.
-- Conversations with such pages are kept for 30 days only.
select cron.schedule('one-net-housekeeping', '17 3 * * *', $$
  delete from public.net_wants where expires_at < now() - interval '29 days';
  delete from public.rep_usage where window_start < now() - interval '3 days';
  delete from public.rep_conversations c using public.rep_profiles p
    where p.id = c.profile_id and p.status = 'web' and c.last_at < now() - interval '30 days';
  delete from public.rep_profiles where status = 'web' and plan_until < now() - interval '30 days';
$$);
