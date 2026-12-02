-- Profile picture and banner. Files live in a public-read bucket that only the
-- `media` function writes to; a deleted row (or profile) takes its file along.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('rep-media', 'rep-media', true, 1600000, array['image/jpeg', 'image/png'])
on conflict (id) do nothing;

create table public.rep_media (
  profile_id bigint not null references public.rep_profiles (id) on delete cascade,
  kind text not null check (kind in ('avatar', 'banner')),
  path text not null check (char_length(path) <= 200),
  created_at timestamptz not null default now(),
  primary key (profile_id, kind)
);
alter table public.rep_media enable row level security;
revoke all on public.rep_media from anon, authenticated, public;
grant select, insert, update, delete on public.rep_media to service_role;

create function rep_private.media_gone() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform net.http_post(
    url := 'https://dkkxecnfqkcpjjapbesy.supabase.co/functions/v1/media?forceFunctionRegion=ap-southeast-2',
    body := jsonb_build_object('action', 'gone', 'path', old.path),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', 'sb_publishable_gDnOUz82cx0AflfmFoTL5A_SNbWeasq',
      'Authorization', 'Bearer sb_publishable_gDnOUz82cx0AflfmFoTL5A_SNbWeasq',
      'x-hook-secret', (select value #>> '{}' from public.rep_settings where key = 'hook_secret')
    ),
    timeout_milliseconds := 8000
  );
  return old;
exception when others then
  raise log 'rep_private.media_gone: %', sqlerrm;
  return old;
end;
$$;
revoke all on function rep_private.media_gone() from public, anon, authenticated;
create trigger rep_media_gone after delete on public.rep_media
  for each row execute function rep_private.media_gone();
