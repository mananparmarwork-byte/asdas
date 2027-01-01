import { NotifyButton } from '@/components/NotifyButton';
import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Redirect } from 'wouter';
import { words, type Lang } from '@/lib/words';
import { TakePhoto } from '@/components/TaskPhoto';
import { CameraShot } from '@/components/CameraShot';
import { Ringer } from '@/components/Ringer';
import { ringAudio } from '@/lib/ringAudio';
import { QuickTask } from '@/components/TaskForms';
import { RepeatingTasks } from '@/components/RepeatingTasks';
import { Button, Card, CardHeader, Modal, useUi } from '@/components/ui';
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
  const q = useQuery({ queryKey: ['my-tasks', uid], enabled: Boolean(uid), refetchInterval: 2000, queryFn: async () => ({
    people: check(await db().from('branch_people').select('*')) as Person[],
    tasks: check(await db().from('branch_tasks').select('*').or(`done_at.is.null,done_at.gte.${new Date(new Date().setHours(0, 0, 0, 0)).toISOString()}`).lte('notify_at', new Date().toISOString()).order('due_at', { nullsFirst: true })) as Task[],
  }) });
  const enquiries = useQuery({ queryKey: ['my-enquiries', uid], enabled: Boolean(uid), refetchInterval: 2000, retry: false,
    queryFn: async () => check(await db().rpc('team_enquiries')) as { reference: string; name: string; mobile: string; event_type: string; event_date: string }[] });
  const refresh = () => void qc.invalidateQueries({ queryKey: ['my-tasks'] });
  const attempt = async (job: () => Promise<unknown>, ok?: string) => { try { await job(); if (ok) toast(ok); refresh(); } catch (e) { toast((e as Error).message, 'error'); } };

  const frame = (children: React.ReactNode) => <main className="mx-auto min-h-dvh max-w-md space-y-3 bg-page px-3 py-3">{children}</main>;

  const [lang, setLang] = useState<Lang>(() => { try { const v = localStorage.getItem('lang'); return v === 'hi' || v === 'gu' ? v : 'en'; } catch { return 'en'; } });
  const w = words[lang];
  const shift = useQuery({ queryKey: ['my-shift', uid], enabled: Boolean(uid), refetchInterval: 2000, retry: false, queryFn: async () =>
    check(await db().from('attendance').select('person_id, in_at, out_at').eq('day', new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }))) as { person_id: string; in_at: string; out_at: string | null }[] });
  const photos = useQuery({ queryKey: ['my-photos', uid], enabled: Boolean(uid), refetchInterval: 2000, retry: false, queryFn: async () =>
    check(await db().from('task_photos').select('task_id')) as { task_id: string }[] });
  const [camera, setCamera] = useState('');
  const [settings, setSettings] = useState(false);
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
    {(() => { const s = shift.data?.find((x) => x.person_id === me?.id); const at = (d?: string | null) => d ? new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—'; return (
      <header className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base font-semibold text-text">{me ? label(me) : w.tasks}</h1>
          {me && <p className="text-xs text-text-secondary">{w.in} {at(s?.in_at)} · {w.leave} {at(s?.out_at)}</p>}
        </div>
        {me && <Button size="sm" variant={s ? 'outline' : 'gold'} disabled={Boolean(s?.out_at)} onClick={() => { if (!s) ringAudio.start(); else ringAudio.stop(); setCamera(!s ? w.in : w.leave); }}>{!s ? w.in : s.out_at ? w.bye : w.leave}</Button>}
        <Button size="sm" variant="ghost" aria-label="Settings" onClick={() => setSettings(true)}>⚙️</Button>
      </header>
    ); })()}
    {typeof Notification !== 'undefined' && Notification.permission !== 'granted' && <NotifyButton on={w.notify} off={w.notifyOff} className="w-full" />}
    {settings && <Modal title="⚙️" onClose={() => setSettings(false)}><div className="space-y-3 p-5">
      <select aria-label="Language" className="h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm" value={lang} onChange={(e) => { setLang(e.target.value as Lang); try { localStorage.setItem('lang', e.target.value); } catch { /* private mode */ } }}><option value="en">English</option><option value="hi">हिन्दी</option><option value="gu">ગુજરાતી</option></select>
      <NotifyButton on={w.notify} off={w.notifyOff} className="w-full" />
      {boss && hasPhone(boss.phone) && <a className="block rounded-lg border border-border px-3 py-2 text-center text-sm font-semibold text-gold" href={tel(boss.phone)}>Call {label(boss)}</a>}
      <Button variant="ghost" className="w-full" onClick={() => void attempt(async () => { await disablePush(); await db().auth.signOut(); qc.clear(); })}>{w.out}</Button>
    </div></Modal>}
    {mine.length > 0 && <div className="flex items-center gap-2 text-xs text-text-secondary">
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-hover"><div className="h-full bg-success" style={{ width: `${(completed / mine.length) * 100}%` }} /></div>
      {completed} / {mine.length} {w.progress}
    </div>}
    {q.error && <p className="text-sm text-error">{q.error.message}</p>}
    {q.data && !me && <p className="text-sm text-text-secondary">This login is not linked to a team member.</p>}
    <Card><CardHeader title={w.tasks} />
      <ul className="space-y-2 p-2">
        {mine.map((t) => (
          <li key={t.id} className={`space-y-2 rounded-xl border-l-4 p-3 ${t.done_at ? 'border-l-success bg-success/10' : t.event_note.startsWith('⚠') || (t.due_at && Date.parse(t.due_at) < Date.now()) ? 'border-l-error bg-error/10' : 'border-l-info bg-info/10'}`}>
            <div>
              <strong className={`block text-sm text-text ${t.done_at ? 'line-through' : ''}`}>{t.title}</strong>
              <span className="text-xs text-text-secondary">{[t.event_note, !t.done_at && t.due_at && `${w.by} ${new Date(t.due_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`].filter(Boolean).join(' · ')}</span>
            </div>
            {!t.done_at && <TakePhoto taskId={t.id} name={me?.name || me?.role || ''} label={photos.data?.some((p) => p.task_id === t.id) ? w.retake : t.needs_photo ? w.photoMust : w.photoMay} onSaved={() => void photos.refetch()} />}
            <Button variant={t.done_at ? 'outline' : 'gold'} size="sm" className="w-full" disabled={!t.done_at && t.needs_photo && !photos.data?.some((p) => p.task_id === t.id)} onClick={() => { const done = !t.done_at; void attempt(async () => { check(await db().rpc(done ? 'finish_task' : 'unfinish_task', { p: t.id })); refresh(); if (done) await callTeam({ action: 'done', taskId: t.id }); }, '✓'); }}>{t.done_at ? w.undo : `✓ ${w.done}`}</Button>
            {!t.done_at && <select aria-label={w.cant} className="h-9 w-full rounded-lg border border-border bg-surface px-3 text-xs" value="" onChange={(e) => { const reason = e.target.value; void attempt(async () => { check(await db().rpc('report_task', { p: t.id, reason })); refresh(); }, '✓'); }}>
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
