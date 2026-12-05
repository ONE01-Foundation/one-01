-- Batch 8: the shop function (service role) reads and writes the new tables, as with every rep_* table before.
grant select, insert, update, delete on public.rep_health, public.rep_gifts to service_role;
