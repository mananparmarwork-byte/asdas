// Deploy with JWT verification OFF (the function checks callers itself).
// Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:you@example.com), CRON_SECRET.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const env = (k: string) => Deno.env.get(k) ?? '';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  webpush.setVapidDetails(env('VAPID_SUBJECT'), env('VAPID_PUBLIC_KEY'), env('VAPID_PRIVATE_KEY'));

  const push = async (users: string[], title: string, body: string, url = './#/my-tasks') => {
    if (!users.length) return 0;
    const { data } = await admin.from('push_subs').select('*').in('user_id', users);
    let sent = 0;
    for (const s of data ?? []) {
      try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ title, body, url })); sent++; }
      catch (e) { if ([404, 410].includes((e as { statusCode?: number }).statusCode ?? 0)) await admin.from('push_subs').delete().eq('endpoint', s.endpoint); }
    }
    return sent;
  };
  const sendTask = async (id: string) => {
    // claim first, so two runs can never send the same task twice
    const { data: t } = await admin.from('branch_tasks').update({ sent_at: new Date().toISOString() }).eq('id', id).is('sent_at', null).is('done_at', null).select().maybeSingle();
    if (!t?.person_id) return 0;
    const { data: p } = await admin.from('branch_people').select('user_id').eq('id', t.person_id).maybeSingle();
    const by = t.due_at ? ` · by ${new Date(t.due_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}` : '';
    return push(p?.user_id ? [p.user_id] : [], t.timing === 'now' ? 'Do this now' : 'New task', `${t.title}${t.event_note ? ` (${t.event_note})` : ''}${by}`);
  };

  const secret = env('CRON_SECRET');
  if (secret && req.headers.get('x-cron-secret') === secret) {
    const { error } = await admin.rpc('generate_team_tasks');
    if (error) return json({ error: error.message }, 500);
    const { data } = await admin.from('branch_tasks').select('id').is('sent_at', null).is('done_at', null).not('person_id', 'is', null).lte('notify_at', new Date().toISOString()).limit(200);
    for (const t of data ?? []) await sendTask(t.id);
    const { error: autoErr } = await admin.rpc('run_auto_notifications');
    if (autoErr) console.error(autoErr.message);
    const { data: notes, error: noteErr } = await admin.rpc('pending_pushes');
    if (noteErr) return json({ error: noteErr.message }, 500);
    for (const n of notes ?? []) await push(n.users ?? [], n.title, n.body ?? '', n.url);
    return json({ ok: true, checked: data?.length ?? 0 });
  }

  const caller = createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } }, auth: { persistSession: false } });
  const { data: u } = await caller.auth.getUser();
  if (!u.user) return json({ error: 'Please sign in again.' }, 401);
  const body = await req.json().catch(() => ({}));

  if (body.action === 'key') return json({ key: env('VAPID_PUBLIC_KEY') });

  if (body.action === 'login') {
    const { data: ctx } = await caller.rpc('my_context');
    if (ctx?.role !== 'admin') return json({ error: 'Only the owner can create logins.' }, 403);
    const { data: p } = await caller.from('branch_people').select('id, user_id').eq('id', String(body.personId)).eq('tenant_id', ctx.tenantId).maybeSingle();
    if (!p) return json({ error: 'Person not found.' }, 404);
    const email = String(body.email ?? '').trim().toLowerCase(), password = String(body.password ?? '');
    if (password.length < 10 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) return json({ error: 'Use at least 10 characters with a letter and a number.' }, 400);
    if (p.user_id) {
      const { error } = await admin.auth.admin.updateUserById(p.user_id, { password });
      return error ? json({ error: error.message }, 400) : json({ ok: true });
    }
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error || !data.user) return json({ error: error?.message ?? 'Could not create the login.' }, 400);
    await admin.from('branch_people').update({ user_id: data.user.id }).eq('id', p.id);
    return json({ ok: true });
  }

  // the caller's own permissions decide whether this task is visible to them
  const { data: task } = await caller.from('branch_tasks').select('*').eq('id', String(body.taskId)).maybeSingle();
  if (!task) return json({ error: 'Task not found.' }, 404);
  if (body.action === 'notify') return json({ sent: await sendTask(task.id) });
  if (body.action === 'done' && task.done_at) {
    const { data: t } = await admin.from('branch_tasks').update({ done_notified_at: new Date().toISOString() }).eq('id', task.id).is('done_notified_at', null).select().maybeSingle();
    if (!t?.person_id) return json({ sent: 0 });
    const { data: p } = await admin.from('branch_people').select('name, role, manager_id').eq('id', t.person_id).single();
    const { data: boss } = p?.manager_id ? await admin.from('branch_people').select('user_id').eq('id', p.manager_id).maybeSingle() : { data: null };
    let to = boss?.user_id ? [boss.user_id as string] : [];
    if (!to.length) { const { data: owners } = await admin.from('members').select('user_id').eq('tenant_id', t.tenant_id).eq('role', 'admin'); to = (owners ?? []).map((o) => o.user_id); }
    return json({ sent: await push(to, 'Task completed', `${t.title} · ${p?.name || p?.role}`) });
  }
  return json({ error: 'Unknown action.' }, 400);
});
