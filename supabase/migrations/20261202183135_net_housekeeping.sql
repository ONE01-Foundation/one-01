-- Keeps the promise on /privacy: wants disappear within 30 days of expiring.
-- Counters are only needed for their own window.
create extension if not exists pg_cron;
select cron.schedule('one-net-housekeeping', '17 3 * * *', $$
  delete from public.net_wants where expires_at < now() - interval '29 days';
  delete from public.rep_usage where window_start < now() - interval '3 days';
$$);
