// Eventora OS — Edge Function "send-lead-emails"
// Sends the e-mails queued by the database (table email_outbox):
//   admin_new_request   -> YOU, with every detail of a new "Request Software Access" form
//   customer_ack        -> the business that asked, a short acknowledgement
//   admin_new_demo, demo_ack, demo_confirmed, demo_reminder
//   admin_followup_digest -> YOU, the leads whose follow-up date has come (only when called by the daily schedule)
//
// It is safe to call without signing in: it takes NO input from the caller and only sends rows that are already queued.
// Called (a) by the website right after a visitor submits a form and (b) every 15 minutes / daily by a schedule (see the end of this file).
//
// Deploy:  supabase functions deploy send-lead-emails --no-verify-jwt
// Secrets: RESEND_API_KEY      (from resend.com)
//          REMINDER_FROM       e.g. "Eventora OS <hello@yourdomain.com>"   (a sender address on a domain verified in Resend)
//          ADMIN_ALERT_EMAIL   where YOUR alerts go (default: mananparmar.work@gmail.com)
//          CRON_SECRET         same secret used by the other functions (only needed for the daily digest / reminders)
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const PHONE = '+91 9016245260';

type Row = { id: string; kind: string; to_email: string; payload: Record<string, string | boolean>; attempts: number };

const shell = (title: string, body: string) =>
  `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;padding:24px;color:#172B4D"><div style="background:#101D35;color:#fff;padding:16px 20px;border-radius:12px 12px 0 0;font-weight:bold;letter-spacing:.3px">Eventora OS</div><div style="border:1px solid #E5EAF1;border-top:0;border-radius:0 0 12px 12px;padding:22px"><h2 style="margin:0 0 14px;font-size:18px">${esc(title)}</h2>${body}<p style="margin:22px 0 0;font-size:12px;color:#7C8BA1">Eventora OS · ${PHONE}</p></div></div>`;
const table = (rows: [string, unknown][]) =>
  `<table style="border-collapse:collapse;width:100%;font-size:14px">${rows.map(([k, v]) => `<tr><td style="padding:7px 10px;border-bottom:1px solid #EEF1F6;color:#64748B;width:36%;vertical-align:top">${esc(k)}</td><td style="padding:7px 10px;border-bottom:1px solid #EEF1F6;white-space:pre-line">${esc(v) || '—'}</td></tr>`).join('')}</table>`;
const when = (d: unknown, t: unknown) => { try { return `${new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' })} at ${t} (India time)`; } catch { return `${d} ${t}`; } };

function build(r: Row, appUrl: string): { subject: string; html: string } {
  const p = r.payload;
  const open = appUrl ? `<p style="margin:20px 0 0"><a href="${appUrl}/#/admin/platform" style="background:#3478F6;color:#fff;padding:11px 18px;border-radius:10px;text-decoration:none;font-weight:bold">Open Access Requests</a></p>` : '';
  switch (r.kind) {
    case 'admin_new_request':
      return { subject: `New access request: ${p.business} (${p.city})`, html: shell('New Request Software Access', table([
        ['Business name', p.business], ['Contact person', p.name], ['Mobile', p.phone], ['Email', p.email], ['Business type', p.businessType],
        ['Location / area', p.location], ['City', p.city], ['State', p.state], ['Description / requirements', p.message]]) + open) };
    case 'customer_ack':
      return { subject: 'We received your Eventora OS request', html: shell(`Thank you, ${p.name}`, `<p style="line-height:1.6">We have received the access request for <b>${esc(p.business)}</b>. Our team will contact you shortly.</p><p style="line-height:1.6">If you do not receive a call from us, please contact us directly at <b>${PHONE}</b>.</p><p style="line-height:1.6;color:#64748B;font-size:13px">No account has been created yet. Access is activated by our team after we speak with you.</p>`) };
    case 'admin_new_demo':
      return { subject: `New demo request: ${p.business}`, html: shell('New demo request', table([
        ['Business name', p.business], ['Contact person', p.name], ['Mobile', p.phone], ['Email', p.email], ['Business type', p.businessType],
        ['Demo type', p.mode === 'in_person' ? 'In person' : 'Online'], ['Preferred time', when(p.date, p.time)], ['What they want to see', p.message]]) + open) };
    case 'demo_ack':
      return { subject: 'We received your Eventora OS demo request', html: shell(`Thank you, ${p.name}`, `<p style="line-height:1.6">We received your ${p.mode === 'in_person' ? 'in-person' : 'online'} demo request for <b>${esc(when(p.date, p.time))}</b>.</p><p style="line-height:1.6">This is <b>not yet confirmed</b>. We will confirm the time with you shortly. If you do not hear from us, please call <b>${PHONE}</b>.</p>`) };
    case 'demo_confirmed':
      return { subject: p.rescheduled ? 'Your Eventora OS demo has been rescheduled' : 'Your Eventora OS demo is confirmed', html: shell(p.rescheduled ? 'Demo rescheduled' : 'Demo confirmed', `<p style="line-height:1.6">Hello ${esc(p.name)}, your ${p.mode === 'in_person' ? 'in-person' : 'online'} demo for <b>${esc(p.business)}</b> is scheduled for:</p><p style="font-size:16px;font-weight:bold">${esc(when(p.date, p.time))}</p><p style="line-height:1.6">Need to change it? Call or WhatsApp <b>${PHONE}</b>.</p>`) };
    case 'demo_reminder':
      return { subject: 'Reminder: your Eventora OS demo is tomorrow', html: shell('Demo reminder', `<p style="line-height:1.6">Hello ${esc(p.name)}, this is a reminder of your Eventora OS demo:</p><p style="font-size:16px;font-weight:bold">${esc(when(p.date, p.time))}</p><p style="line-height:1.6">Need to change it? Call or WhatsApp <b>${PHONE}</b>.</p>`) };
    case 'admin_followup_digest':
      return { subject: `${p.count} lead follow-up(s) due`, html: shell('Follow-ups due', `<p style="line-height:1.6">These leads have a follow-up date that has arrived:</p><div style="font-size:14px;white-space:pre-line">${esc(p.list)}</div>${open}`) };
    default:
      return { subject: 'Eventora OS', html: shell('Eventora OS', '') };
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const url = Deno.env.get('SUPABASE_URL')!, service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const resendKey = Deno.env.get('RESEND_API_KEY'), from = Deno.env.get('REMINDER_FROM');
  const adminTo = Deno.env.get('ADMIN_ALERT_EMAIL') || 'mananparmar.work@gmail.com';
  const appUrl = (Deno.env.get('APP_URL') ?? '').replace(/\/$/, '');
  const secret = Deno.env.get('CRON_SECRET');
  const isCron = Boolean(secret) && req.headers.get('x-cron-secret') === secret;
  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });

  // Daily jobs (only with the secret): follow-up digest for you + demo reminders for tomorrow
  if (isCron) {
    const now = new Date();
    const { data: due } = await admin.from('access_leads').select('name, business, phone, follow_up_at, status')
      .not('follow_up_at', 'is', null).lte('follow_up_at', now.toISOString()).not('status', 'in', '(approved,rejected,activated)').order('follow_up_at').limit(50);
    if (due && due.length) {
      const list = due.map((l: { name: string; business: string; phone: string }) => `• ${l.business || l.name} — ${l.name}, ${l.phone}`).join('\n');
      const today = now.toISOString().slice(0, 10);
      const { data: already } = await admin.from('email_outbox').select('id').eq('kind', 'admin_followup_digest').gte('created_at', `${today}T00:00:00Z`).limit(1);
      if (!already?.length) await admin.from('email_outbox').insert({ kind: 'admin_followup_digest', to_email: '', payload: { count: due.length, list } });
    }
    const ist = new Date(now.getTime() + 5.5 * 3600_000); ist.setUTCDate(ist.getUTCDate() + 1);
    const tomorrow = ist.toISOString().slice(0, 10);
    const { data: demos } = await admin.from('demo_requests').select('id, name, business, mode, email, scheduled_date, scheduled_time')
      .in('status', ['accepted', 'rescheduled']).eq('scheduled_date', tomorrow).is('reminder_sent_at', null).neq('email', '');
    for (const d of demos ?? []) {
      await admin.from('email_outbox').insert({ kind: 'demo_reminder', to_email: d.email, payload: { name: d.name, business: d.business, mode: d.mode, date: d.scheduled_date, time: d.scheduled_time } });
      await admin.from('demo_requests').update({ reminder_sent_at: now.toISOString() }).eq('id', d.id);
    }
  }

  if (!resendKey || !from) return json({ sent: 0, pending: true, note: 'E-mail is not set up yet. Add the secrets RESEND_API_KEY and REMINDER_FROM to this function. Requests are still saved in the database and visible in the admin dashboard.' });

  const { data: queue, error } = await admin.from('email_outbox').select('id, kind, to_email, payload, attempts').is('sent_at', null).lt('attempts', 5).order('created_at').limit(20);
  if (error) return json({ error: error.message }, 500);

  let sent = 0, failed = 0;
  for (const r of (queue ?? []) as Row[]) {
    const to = r.to_email || adminTo;
    const { subject, html } = build(r, appUrl);
    let ok = false, err = '';
    try {
      const res = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${resendKey}` }, body: JSON.stringify({ from, to: [to], subject, html, reply_to: r.kind.startsWith('admin') ? undefined : adminTo }) });
      ok = res.ok; if (!ok) err = `${res.status} ${(await res.text()).slice(0, 300)}`;
    } catch (e) { err = String(e).slice(0, 300); }
    if (ok) { sent++; await admin.from('email_outbox').update({ sent_at: new Date().toISOString(), attempts: r.attempts + 1, last_error: null }).eq('id', r.id); }
    else { failed++; await admin.from('email_outbox').update({ attempts: r.attempts + 1, last_error: err }).eq('id', r.id); }
  }
  return json({ sent, failed });
});

// ---- optional schedule (needs pg_cron + pg_net, like file 17): flush the queue every 10 minutes (this also prepares the follow-up digest and tomorrow's demo reminders)
// select cron.schedule('eventora-lead-emails', '*/10 * * * *', $$ select net.http_post(
//   url := 'https://<PROJECT-REF>.supabase.co/functions/v1/send-lead-emails',
//   headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', '<CRON-SECRET>'), body := '{}'::jsonb) $$);
// (the follow-up digest is created at most once per day even though the schedule runs more often)
