-- Appointments the owner made by phone or in person live in the same calendar, so nothing is booked twice.
-- They are not "requests through ONE": the week's numbers leave them out, and the owner gets no alert about them.
-- `series` ties together the appointments of a regular customer, so they can be cancelled together.
alter table public.rep_orders add column if not exists by_owner boolean not null default false;
alter table public.rep_orders add column if not exists series text;
create index if not exists rep_orders_series_idx on public.rep_orders (profile_id, series) where series is not null;
drop trigger if exists rep_orders_tell on public.rep_orders;
create trigger rep_orders_tell after insert on public.rep_orders for each row
  when (new.kind <> 'block' and not new.by_owner) execute function rep_private.tell('order');
