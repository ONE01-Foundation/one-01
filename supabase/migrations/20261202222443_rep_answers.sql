-- Answers that were already checked, ready for the next person who asks the same thing.
-- The key is a hash of everything the answer depends on plus the question, so any change
-- in the business's facts or prices makes old answers unreachable. No question text is kept.
create table public.rep_answers (
  profile_id bigint not null references public.rep_profiles (id) on delete cascade,
  hash text not null check (hash ~ '^[0-9a-f]{32}$'),
  answer jsonb, -- null = this question has to go the long way every time
  created_at timestamptz not null default now(),
  primary key (profile_id, hash)
);
alter table public.rep_answers enable row level security;
revoke all on public.rep_answers from anon, authenticated, public;
grant select, insert, update, delete on public.rep_answers to service_role;
select cron.schedule('one-answers-housekeeping', '29 3 * * *', $$ delete from public.rep_answers where created_at < now() - interval '7 days'; $$);
