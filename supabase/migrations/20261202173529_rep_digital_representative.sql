-- ONE for business: a digital representative with a public link.
-- Every read and write goes through the `rep` edge function (service role).
-- RLS is on with no policies and the API roles are revoked, so the publishable
-- key that ships in the website can't touch these tables directly.

create table public.rep_profiles (
  id bigint generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{2,39}$'),
  key_hash text not null,
  kind text not null default 'business' check (kind in ('business', 'person')),
  status text not null default 'demo' check (status in ('demo', 'live', 'off')),
  name text not null check (char_length(name) between 1 and 80),
  tagline text not null default '' check (char_length(tagline) <= 160),
  greeting text not null default '' check (char_length(greeting) <= 300),
  phone text check (phone is null or phone ~ '^972[0-9]{8,9}$'),
  accent text not null default '#0B6B4F' check (accent ~ '^#[0-9A-Fa-f]{6}$'),
  facts jsonb not null default '[]'::jsonb check (jsonb_typeof(facts) = 'array'),
  suggestions jsonb not null default '[]'::jsonb check (jsonb_typeof(suggestions) = 'array'),
  plan_until timestamptz not null default now() + interval '14 days',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.rep_conversations (
  id bigint generated always as identity primary key,
  profile_id bigint not null references public.rep_profiles (id) on delete cascade,
  token_hash text not null unique,
  customer_name text,
  customer_phone text,
  need text,
  status text not null default 'open' check (status in ('open', 'lead', 'done')),
  customer_messages int not null default 0,
  created_at timestamptz not null default now(),
  last_at timestamptz not null default now()
);
create index rep_conversations_profile_last_idx on public.rep_conversations (profile_id, last_at desc);

create table public.rep_messages (
  id bigint generated always as identity primary key,
  conversation_id bigint not null references public.rep_conversations (id) on delete cascade,
  role text not null check (role in ('customer', 'rep', 'owner')),
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index rep_messages_conversation_idx on public.rep_messages (conversation_id, id);

create table public.rep_questions (
  id bigint generated always as identity primary key,
  profile_id bigint not null references public.rep_profiles (id) on delete cascade,
  conversation_id bigint references public.rep_conversations (id) on delete cascade,
  question text not null check (char_length(question) between 1 and 600),
  answer text,
  status text not null default 'open' check (status in ('open', 'answered', 'dismissed')),
  created_at timestamptz not null default now(),
  answered_at timestamptz
);
create index rep_questions_profile_open_idx on public.rep_questions (profile_id, id desc) where status = 'open';
create index rep_questions_conversation_idx on public.rep_questions (conversation_id);

-- fixed-window counters: the only thing between a public link and the AI bill
create table public.rep_usage (
  bucket text not null,
  window_start timestamptz not null,
  hits int not null default 0,
  primary key (bucket, window_start)
);
create index rep_usage_window_idx on public.rep_usage (window_start);

-- Counts one hit and says whether it is still within the limit. Atomic.
create function public.rep_hit(p_bucket text, p_seconds int, p_limit int)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  insert into public.rep_usage as u (bucket, window_start, hits)
  values (p_bucket, to_timestamp(floor(extract(epoch from now()) / p_seconds) * p_seconds), 1)
  on conflict (bucket, window_start) do update set hits = u.hits + 1
  returning hits <= p_limit;
$$;

alter table public.rep_profiles enable row level security;
alter table public.rep_conversations enable row level security;
alter table public.rep_messages enable row level security;
alter table public.rep_questions enable row level security;
alter table public.rep_usage enable row level security;

revoke all on public.rep_profiles, public.rep_conversations, public.rep_messages, public.rep_questions, public.rep_usage from anon, authenticated, public;
grant select, insert, update, delete on public.rep_profiles, public.rep_conversations, public.rep_messages, public.rep_questions, public.rep_usage to service_role;
revoke all on function public.rep_hit(text, int, int) from anon, authenticated, public;
grant execute on function public.rep_hit(text, int, int) to service_role;
