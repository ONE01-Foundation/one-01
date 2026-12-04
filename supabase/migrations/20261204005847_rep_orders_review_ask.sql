-- After a visit the owner may ask for a review, once per customer. review_at: when it was opened in WhatsApp,
-- or skipped (review_sent false). Whether a review was written, only the review site knows.
alter table public.rep_orders
  add column if not exists review_at timestamptz,
  add column if not exists review_sent boolean not null default false;
create index if not exists rep_orders_review_idx on public.rep_orders (profile_id, review_at) where review_at is not null;
