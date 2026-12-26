-- Enable pg_cron and pg_net, replace <PROJECT-REF> and <CRON-SECRET>, then run. Checks for due tasks every 5 minutes.
select cron.schedule('eventora-team', '*/5 * * * *', $$ select net.http_post(
  url := 'https://<PROJECT-REF>.supabase.co/functions/v1/team',
  headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', '<CRON-SECRET>'),
  body := '{}'::jsonb) $$);
