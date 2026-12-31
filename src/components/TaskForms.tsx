import { useState } from 'react';
import { Button, Input, Select, useUi } from '@/components/ui';
import { callTeam, check, db, label, type Person } from '@/lib/team';

/** Employees grouped by designation, marking those who cannot be notified yet. */
export function PersonOptions({ people }: { people: Person[] }) {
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

