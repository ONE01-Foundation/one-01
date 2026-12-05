-- Postgres regex repetition counts stop at 255: {0,1200} fails on every write. Same rule, said in two parts.
alter table public.rep_waits drop constraint if exists rep_waits_had_check;
alter table public.rep_waits add constraint rep_waits_had_check check (had ~ '^[0-9:,]*$' and char_length(had) <= 1200);
