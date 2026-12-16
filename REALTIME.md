# Eventora OS — live updates (no refresh)

## One-time setup
1. Supabase → SQL editor → run `supabase/24-realtime.sql` (it is also appended to `RUN-THIS-ALL-IN-ONE.sql`). Safe to run twice.
   The last query prints a check table — every line should say `OK`.
2. Deploy the app as usual. Nothing else to configure (no new environment variables, no new packages).

## What updates live
Bills, enquiry drafts, payments, billing/PDF data, calendar & booked times, dashboard numbers, activity log, catalog,
settings blocks, branches, employees, notifications and the subscription state — for everyone signed in to the SAME business.
Only the affected bill / list / card re-renders; the page is never reloaded.

## How it works (short)
- DB triggers send a tiny signal (table, action, bill number — no customer data) to a private channel `tenant:<business id>`.
- `realtime.messages` has a policy: only signed-in members of that business (through the same `my_tenant()` check as every
  other policy, including two-step verification) can listen; browsers cannot send. Row-level security on the tables is unchanged.
- `src/lib/realtime.ts` turns a signal into a targeted update of the existing TanStack Query cache:
  a bill signal re-reads just that bill (RLS-protected) and patches it into the list and the open bill page.
- Bursts are merged (120 ms), duplicates are harmless, older responses never overwrite newer ones.
- Connection lost / tab asleep / network back → one full re-read so nothing is missed. A small "Reconnecting…/Offline" pill shows
  only while live updates are not running.
- If the SQL has not been run (or the channel is refused) the app keeps working and refreshes every 30 s.

## Two people editing the same bill
`quotes.version` is bumped by the database on every change. Saving a bill edit or a payment sends the version it was based on;
if someone saved first, nothing is overwritten — the user sees "Someone else just changed this bill…" and the newest version.
On the edit screen a banner offers "Load latest" the moment another person saves that bill.

## Test with two browsers
1. Browser A: sign in as the owner. Browser B (another browser or a private window): sign in as the owner or an employee of the same business.
2. Open Quotations + Calendar + Dashboard in B and leave it alone.
3. In A: create a bill → B's list, dashboard numbers and (once marked booked) calendar update within ~half a second.
4. In A: record a payment, edit the bill, mark booked, release booking, delete a bill → B follows each time.
5. In B: open the same bill's page, then in A record a payment → B's payment panel and balance update without touching it.
6. Both: open the same bill's Edit screen, save in A → B shows the "changed by someone else" banner; saving in B is refused until "Load latest".
7. B: turn off Wi-Fi (pill says Offline), make a change in A, turn Wi-Fi back on → B catches up by itself.
8. Isolation: sign in to a DIFFERENT business in a third browser — it must never show A's changes.

## Notes
- Hostinger/PHP mode (VITE_API_URL) has no realtime channel; the app behaves as before there.
- Settings page: if the owner types in Business/Payment settings while another owner session saves the same block, the form is replaced by the saved values (last save wins).
