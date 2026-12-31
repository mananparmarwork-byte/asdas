import { ClockPicker } from '@/components/ClockPicker';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Input, Select, useUi, Modal } from '@/components/ui';
import { callTeam, check, db, label, type Person, type Rule } from '@/lib/team';

const ANCHORS: Record<string, string> = { before_start: 'before event starts', before_end: 'before event ends', after_end: 'after event ends', daily: 'every day' };
const span = (m: number) => (m % 60 ? `${m} min` : `${m / 60} hr`);

/** Employees grouped by designation, marking those who cannot be notified yet. */
function PersonOptions({ people }: { people: Person[] }) {
  return <>{[...new Set(people.map((p) => p.role))].sort().map((role) => (
    <optgroup key={role} label={role}>{people.filter((p) => p.role === role).map((p) => <option key={p.id} value={p.id}>{label(p)}{p.user_id ? '' : ' · no login yet'}</option>)}</optgroup>
  ))}</>;
}

/** A task typed now: immediate, or any time today. The person is notified at once. */
export function QuickTask({ branchId, people, onDone }: { branchId: string; people: Person[]; onDone: () => void }) {
  const { toast } = useUi();
  const [f, setF] = useState({ title: '', who: '', timing: 'now', photo: false });
  const [busy, setBusy] = useState(false);
  const add = async () => {
    setBusy(true);
    try {
      const due = new Date(); due.setHours(23, 59, 0, 0);
      const t = check(await db().from('branch_tasks').insert({ branch_id: branchId, person_id: f.who, title: f.title.trim(), needs_photo: f.photo, timing: f.timing, due_at: f.timing === 'day' ? due.toISOString() : null }).select('id').single()) as { id: string };
      setF({ ...f, title: '' }); onDone();
      const r = await callTeam({ action: 'notify', taskId: t.id });
      toast(r.sent ? 'Task sent.' : people.find((p) => p.id === f.who)?.user_id ? 'Task saved. That person has not turned on notifications yet.' : 'Task saved. Create a login for this person so they can be notified.');
    } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  };
  return (
    <div className="flex flex-wrap gap-2">
      <Input className="h-10 min-w-44 flex-1" placeholder="Type the task" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
      <Select className="h-10 w-44" aria-label="Assign to" value={f.who} onChange={(e) => setF({ ...f, who: e.target.value })}><option value="">Assign to…</option><PersonOptions people={people} /></Select>
      <Select className="h-10 w-36" aria-label="When" value={f.timing} onChange={(e) => setF({ ...f, timing: e.target.value })}><option value="now">Immediately</option><option value="day">Any time today</option></Select>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4" checked={f.photo} onChange={(e) => setF({ ...f, photo: e.target.checked })} />Photo required</label>
      <Button variant="gold" disabled={busy || !f.title.trim() || !f.who} onClick={() => void add()}>Send task</Button>
    </div>
  );
}

/** Preset tasks that repeat by themselves: around every booked event, or daily. */
export function RulesEditor({ branchId, people }: { branchId: string; people: Person[] }) {
  const { toast } = useUi();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['task-rules', branchId], retry: false, queryFn: async () => check(await db().from('task_rules').select('*').eq('branch_id', branchId)) as Rule[] });
  const [f, setF] = useState({ title: '', who: '', anchor: 'before_start', hours: '2', time: '10:00', notice: '1' });
  const [form, setForm] = useState<string | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ['task-rules', branchId] });
  const daily = f.anchor === 'daily';
  const add = async () => {
    try {
      const row = { person_id: f.who, title: f.title.trim(), anchor: f.anchor, minutes: daily ? 0 : Math.round(Number(f.hours) * 60), daily_time: f.time, notice: Math.round(Number(f.notice) * 60) };
      check(await (form ? db().from('task_rules').update(row).eq('id', form) : db().from('task_rules').insert({ ...row, branch_id: branchId })));
      setForm(null); void refresh();
    } catch (e) { toast((e as Error).message, 'error'); }
  };
  const remove = async (id: string) => { try { check(await db().from('task_rules').delete().eq('id', id)); void refresh(); } catch (e) { toast((e as Error).message, 'error'); } };
  return (
    <div className="space-y-2 text-sm">
      <div className="flex items-center gap-3"><p className="flex-1 font-semibold text-text">Automatic tasks</p><Button variant="outline" onClick={() => { setF({ title: '', who: '', anchor: 'before_start', hours: '2', time: '10:00', notice: '1' }); setForm(''); }}>+ Automatic task</Button></div>
      {q.error && <p className="text-error">{q.error.message}</p>}
      <ul>{(q.data ?? []).map((r) => (
        <li key={r.id} className="mt-2 flex flex-wrap items-center gap-3 rounded-xl border border-border px-4 py-3">
          <span className="min-w-0 flex-1">{r.title}: {people.find((p) => p.id === r.person_id)?.name || people.find((p) => p.id === r.person_id)?.role}, {r.anchor === 'daily' ? `daily by ${r.daily_time.slice(0, 5)}` : `${span(r.minutes)} ${ANCHORS[r.anchor]}`} · notify {span(r.notice)} ahead</span>
          <button type="button" className="text-xs font-semibold text-gold" onClick={() => { setF({ title: r.title, who: r.person_id ?? '', anchor: r.anchor, hours: String(r.minutes / 60), time: r.daily_time.slice(0, 5), notice: String(r.notice / 60) }); setForm(r.id); }}>Edit</button>
          <button type="button" className="text-xs text-error" onClick={() => void remove(r.id)}>Remove</button>
        </li>
      ))}</ul>
      {form !== null && <Modal title={form ? 'Edit automatic task' : 'New automatic task'} onClose={() => setForm(null)}><div className="flex flex-wrap items-center gap-3 p-5">
        <Input className="h-10 min-w-40 flex-1" placeholder="Task, e.g. Lawn cleaning" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <Select className="h-10 w-40" aria-label="Assign to" value={f.who} onChange={(e) => setF({ ...f, who: e.target.value })}><option value="">Assign to…</option><PersonOptions people={people} /></Select>
        {daily
          ? <label className="flex items-center gap-1">Done by <ClockPicker value={f.time} onChange={(time) => setF((x) => ({ ...x, time }))} /></label>
          : <label className="flex items-center gap-1">Done <Input type="number" min={0} step={5} className="h-10 w-20" value={f.hours === '' ? '' : Math.round(Number(f.hours) * 60)} onChange={(e) => setF({ ...f, hours: e.target.value === '' ? '' : String(Number(e.target.value) / 60) })} /> min</label>}
        <Select className="h-10 w-48" aria-label="Timing" value={f.anchor} onChange={(e) => setF({ ...f, anchor: e.target.value })}>{Object.entries(ANCHORS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        <label className="flex items-center gap-1">Notify <Input type="number" min={0} step={0.5} className="h-10 w-20" value={f.notice} onChange={(e) => setF({ ...f, notice: e.target.value })} /> hr ahead</label>
        <Button variant="outline" disabled={!f.title.trim() || !f.who} onClick={() => void add()}>Save</Button>
      </div></Modal>}
    </div>
  );
}
