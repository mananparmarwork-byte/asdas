import { useEffect, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { QuickTask, RulesEditor } from '@/components/TaskForms';
import { Button, Card, CardHeader, Input, useUi } from '@/components/ui';
import { callTeam, check, db, disablePush, enablePush, hasPhone, label, tel, wa, type Person, type Task } from '@/lib/team';

/** The team member's own page: sign in, get notifications, finish tasks. Managers also assign tasks here. */
export function MyTasks() {
  const { toast } = useUi();
  const qc = useQueryClient();
  const [uid, setUid] = useState<string | null | undefined>(undefined);
  const [form, setForm] = useState({ email: '', password: '' });
  useEffect(() => {
    const { data } = db().auth.onAuthStateChange((_e, s) => setUid(s?.user.id ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  const q = useQuery({ queryKey: ['my-tasks', uid], enabled: Boolean(uid), refetchInterval: 30_000, queryFn: async () => ({
    people: check(await db().from('branch_people').select('*')) as Person[],
    tasks: check(await db().from('branch_tasks').select('*').is('done_at', null).lte('notify_at', new Date().toISOString()).order('due_at', { nullsFirst: true })) as Task[],
  }) });
  const enquiries = useQuery({ queryKey: ['my-enquiries', uid], enabled: Boolean(uid), refetchInterval: 30_000, retry: false,
    queryFn: async () => check(await db().rpc('team_enquiries')) as { reference: string; name: string; mobile: string; event_type: string; event_date: string }[] });
  const refresh = () => void qc.invalidateQueries({ queryKey: ['my-tasks'] });
  const attempt = async (job: () => Promise<unknown>, ok?: string) => { try { await job(); if (ok) toast(ok); refresh(); } catch (e) { toast((e as Error).message, 'error'); } };

  const signIn = (e: FormEvent) => { e.preventDefault(); void attempt(async () => { const { error } = await db().auth.signInWithPassword(form); if (error) throw error; }); };
  const frame = (children: React.ReactNode) => <main className="mx-auto min-h-dvh max-w-2xl space-y-5 bg-page px-4 py-6">{children}</main>;

  if (uid === undefined) return frame(null);
  if (!uid) return frame(
    <Card><CardHeader title="Team sign in" /><form onSubmit={signIn} className="space-y-3 p-5">
      <Input type="email" required placeholder="Email" autoComplete="username" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
      <Input type="password" required placeholder="Password" autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
      <Button type="submit" variant="gold" className="w-full">Sign in</Button>
    </form></Card>,
  );
  const people = q.data?.people ?? [];
  const tasks = q.data?.tasks ?? [];
  const me = people.find((p) => p.user_id === uid);
  const boss = people.find((p) => p.id === me?.manager_id);
  const team = me?.can_manage ? people.filter((p) => p.id === me.id || p.manager_id === me.id) : [];
  return frame(<>
    <div className="flex flex-wrap items-center gap-2">
      <h1 className="mr-auto text-xl font-semibold text-text">{me ? label(me) : 'My tasks'}</h1>
      <Button size="sm" variant="gold" onClick={() => void attempt(enablePush, 'Notifications are on.')}>Turn on notifications</Button>
      <Button size="sm" variant="ghost" onClick={() => void attempt(async () => { await disablePush(); await db().auth.signOut(); qc.clear(); })}>Sign out</Button>
    </div>
    {q.error && <p className="text-sm text-error">{q.error.message}</p>}
    {q.data && !me && <p className="text-sm text-text-secondary">This login is not linked to a team member.</p>}
    {boss && hasPhone(boss.phone) && <a className="inline-block text-sm font-semibold text-gold" href={tel(boss.phone)}>Call {label(boss)}</a>}
    <Card><CardHeader title="My tasks" />
      <ul className="divide-y divide-border/60">
        {tasks.filter((t) => t.person_id === me?.id).map((t) => (
          <li key={t.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
            <span className="min-w-0 flex-1"><strong className="block text-text">{t.title}</strong><span className="text-xs text-text-secondary">{[t.event_note, t.due_at ? `By ${new Date(t.due_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}` : 'Now'].filter(Boolean).join(' · ')}</span></span>
            {boss && hasPhone(boss.phone) && <a className="font-semibold text-gold" target="_blank" rel="noreferrer" href={wa(boss.phone, `Task "${t.title}" is completed. - ${me?.name || me?.role}`)}>Send photo</a>}
            <Button size="sm" variant="outline" onClick={() => void attempt(async () => { check(await db().rpc('finish_task', { p: t.id })); await callTeam({ action: 'done', taskId: t.id }); }, 'Marked done.')}>Done</Button>
          </li>
        ))}
        {!tasks.some((t) => t.person_id === me?.id) && <li className="px-5 py-4 text-sm text-text-secondary">Nothing to do right now.</li>}
      </ul></Card>
    {me?.can_manage && (
      <Card><CardHeader title="New enquiries" />
        <ul className="divide-y divide-border/60">
          {(enquiries.data ?? []).map((e) => <li key={e.reference} className="flex items-center gap-3 px-5 py-3 text-sm"><span className="min-w-0 flex-1"><strong className="block text-text">{e.name}</strong><span className="text-xs text-text-secondary">{e.event_type} · {e.event_date}</span></span><a className="font-semibold text-gold" href={tel(e.mobile)}>Call</a></li>)}
          {!enquiries.data?.length && <li className="px-5 py-4 text-sm text-text-secondary">No new enquiries.</li>}
        </ul></Card>
    )}
    {me?.can_manage && (
      <Card><CardHeader title="My team" /><div className="space-y-4 p-5">
        <ul>{team.filter((p) => p.id !== me.id).map((p) => (
          <li key={p.id} className="flex items-center gap-3 py-1 text-sm"><span className="flex-1">{label(p)} · {tasks.filter((t) => t.person_id === p.id).length} open</span>{hasPhone(p.phone) && <a className="font-semibold text-gold" href={tel(p.phone)}>Call</a>}</li>
        ))}</ul>
        <QuickTask branchId={me.branch_id} people={team} onDone={refresh} />
        <RulesEditor branchId={me.branch_id} people={team} />
      </div></Card>
    )}
  </>);
}
