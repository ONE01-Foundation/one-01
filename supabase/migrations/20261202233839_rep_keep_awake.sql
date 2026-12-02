-- A function nobody used for a few minutes takes a second longer to answer the next person.
-- A tiny call every two minutes, 06:00-24:00 in Israel, keeps it awake (about 16,000 calls a month).
-- To stop it: select cron.unschedule('one-keep-awake');
select cron.schedule('one-keep-awake', '*/2 4-21 * * *', $$
  select net.http_post(
    url := 'https://dkkxecnfqkcpjjapbesy.supabase.co/functions/v1/rep?forceFunctionRegion=ap-southeast-2',
    body := '{"action":"view","slug":"barber-example"}'::jsonb,
    headers := '{"Content-Type":"application/json"}'::jsonb,
    timeout_milliseconds := 8000
  );
$$);
