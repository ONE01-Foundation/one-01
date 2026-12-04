-- The owner's own line about a customer ("prefers light color", "always 10 minutes late"). Only the business sees it,
-- never the customer. One per phone per business. It goes when the owner empties it, with the business, or a year
-- after that phone last had anything at the business (orders themselves go after 12 months).
create table public.rep_notes (
  profile_id bigint not null references public.rep_profiles (id) on delete cascade,
  phone text not null check (phone ~ '^972[0-9]{8,9}$'),
  note text not null check (char_length(note) between 1 and 300),
  updated_at timestamptz not null default now(),
  primary key (profile_id, phone)
);
alter table public.rep_notes enable row level security;
revoke all on public.rep_notes from anon, authenticated, public;
grant select, insert, update, delete on public.rep_notes to service_role;

select cron.schedule('one-notes-housekeeping', '41 3 * * *', $$
  delete from public.rep_notes n
  where n.updated_at < now() - interval '1 year'
    and not exists (select 1 from public.rep_orders o where o.profile_id = n.profile_id and o.phone = n.phone and o.created_at > now() - interval '1 year')
    and not exists (select 1 from public.rep_cards c where c.profile_id = n.profile_id and c.phone = n.phone and c.closed_at is null);
$$);
