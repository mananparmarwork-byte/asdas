# Switch on branch managers and notifications (Supabase)
1. SQL Editor: run the files not yet run, in order: 26, 27, 28, 30, 31, 32 (RUN-THIS-ALL-IN-ONE.sql does NOT include 26 onwards).
2. Create notification keys once: `npx web-push generate-vapid-keys`
3. Edge Functions > Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:your@email), CRON_SECRET (any long random text).
4. `supabase functions deploy team --no-verify-jwt`
5. Enable extensions pg_cron and pg_net. In file 29 replace <PROJECT-REF> and <CRON-SECRET>, then run it.
6. Rebuild and upload the site.
7. Each person signs in and presses "Turn on notifications" (iPhone: add to Home Screen first).
