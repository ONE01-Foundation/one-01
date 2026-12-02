-- Measured: the function sleeps in under two minutes, so the ping changed nothing (1.56s after it, 1.65s without).
select cron.unschedule('one-keep-awake');
