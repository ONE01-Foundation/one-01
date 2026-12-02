-- ONE for business, part 2: alerts, plans, and the network (directory + wants).
-- Same access model as part 1: only edge functions (service role) touch these.

create extension if not exists pg_net;

alter table public.rep_profiles
  add column category text not null default 'other' check (category in ('fitness','beauty','home','auto','learn','health','food','digital','law','other')),
  add column area text not null default '' check (char_length(area) <= 40),
  add column listed boolean not null default false;
create index rep_profiles_listed_idx on public.rep_profiles (category) where listed;

create table public.rep_settings (key text primary key, value jsonb not null);
-- generated here so no person or client ever sees it
insert into public.rep_settings values ('hook_secret', to_jsonb(gen_random_uuid()::text || gen_random_uuid()::text));

-- Browser push addresses. Alerts carry no content, so no message keys are kept.
-- profile_id null = the ONE operator's own devices.
create table public.rep_push (
  id bigint generated always as identity primary key,
  profile_id bigint references public.rep_profiles (id) on delete cascade,
  endpoint text not null check (char_length(endpoint) <= 1000),
  created_at timestamptz not null default now(),
  unique nulls not distinct (profile_id, endpoint)
);

create table public.rep_payments (
  id bigint generated always as identity primary key,
  profile_id bigint not null references public.rep_profiles (id) on delete cascade,
  months int not null default 1 check (months between 1 and 12),
  note text not null default '' check (char_length(note) <= 200),
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index rep_payments_profile_idx on public.rep_payments (profile_id, id desc);
create index rep_payments_pending_idx on public.rep_payments (id) where status = 'pending';

create table public.net_wants (
  id bigint generated always as identity primary key,
  token_hash text not null,
  text text not null check (char_length(text) between 8 and 280),
  category text not null default 'other',
  area text not null default '' check (char_length(area) <= 40),
  status text not null default 'open' check (status in ('open', 'closed', 'review', 'removed')),
  voices int not null default 1,
  reports int not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days'
);
create index net_wants_open_idx on public.net_wants (category, id desc) where status = 'open';
create index net_wants_review_idx on public.net_wants (id) where status = 'review';

create table public.net_voices (
  want_id bigint not null references public.net_wants (id) on delete cascade,
  voice_hash text not null,
  kind text not null check (kind in ('want', 'report')),
  created_at timestamptz not null default now(),
  primary key (want_id, kind, voice_hash)
);

create table public.net_offers (
  id bigint generated always as identity primary key,
  want_id bigint not null references public.net_wants (id) on delete cascade,
  profile_id bigint not null references public.rep_profiles (id) on delete cascade,
  body text not null check (char_length(body) between 2 and 400),
  created_at timestamptz not null default now(),
  unique (want_id, profile_id)
);
create index net_offers_profile_idx on public.net_offers (profile_id);

-- One voice per device, counted atomically. Three reports take a want off the
-- feed until the operator looks at it.
create function public.net_voice(p_want bigint, p_voice text, p_kind text)
returns int
language plpgsql
security invoker
set search_path = ''
as $$
declare
  n int;
begin
  insert into public.net_voices (want_id, voice_hash, kind) values (p_want, p_voice, p_kind) on conflict do nothing;
  if found and p_kind = 'want' then
    update public.net_wants set voices = voices + 1 where id = p_want;
  elsif found then
    update public.net_wants
      set reports = reports + 1, status = case when reports + 1 >= 3 and status = 'open' then 'review' else status end
      where id = p_want;
  end if;
  select voices into n from public.net_wants where id = p_want;
  return n;
end;
$$;

-- Tell the `net` function when a customer needs the owner. It must never get in
-- the way of the customer's own message, so every failure is swallowed.
-- (The function body is completed by the next migration.)
create schema if not exists rep_private;
revoke all on schema rep_private from public, anon, authenticated;
create function rep_private.tell() returns trigger
language plpgsql security definer set search_path = ''
as $$ begin return new; end; $$;
revoke all on function rep_private.tell() from public, anon, authenticated;

create trigger rep_questions_tell after insert on public.rep_questions
  for each row execute function rep_private.tell('question');
create trigger rep_conversations_tell after update of status on public.rep_conversations
  for each row when (old.status = 'open' and new.status = 'lead') execute function rep_private.tell('lead');

alter table public.rep_settings enable row level security;
alter table public.rep_push enable row level security;
alter table public.rep_payments enable row level security;
alter table public.net_wants enable row level security;
alter table public.net_voices enable row level security;
alter table public.net_offers enable row level security;
revoke all on public.rep_settings, public.rep_push, public.rep_payments, public.net_wants, public.net_voices, public.net_offers from anon, authenticated, public;
grant select, insert, update, delete on public.rep_settings, public.rep_push, public.rep_payments, public.net_wants, public.net_voices, public.net_offers to service_role;
revoke all on function public.net_voice(bigint, text, text) from anon, authenticated, public;
grant execute on function public.net_voice(bigint, text, text) to service_role;
