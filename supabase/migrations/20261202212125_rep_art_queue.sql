-- The picture library becomes a queue too: a row without a file is a picture somebody waits for.
-- Grids of pictures are drawn a few times a day, or made by the operator by hand and uploaded.
alter table public.rep_art
  alter column path drop not null,
  add column what text not null default '' check (char_length(what) <= 200),
  add column tries int not null default 0;
update public.rep_art set what = replace(concept, '-', ' ') where what = '';

-- which picture an item or a banner needs; '' = nothing honest can be drawn, null = not decided yet
alter table public.rep_items add column art text check (art is null or art ~ '^[a-z0-9-]{0,60}$');
alter table public.rep_profiles add column art text check (art is null or art ~ '^[a-z0-9-]{0,60}$');
create index rep_items_waiting_idx on public.rep_items (art) where photo is null and art is not null;

-- another name is another thing
create function rep_private.item_renamed() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.art := null;
  return new;
end;
$$;
revoke all on function rep_private.item_renamed() from public, anon, authenticated;
create trigger rep_items_renamed before update of name on public.rep_items
  for each row when (new.name is distinct from old.name) execute function rep_private.item_renamed();
