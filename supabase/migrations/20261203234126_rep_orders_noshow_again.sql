-- After the appointment: the owner can mark "didn't come", and a customer can ask,
-- when booking, to hear from the business when it's time again (unchecked by default).
alter table public.rep_orders drop constraint rep_orders_status_check;
alter table public.rep_orders add constraint rep_orders_status_check
  check (status in ('new', 'confirmed', 'declined', 'cancelled', 'done', 'noshow'));
alter table public.rep_orders add column if not exists again_ok boolean not null default false;
alter table public.rep_orders add column if not exists invited_at timestamptz;
create index if not exists rep_orders_visits_idx on public.rep_orders (profile_id, starts_at) where kind = 'booking';
