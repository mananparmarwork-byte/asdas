import { NotifyButton } from '@/components/NotifyButton';
import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Redirect } from 'wouter';
import { words, type Lang } from '@/lib/words';
import { TakePhoto } from '@/components/TaskPhoto';
import { CameraShot } from '@/components/CameraShot';
import { Ringer } from '@/components/Ringer';
import { QuickTask } from '@/components/TaskForms';
import { RepeatingTasks } from '@/components/RepeatingTasks';
import { Button, Card, CardHeader, useUi } from '@/components/ui';
import { callTeam, check, db, disablePush, hasPhone, label, tel, wa, type Person, type Task } from '@/lib/team';

/** The team member's own page: sign in, get notifications, finish tasks. Managers also assign tasks here. */
export function MyTasks() {
  const { toast } = useUi();
  const qc = useQueryClient();
  const [uid, setUid] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    const { data } = db().auth.onAuthStateChange((_e, s) => setUid(s?.user.id ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  const q = useQuery({ queryKey: ['my-tasks', uid], enabled: Boolean(uid), refetchInterval: 5000, queryFn: async () => ({
    people: check(await db().from('branch_people').select('*')) as Person[],
    tasks: check(await db().from('branch_tasks').select('*').or(`done_at.is.null,done_at.gte.${new Date(new Date().setHours(0, 0, 0, 0)).toISOString()}`).lte('notify_at', new Date().toISOString()).order('due_at', { nullsFirst: true })) as Task[],
  }) });
  const enquiries = useQuery({ queryKey: ['my-enquiries', uid], enabled: Boolean(uid), refetchInterval: 5000, retry: false,
    queryFn: async () => check(await db().rpc('team_enquiries')) as { reference: string; name: string; mobile: string; event_type: string; event_date: string }[] });
  const refresh = () => void qc.invalidateQueries({ queryKey: ['my-tasks'] });
  const attempt = async (job: () => Promise<unknown>, ok?: string) => { try { await job(); if (ok) toast(ok); refresh(); } catch (e) { toast((e as Error).message, 'error'); } };

  const frame = (children: React.ReactNode) => <main className="mx-auto min-h-dvh max-w-2xl space-y-5 bg-page px-4 py-6">{children}</main>;

  const [lang, setLang] = useState<Lang>(() => { try { const v = localStorage.getItem('lang'); return v === 'hi' || v === 'gu' ? v : 'en'; } catch { return 'en'; } });
  const w = words[lang];
  const shift = useQuery({ queryKey: ['my-shift', uid], enabled: Boolean(uid), refetchInterval: 5000, retry: false, queryFn: async () =>
    check(await db().from('attendance').select('person_id, in_at, out_at').eq('day', new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }))) as { person_id: string; in_at: string; out_at: string | null }[] });
  const photos = useQuery({ queryKey: ['my-photos', uid], enabled: Boolean(uid), refetchInterval: 5000, retry: false, queryFn: async () =>
    check(await db().from('task_photos').select('task_id')) as { task_id: string }[] });
  const [camera, setCamera] = useState('');
  const people = q.data?.people ?? [];
  const tasks = q.data?.tasks ?? [];
  const me = people.find((p) => p.user_id === uid);
  const mine = tasks.filter((t) => t.person_id === me?.id).sort((x, y) => Number(Boolean(x.done_at)) - Number(Boolean(y.done_at)));
  const completed = mine.filter((t) => t.done_at).length;
  const seen = useRef<Set<string> | null>(null);
  const waiting = mine.filter((t) => !t.done_at).map((t) => t.id).join();
  useEffect(() => {
    if (!q.data || !me) return;
    const ids = waiting ? waiting.split(',') : [];
    if (seen.current && ids.some((id) => !seen.current!.has(id))) {
      navigator.vibrate?.([400, 150, 400]);
      try {
        const audio = new AudioContext(), o = audio.createOscillator();
        o.frequency.value = 988; o.connect(audio.destination); o.start(); o.stop(audio.currentTime + 1.2);
        o.onended = () => void audio.close();
      } catch { /* no sound on this device */ }
    }
    seen.current = new Set([...(seen.current ?? []), ...ids]);
  }, [waiting, Boolean(q.data), me?.id]);
  const boss = people.find((p) => p.id === me?.manager_id);
  const team = me?.can_manage ? people.filter((p) => p.id === me.id || p.manager_id === me.id) : [];
  if (uid === undefined) return frame(null);
  if (!uid) return <Redirect to="/login" />;
  return frame(<>
    <Ringer />
    {camera && <CameraShot title={`${me?.name || me?.role || ''} · ${camera}`} onClose={() => setCamera('')} onShot={(photo) => { setCamera(''); void attempt(async () => { check(await db().rpc('tap_attendance', { photo })); await shift.refetch(); }, '✓'); }} />}
    <div className="flex flex-wrap items-center gap-2">
      <h1 className="mr-auto text-xl font-semibold text-text">{me ? label(me) : w.tasks}</h1>
      <select aria-label="Language" className="rounded-lg border border-border bg-surface px-2 py-1 text-sm" value={lang} onChange={(e) => { setLang(e.target.value as Lang); try { localStorage.setItem('lang', e.target.value); } catch { /* private mode */ } }}><option value="en">English</option><option value="hi">हिन्दी</option><option value="gu">ગુજરાતી</option></select>
      <Button size="sm" variant="ghost" onClick={() => void attempt(async () => { await disablePush(); await db().auth.signOut(); qc.clear(); })}>{w.out}</Button>
    </div>
    <NotifyButton on={w.notify} off={w.notifyOff} className="h-14 w-full text-base" />
    {mine.length > 0 && <div>
      <p className="mb-1 text-sm font-semibold text-text">{completed} / {mine.length} {w.progress}</p>
      <div className="h-3 overflow-hidden rounded-full bg-surface-hover"><div className="h-full bg-success transition-all" style={{ width: `${(completed / mine.length) * 100}%` }} /></div>
    </div>}
    {q.error && <p className="text-sm text-error">{q.error.message}</p>}
    {q.data && !me && <p className="text-sm text-text-secondary">This login is not linked to a team member.</p>}
    {boss && hasPhone(boss.phone) && <a className="inline-block text-sm font-semibold text-gold" href={tel(boss.phone)}>Call {label(boss)}</a>}
    {me && (() => { const s = shift.data?.find((x) => x.person_id === me.id); const at = (d?: string | null) => d ? new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—'; return (
      <section aria-label="Attendance" className="space-y-3 rounded-2xl border-2 border-info/40 bg-surface-hover p-4">
        <p className="flex justify-between text-sm font-semibold text-text"><span>🕒 {w.in}: {at(s?.in_at)}</span><span>{w.leave}: {at(s?.out_at)}</span></p>
        <Button variant={s ? 'outline' : 'gold'} className="h-16 w-full text-lg" disabled={Boolean(s?.out_at)} onClick={() => setCamera(!s ? w.in : w.leave)}>📷 {!s ? w.in : s.out_at ? w.bye : w.leave}</Button>
      </section>
    ); })()}
    <Card><CardHeader title={w.tasks} />
      <ul className="divide-y divide-border/60">
        {mine.map((t) => (
          <li key={t.id} className={`space-y-3 border-l-4 px-4 py-4 ${t.done_at ? 'border-l-success opacity-70' : t.due_at && Date.parse(t.due_at) < Date.now() ? 'border-l-error' : 'border-l-gold'}`}>
            <div>
              <strong className={`block text-lg text-text ${t.done_at ? 'line-through' : ''}`}>{t.title}</strong>
              <span className="text-sm text-text-secondary">{[t.event_note, !t.done_at && t.due_at && `${w.by} ${new Date(t.due_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`].filter(Boolean).join(' · ')}</span>
            </div>
            {!t.done_at && <TakePhoto taskId={t.id} name={me?.name || me?.role || ''} label={photos.data?.some((p) => p.task_id === t.id) ? w.retake : t.needs_photo ? w.photoMust : w.photoMay} onSaved={() => void photos.refetch()} />}
            <Button variant={t.done_at ? 'outline' : 'gold'} className="h-12 w-full text-base" disabled={!t.done_at && t.needs_photo && !photos.data?.some((p) => p.task_id === t.id)} onClick={() => { const done = !t.done_at; void attempt(async () => { check(await db().rpc(done ? 'finish_task' : 'unfinish_task', { p: t.id })); refresh(); if (done) await callTeam({ action: 'done', taskId: t.id }); }, '✓'); }}>{t.done_at ? w.undo : `✓ ${w.done}`}</Button>
            {!t.done_at && <select aria-label={w.cant} className="h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm" value="" onChange={(e) => { const reason = e.target.value; void attempt(async () => { check(await db().rpc('report_task', { p: t.id, reason })); refresh(); }, '✓'); }}>
              <option value="" disabled>{w.cant}</option>{[w.material, w.help, w.time].map((r) => <option key={r}>{r}</option>)}
            </select>}
          </li>
        ))}
        {!tasks.some((t) => t.person_id === me?.id) && <li className="px-5 py-4 text-sm text-text-secondary">{w.nothing}</li>}
      </ul>
      {me && <form className="flex gap-2 border-t border-border p-4" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget; const title = String(new FormData(f).get('t')).trim(); if (title) void attempt(async () => { check(await db().rpc('log_task', { t: title })); f.reset(); refresh(); }, 'Added.'); }}>
        <input name="t" maxLength={120} aria-label="Work I completed" placeholder={w.also} className="min-w-0 flex-1 rounded-lg border border-border bg-transparent px-3 text-sm" /><Button size="sm" variant="outline" type="submit">{w.add}</Button>
      </form>}</Card>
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
          <li key={p.id} className="flex items-center gap-3 py-1 text-sm"><span className="flex-1">{label(p)} · {tasks.filter((t) => t.person_id === p.id && !t.done_at).length} open</span>{hasPhone(p.phone) && <a className="font-semibold text-gold" href={tel(p.phone)}>Call</a>}</li>
        ))}</ul>
        <QuickTask branchId={me.branch_id} people={team} onDone={refresh} />
        <RepeatingTasks rulesOnly branchId={me.branch_id} people={team} tasks={tasks.filter((t) => !t.done_at || Date.parse(t.done_at) >= new Date().setHours(0, 0, 0, 0))} photoIds={[]} />
      </div></Card>
    )}
  </>);
}
