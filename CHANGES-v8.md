# Eventora OS — v8: public website, Request Access, lead CRM, demo booking, legal pages

Built on top of `eventora-with-profit-v3.zip`. Nothing was rebuilt; existing features, tables and data are untouched.
Honest status: `npm run build` passes, the new SQL parses (including all 12 PL/pgSQL functions), but **nothing has been clicked through on a live Supabase project or in a browser yet**. Test on a staging project first (checklist at the end).

## 1. Audit summary (what already existed)
Multi-business/multi-branch isolation with RLS, owner/employee roles, MFA, activity log, quotations/bills/payments/UPI QR, calendar with clash detection,
profit & expenses (v7), in-app notifications and message campaigns, reminder cron, backup/restore, super admin (plans, subscriptions, collections),
a basic "Request access" form (name, business, phone, email, message) saving into `access_leads`, and draft legal pages.
Gaps found for this task: public landing page showed pricing; request form had only 5 loosely-validated fields; no admin e-mail alert; leads had only 3 statuses, no notes/history/follow-up/assignment/export; no demo booking; 3 of the 7 required legal/contact pages missing.
Known earlier gap (not part of this delivery): expenses are stored inside each bill and are not yet protected by their own database rules (see ROADMAP-STATUS.md, Phase 2).

## 2. Completed in this delivery
| Area | What was done |
|---|---|
| Public site (spec 6) | New landing page: navy/blue hero with an abstract product picture, features, "how it works", contact block, footer. **All pricing removed** (pricing section, "See pricing" button, plan cards). Internal Billing / Super-admin pricing screens are untouched. |
| Login | Same login logic; added "Request access", "Book a demo" and a contact strip (call / WhatsApp / email). |
| Contact (spec 7) | +91 9016245260 and mananparmar.work@gmail.com with Call, WhatsApp and Email buttons on the landing page, login page, forms and footer (`src/lib/siteContact.ts`, `src/components/PublicChrome.tsx`). |
| Request access (spec 8) | New form at `#/request-access` with all 9 mandatory fields, browser + server validation (10-digit Indian mobile, email format), hidden spam trap, 24-hour duplicate guard, global hourly limit, confirmation screen, the required message text. **Never creates an account.** |
| Admin e-mails (spec 8) | Every new request queues an admin e-mail with all submitted details and a customer acknowledgement (Edge Function `send-lead-emails`). |
| Lead management (spec 9) | Super admin → Requests → "Access requests & demos": 7 statuses, search, filter (status / follow-up due / assignee), sort, full detail view, internal notes, recorded calls, follow-up date, assignment (free-text name), history of every change, CSV export, conversion funnel, badge for new/due items, daily follow-up digest e-mail. |
| Demo booking (spec 10) | `#/book-demo`: online or in-person, date (tomorrow to 60 days) and hourly slots 10:00-18:00 IST; confirmed slots are greyed out and a database rule makes double-booking impossible. Admin can accept, reschedule, reject, mark completed, add notes, and convert to an approved access request. Acknowledgement, confirmation and next-day reminder e-mails. |
| Legal pages (spec 11) | Privacy, Terms, Cookies, Data Processing (updated for access/demo data and CERT-In), plus new **Subscription & Payment Terms**, **Refund & Cancellation**, **Contact & Support**. They are **drafts** and make no compliance claim: have an Indian lawyer review `src/pages/Legal.tsx`, and fill `company` and `address` in `src/lib/legalInfo.ts`. |

## 3. NOT done (needs its own phase, database work and real-device testing)
Push notifications (service worker / Web Push / FCM, devices, preferences, quiet hours); employee tasks, attendance, announcements; expenses table with employee submission and owner approval;
secure expiring employee invitation links, session/device list, login alerts; SOP centre and incident reports; WhatsApp/e-mail automation workflows beyond what exists; automated backups/recovery runbook;
customer CRM for each business's own enquiries. These are listed as Phases 2-5 in `ROADMAP-STATUS.md`. WhatsApp here is a click-to-chat link, not the WhatsApp Business API.
The Hostinger/PHP backend is single-business and does not support the new forms (they show "needs the Supabase version").

## 4. Database changes (file `supabase/25-access-requests-leads-demos.sql`)
Run in the Supabase SQL editor, staging first. Needs file 16 already run. Safe to re-run.
- `access_leads`: new columns (business_type, location, city, state, follow_up_at, assigned_to, source, last_contact_at, updated_at); status rule widened to 7 statuses; old status `done` becomes `approved`; old leads are kept.
- New tables: `lead_history`, `demo_requests` (unique index blocks two confirmed demos at the same date/time), `email_outbox`. All have RLS on and no direct access for anon/authenticated.
- New public functions: `submit_access_request`, `submit_demo_request`, `demo_taken_slots`.
- New/replaced admin functions (each checks `is_platform_admin()`): `platform_list_leads`, `platform_set_lead`, `platform_update_lead`, `platform_add_lead_event`, `platform_lead_history`, `platform_list_demos`, `platform_update_demo`, `platform_demo_to_lead`, `platform_inbox_counts`, `platform_lead_funnel`.
- The last query of the file prints OK / MISSING / PROBLEM for each item.

## 5. Services and keys you must set up
1. **Resend** (resend.com) account, a verified sending domain. Without it requests still save and show in the dashboard; only e-mails are skipped.
2. Deploy the function: `supabase functions deploy send-lead-emails --no-verify-jwt`
3. Function secrets: `RESEND_API_KEY`, `REMINDER_FROM` (e.g. `Eventora OS <hello@yourdomain.com>`), `ADMIN_ALERT_EMAIL` (defaults to mananparmar.work@gmail.com), `APP_URL` (your site address), `CRON_SECRET` (same as your other functions).
4. Optional but recommended: the pg_cron snippet at the bottom of `supabase/functions/send-lead-emails/index.ts` (needs pg_cron + pg_net, like file 17). It retries failed e-mails and sends the follow-up digest and tomorrow's demo reminders.
5. Fill `src/lib/legalInfo.ts` (company, address, grievance contact name) and get the legal text reviewed.

## 6. Deploy
`npm ci && npm run build`, upload `dist/` (GitHub Pages workflow or Hostinger as before). Env vars unchanged. Routes added: `#/book-demo` (and the existing `#/request-access`, `#/legal/<terms|privacy|cookies|dpa|payment|refund|support>`).

## 7. Test checklist (not yet run on a live database)
1. Staging project: run files up to 24 (if new), then 25; check the final query shows all OK.
2. Submit the access form with bad mobile/email, then valid data: you should see the confirmation, a row in Super admin → Requests → Access requests & demos, and (with Resend set up) an admin e-mail with every field plus a customer e-mail.
3. Submit the same mobile again within 24 hours: confirmation shows but no second row.
4. Change status, add a note, record a call, set a follow-up in the past: history lists each change, "Follow-up due" appears, badge count rises. Export CSV and open it.
5. Book a demo, accept it, then try to book/accept the same slot for another business: it must be refused.
6. Log in as a normal owner and employee: the platform functions must answer "Not allowed."
7. Try the form as an anonymous user directly against the tables (`select * from access_leads`): must be denied.
8. Check phone, tablet and desktop widths of landing, login, request access, book demo and legal pages.
9. Existing features: create a quotation, record a payment, calendar, reports.

## 8. Known limitations / recommendations
- Rate limiting is per phone/email and global per hour; the database cannot see IP addresses. For stronger protection add Cloudflare Turnstile or a Supabase Edge Function in front.
- "Assigned to" is a free-text name, not a link to a user, because Eventora has no separate login for your own sales team.
- E-mail delivery is best-effort with up to 5 retries; rows stay in `email_outbox` (with the last error) if Resend is misconfigured.
- Demo hours (10:00-18:00) are fixed in code and SQL; change both together if you want different hours.
- Next: Phase 2 (tasks/expenses), Phase 3 (push), Phase 4 (secure invitations), then SOPs.
