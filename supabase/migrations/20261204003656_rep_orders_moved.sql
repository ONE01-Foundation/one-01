-- An appointment can move to another time instead of being cancelled and booked again.
-- moved_from: where it was before its last move, so the freed hour can be offered to whoever waits for that day.
-- moved_at: when the customer moved it. The owner is alerted only then, never about their own move.
alter table public.rep_orders
  add column if not exists moved_from timestamptz,
  add column if not exists moved_at timestamptz;
drop trigger if exists rep_orders_tell_move on public.rep_orders;
create trigger rep_orders_tell_move after update of moved_at on public.rep_orders for each row
  when (new.moved_at is not null and new.moved_at is distinct from old.moved_at and new.kind = 'booking')
  execute function rep_private.tell('move');
