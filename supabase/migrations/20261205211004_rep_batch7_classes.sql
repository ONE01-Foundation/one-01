-- Batch 7: group classes. A class is a session (kind 'class') that holds the instructor's chair for its hour and
-- has a number of places (`cap`). Each person in it is an ordinary appointment (kind 'booking') pointing at it
-- (`class_id`), so reminders, "I'll come", cancelling, no-shows, punch cards and the customer list work as for
-- any appointment. The people in a class don't hold the chair themselves; the session does.

-- a service that is a group class, and how many places a new session of it has by default
alter table public.rep_items add column if not exists cap int check (cap is null or cap between 2 and 200);

alter table public.rep_orders drop constraint if exists rep_orders_kind_check;
alter table public.rep_orders add constraint rep_orders_kind_check check (kind in ('booking', 'order', 'block', 'class'));
alter table public.rep_orders
  add column if not exists class_id bigint, -- no foreign key on purpose: PostgREST embeds of rep_orders must stay unambiguous
  add column if not exists cap int check (cap is null or cap between 1 and 200);
alter table public.rep_orders drop constraint if exists rep_orders_class_shape;
alter table public.rep_orders add constraint rep_orders_class_shape
  check (((kind = 'class') = (cap is not null)) and (class_id is null or kind = 'booking'));
create index if not exists rep_orders_class_idx on public.rep_orders (class_id) where class_id is not null;
-- one place per phone in a session
create unique index if not exists rep_orders_class_phone on public.rep_orders (class_id, phone)
  where class_id is not null and status in ('new', 'confirmed', 'done');

-- still: two things can't hold the same chair at the same time. A session holds it; the people in it don't.
alter table public.rep_orders drop constraint rep_orders_no_double;
alter table public.rep_orders add constraint rep_orders_no_double exclude using gist (
  profile_id with =, seat with =, tstzrange(starts_at, ends_at) with &&
) where (kind in ('booking', 'block', 'class') and class_id is null and status in ('new', 'confirmed', 'done'));

-- the last place can't be taken twice: the session row is locked while its people are counted
create or replace function rep_private.class_room() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  n int;
begin
  select id, kind, profile_id, status, cap into c from public.rep_orders where id = new.class_id for update;
  if not found or c.kind <> 'class' or c.profile_id <> new.profile_id or c.status <> 'confirmed' then
    raise exception 'class_gone' using errcode = 'P0001';
  end if;
  select count(*) into n from public.rep_orders
    where class_id = new.class_id and status in ('new', 'confirmed', 'done') and id <> new.id;
  if n >= c.cap then
    raise exception 'class_full' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function rep_private.class_room() from public, anon, authenticated;
drop trigger if exists rep_orders_class_room on public.rep_orders;
create trigger rep_orders_class_room before insert or update of status, class_id on public.rep_orders for each row
  when (new.class_id is not null and new.status in ('new', 'confirmed', 'done'))
  execute function rep_private.class_room();
