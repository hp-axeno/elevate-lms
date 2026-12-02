-- OPTIONAL: on the Vercel Hobby plan crons run at most daily. Supabase pg_cron + pg_net can call the
-- frequent jobs instead. Enable the pg_cron and pg_net extensions in the Supabase dashboard first,
-- then replace the URL and secret below.
select cron.schedule('elevate-dispatch', '*/10 * * * *', $$ select net.http_get('https://your-app.vercel.app/api/cron/dispatch', headers := '{"Authorization":"Bearer YOUR_CRON_SECRET"}'::jsonb) $$);
select cron.schedule('elevate-competitions', '*/5 * * * *', $$ select net.http_get('https://your-app.vercel.app/api/cron/competitions', headers := '{"Authorization":"Bearer YOUR_CRON_SECRET"}'::jsonb) $$);
select cron.schedule('elevate-reminders', '31 3 * * *', $$ select net.http_get('https://your-app.vercel.app/api/cron/reminders', headers := '{"Authorization":"Bearer YOUR_CRON_SECRET"}'::jsonb) $$);
