-- A second foreign key from orders to profiles made every existing embed of the two ambiguous
-- ("my orders" failed). `via` is only compared with known ids, so it can stand without one.
alter table public.rep_orders drop constraint rep_orders_via_fkey;
notify pgrst, 'reload schema';
