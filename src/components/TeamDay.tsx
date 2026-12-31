import { PhotoViewer } from '@/components/TaskPhoto';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ClockPicker } from '@/components/ClockPicker';
import { Button, Input, Modal, Select, useUi } from '@/components/ui';
import { check, db, label, type Person, type Task } from '@/lib/team';

/** One tile per employee: what is done, waiting and late right now. */
export function TodayBoard({ people, tasks }: { people: Person[]; tasks: Task[] }) {
  const shift = useQuery({ queryKey: ['team-shift'], refetchInterval: 5000, retry: false, queryFn: async () =>
    check(await db().from('attendance').select('person_id, in_at, out_at').eq('day', new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }))) as { person_id: string; in_at: string; out_at: string | null }[] });
  const [photo, setPhoto] = useState<{ src: string; caption: string } | null>(null);
  const pics = useQuery({ queryKey: ['shift-pics'], refetchInterval: 5000, retry: false, queryFn: async () => {
    const day = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const ids = async (c: string) => (check(await db().from('attendance').select('person_id').eq('day', day).not(c, 'is', null)) as { person_id: string }[]).map((x) => x.person_id);
    return { in: await ids('in_photo'), out: await ids('out_photo') };
  } });
  const view = async (id: string, column: 'in_photo' | 'out_photo') => {
    const { data } = await db().from('attendance').select(column).eq('person_id', id).eq('day', new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })).maybeSingle();
    const src = (data as Record<string, string | null> | null)?.[column];
    if (src) setPhoto({ src, caption: `${label(people.find((p) => p.id === id)!)} · ${column === 'in_photo' ? 'Check in' : 'Check out'} · ${new Date().toLocaleDateString('en-IN')}` });
  };
  const clock = (d: string) => new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  if (!people.length) return null;
  return (
    <div>
      <p className="mb-2 text-sm font-semibold text-text">Today</p>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{people.map((p) => {
        const mine = tasks.filter((t) => t.person_id === p.id);
        const done = mine.filter((t) => t.done_at).length;
        const late = mine.filter((t) => !t.done_at && t.due_at && Date.parse(t.due_at) < Date.now()).length;
        return (
          <li key={p.id} className={`rounded-xl border border-l-4 border-border p-3 ${late ? 'border-l-error' : mine.length && done === mine.length ? 'border-l-success' : 'border-l-gold'}`}>
            <strong className="block truncate text-sm text-text">{label(p)}</strong>
            <span className="text-xs text-text-secondary">{mine.length ? `${done} done · ${mine.length - done} pending` : 'No tasks today'}</span>
            <span className="block text-xs text-text-secondary">{(() => { const s = shift.data?.find((x) => x.person_id === p.id); return !s ? 'Not checked in' : `In ${clock(s.in_at)}${s.out_at ? ` · Out ${clock(s.out_at)}` : ''}`; })()}</span>
            {mine.some((t) => !t.done_at && t.event_note.startsWith('⚠')) && <span className="block text-xs font-semibold text-error">Needs help</span>}
            <span className="mt-1 flex gap-2">{([['in', 'in_photo', 'In photo'], ['out', 'out_photo', 'Out photo']] as const).map(([k, col, text]) => pics.data?.[k].includes(p.id) && <button key={k} type="button" className="rounded-full bg-gold px-3 py-1 text-xs font-semibold text-black" onClick={() => void view(p.id, col)}>📷 {text}</button>)}</span>
            {late > 0 && <span className="ml-2 text-xs font-semibold text-error">{late} late</span>}
          </li>
        );
      })}</ul>
      {photo && <PhotoViewer src={photo.src} caption={photo.caption} onClose={() => setPhoto(null)} />}
    </div>
  );
}

/** Tasks that come back every morning. */
export function DailyTasks({ branchId, people }: { branchId: string; people: Person[] }) {
  const { toast } = useUi();
  const [f, setF] = useState({ title: '', who: '', at: '09:00', photo: false });
  const [form, setForm] = useState<string | null>(null); // '' = new, id = editing
  const q = useQuery({ queryKey: ['daily', branchId], retry: false, refetchInterval: 5000, queryFn: async () => check(await db().from('daily_tasks').select('*').eq('branch_id', branchId).order('at_time')) as { id: string; person_id: string; title: string; at_time: string }[] });
  const act = async (job: () => Promise<unknown>) => { try { await job(); await q.refetch(); } catch (e) { toast((e as Error).message, 'error'); } };
  return (
    <div>
      <div className="flex items-center gap-3"><p className="flex-1 text-sm font-semibold text-text">Every day</p><Button variant="outline" onClick={() => { setF({ title: '', who: '', at: '09:00', photo: false }); setForm(''); }}>+ Daily task</Button></div>
      {q.error && <p className="text-sm text-error">{q.error.message}</p>}
      <ul>{q.data?.map((d) => { const p = people.find((x) => x.id === d.person_id); return (
        <li key={d.id} className="mt-2 flex items-center gap-3 rounded-xl border border-border px-4 py-3 text-sm">
          <span className="flex-1">{d.title} · {p ? label(p) : ''} · by {d.at_time.slice(0, 5)}</span>
          <button type="button" className="text-xs font-semibold text-gold" onClick={() => { setF({ title: d.title, who: d.person_id, at: d.at_time.slice(0, 5), photo: Boolean((d as { needs_photo?: boolean }).needs_photo) }); setForm(d.id); }}>Edit</button>
          <button type="button" className="text-xs text-error" onClick={() => void act(async () => check(await db().from('daily_tasks').delete().eq('id', d.id)))}>Remove</button>
        </li>
      ); })}</ul>
      {form !== null && <Modal title={form ? 'Edit daily task' : 'New daily task'} onClose={() => setForm(null)}><div className="flex flex-wrap items-center gap-3 p-5">
        <Input className="h-10 min-w-48 flex-1" placeholder="e.g. Clean the lawn" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <Select className="h-10 w-44" aria-label="Assign to" value={f.who} onChange={(e) => setF({ ...f, who: e.target.value })}><option value="">Assign to…</option>{people.map((p) => <option key={p.id} value={p.id}>{label(p)}</option>)}</Select>
        <ClockPicker value={f.at} onChange={(at) => setF((x) => ({ ...x, at }))} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4" checked={f.photo} onChange={(e) => setF({ ...f, photo: e.target.checked })} />Photo required</label>
      <Button variant="outline" disabled={!f.title.trim() || !f.who || !f.at} onClick={() => void act(async () => { const row = { person_id: f.who, title: f.title.trim(), at_time: f.at, needs_photo: f.photo }; check(await (form ? db().from('daily_tasks').update(row).eq('id', form) : db().from('daily_tasks').insert({ ...row, branch_id: branchId }))); setForm(null); })}>Save</Button>
      </div></Modal>}
    </div>
  );
}
