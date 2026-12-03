-- The customer said "I'll come" from the link in the owner's reminder.
alter table public.rep_orders add column coming_at timestamptz;
