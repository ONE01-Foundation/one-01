-- A page that is taken down loses its pictures too (the row's own trigger removes the file).
create function rep_private.takedown_media() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.rep_media where profile_id = new.id;
  return new;
end;
$$;
revoke all on function rep_private.takedown_media() from public, anon, authenticated;
create trigger rep_profiles_takedown after update of removed_at on public.rep_profiles
  for each row when (old.removed_at is null and new.removed_at is not null) execute function rep_private.takedown_media();
