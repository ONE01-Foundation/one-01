-- The shared picture library: one drawing per kind of thing, copied to whoever sells it.
create table public.rep_art (
  concept text primary key check (concept ~ '^[a-z0-9-]{2,60}$'),
  path text not null check (char_length(path) <= 200),
  created_at timestamptz not null default now()
);
alter table public.rep_art enable row level security;
revoke all on public.rep_art from anon, authenticated, public;
grant select, insert, update, delete on public.rep_art to service_role;
