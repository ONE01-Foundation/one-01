-- Daily limits can be tuned without a deploy: rep_settings.limits overrides the
-- number in the code, by exact bucket ("find:all") or by kind ("seed:*").
create or replace function public.rep_hit(p_bucket text, p_seconds int, p_limit int)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  insert into public.rep_usage as u (bucket, window_start, hits)
  values (p_bucket, to_timestamp(floor(extract(epoch from now()) / p_seconds) * p_seconds), 1)
  on conflict (bucket, window_start) do update set hits = u.hits + 1
  returning hits <= coalesce(
    (select coalesce(s.value ->> p_bucket, s.value ->> (split_part(p_bucket, ':', 1) || ':*'))::int from public.rep_settings s where s.key = 'limits'),
    p_limit);
$$;
insert into public.rep_settings (key, value)
values ('limits', '{"seed:*": 40, "seed:all": 150, "find:*": 40, "find:all": 200, "read:*": 30, "read:all": 200}'::jsonb)
on conflict (key) do update set value = excluded.value;
