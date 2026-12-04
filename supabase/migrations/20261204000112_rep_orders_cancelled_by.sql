-- The business can cancel too. Then the hour is free (and offered to whoever waits for that day),
-- the owner's list says "you cancelled", and nobody is alerted about their own action.
alter table public.rep_orders add column if not exists cancelled_by text check (cancelled_by in ('customer', 'business'));
drop trigger if exists rep_orders_tell_cancel on public.rep_orders;
create trigger rep_orders_tell_cancel after update of status on public.rep_orders for each row
  when (new.status = 'cancelled' and old.status in ('new', 'confirmed') and new.cancelled_by is distinct from 'business')
  execute function rep_private.tell('cancel');
