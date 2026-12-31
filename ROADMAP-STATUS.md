# Eventora OS — upgrade roadmap and honest status (18 Dec 2026)

## Already in the software BEFORE this round (kept untouched)
Multi-business + multi-branch isolation (Supabase RLS), owner/employee roles with DB-enforced permissions, MFA, idle sign-out,
activity (audit) log, quotations/bills/payments/UPI QR, calendar with clash detection, in-app notifications + message campaigns,
reminder cron + e-mail edge functions, real-time sync, backup/restore, super-admin (plans, subscriptions, coupons, collections).

## DONE in this delivery (build passes; PDFs rendered and checked; NOT yet clicked through on a live database)
- B. Profit & expenses: costs per bill by category, ESTIMATED vs ACTUAL, paid / still-to-pay, over/under budget, gross-style profit
  (revenue ex-GST minus costs), margin, cost per guest, low-margin flag, dashboard profit analysis, branch profit,
  event P&L PDF (per bill) and event-wise profit & expense PDF (Reports > Export), CSV with estimated/actual/profit.
- F (part). Legal pages: Terms, Privacy, Cookie/Local-storage policy, Data Processing policy at #/legal/<terms|privacy|cookies|dpa>,
  linked from the landing page, login and request-access pages. DRAFTS: fill src/lib/legalInfo.ts and have an Indian lawyer review.

## NOT done yet (needs database changes and real-device testing, so each is its own phase)
Phase 2 — Employees & tasks: tables (tasks, attendance, announcements, work reports) with RLS + branch rules; task deadlines/overdue;
          expenses moved to their own table so EMPLOYEES can submit and the OWNER approves (today costs are owner-only and live inside the bill data).
Phase 3 — Push notifications: service worker, Web Push (VAPID) + optional FCM, push_devices table, notification_preferences/quiet hours,
          Supabase Edge Function sender with retries/dedupe/delivery log, in-app preference screen. Needs real Android/iOS-PWA/desktop testing.
Phase 4 — Secure employee invitations (expiring one-time links instead of shared passwords), session/device list, login alerts.
Phase 5 — Privacy requests + consent records, SOP centre + incident reports, lead-status/conversion funnel, WhatsApp/e-mail automation.
Always: test with two businesses on a STAGING Supabase project before production.

## Known limitation right now
Expenses are stored inside each bill's pricing data. The app hides them from employees, but the database does not yet block an employee
from editing that field through the API. Phase 2 (separate expenses table with RLS) fixes this.


## Update (v8, see CHANGES-v8.md)
DONE: public landing page without pricing, Request Software Access form (9 required fields, server validation, rate limit, admin + customer e-mails),
lead CRM (7 statuses, notes, calls, follow-ups, assignment, history, CSV, funnel), Book a Demo with double-booking protection, 3 more legal/contact pages.
Needs: run supabase/25-access-requests-leads-demos.sql, deploy function send-lead-emails, Resend secrets. Not yet run against a live database.
