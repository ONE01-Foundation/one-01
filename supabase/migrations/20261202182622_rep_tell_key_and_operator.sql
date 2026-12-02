-- The publishable key is public by design (it ships in the website); the hook
-- secret is what proves the call came from the database.
create or replace function rep_private.tell() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform net.http_post(
    url := 'https://dkkxecnfqkcpjjapbesy.supabase.co/functions/v1/net?forceFunctionRegion=ap-southeast-2',
    body := jsonb_build_object('action', 'hook', 'profile_id', new.profile_id, 'kind', tg_argv[0]),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', 'sb_publishable_gDnOUz82cx0AflfmFoTL5A_SNbWeasq',
      'Authorization', 'Bearer sb_publishable_gDnOUz82cx0AflfmFoTL5A_SNbWeasq',
      'x-hook-secret', (select value #>> '{}' from public.rep_settings where key = 'hook_secret')
    ),
    timeout_milliseconds := 8000
  );
  return new;
exception when others then
  raise log 'rep_private.tell: %', sqlerrm;
  return new;
end;
$$;

-- The operator's key lives only in the local, gitignored one-admin.key. The
-- database keeps its sha-256 under rep_settings.operator_hash (set by hand).
