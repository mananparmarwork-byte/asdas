import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ViewPhoto } from '@/components/TaskPhoto';
import { timeOf, useRemind } from '@/components/TaskRow';
import { Button, Modal, useUi } from '@/components/ui';
import { callTeam, check, db, hasPhone, label, tel, type Person, type Task } from '@/lib/team';

/** One card per employee: check in/out and task counts. Tap for their lists, reminders, call and ring. */
export function StaffBoard({ people, tasks, photoIds }: { people: Person[]; tasks: Task[]; photoIds: string[] }) {
  const { toast } = useUi();
  const remind = useRemind();
  const [openId, setOpenId] = useState('');
  const shift = useQuery({ queryKey: ['team-shift'], refetchInterval: 2000, retry: false, queryFn: async () =>
    check(await db().from('attendance').select('person_id, in_at, out_at').eq('day', new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }))) as { person_id: string; in_at: string; out_at: string | null }[] });
  if (!people.length) return null;
  const times = (id: string) => { const s = shift.data?.find((x) => x.person_id === id); return `In ${s ? timeOf(s.in_at) : '—'} · Out ${s?.out_at ? timeOf(s.out_at) : '—'}`; };
  const person = people.find((p) => p.id === openId);
  const theirs = tasks.filter((t) => t.person_id === openId);
  const list = (title: string, items: Task[], done: boolean) => (
    <section>
      <p className="mb-1 text-sm font-semibold text-text">{title} ({items.length})</p>
      {!items.length && <p className="text-sm text-text-secondary">Nothing here.</p>}
      <ul>{items.map((t) => (
        <li key={t.id} className="flex items-center gap-3 border-b border-border/70 py-2 text-sm last:border-b-0">
          <span className="min-w-0 flex-1 break-words">{t.title}{done && <span className="block text-xs text-success">Done {timeOf(t.done_at!)}</span>}</span>
          {photoIds.includes(t.id) && <ViewPhoto taskId={t.id} name={person?.name || ''} />}
          {!done && <Button size="sm" onClick={() => remind(t.id)}>Remind</Button>}
        </li>
      ))}</ul>
    </section>
  );
  return (
    <div>
      <p className="mb-2 text-sm font-semibold text-text">Staff today</p>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{people.map((p) => {
        const mine = tasks.filter((t) => t.person_id === p.id);
        const pending = mine.filter((t) => !t.done_at).length;
        return (
          <li key={p.id}>
            <button type="button" onClick={() => setOpenId(p.id)} className={`w-full rounded-xl border border-l-4 border-border p-3 text-left hover:bg-surface-hover ${pending ? 'border-l-gold' : 'border-l-success'}`}>
              <strong className="block truncate text-sm text-text">{label(p)}</strong>
              <span className="block text-xs text-text">{times(p.id)}</span>
              <span className="block text-xs text-text-secondary">{mine.length - pending} done · {pending} pending</span>
            </button>
          </li>
        );
      })}</ul>
      {person && <Modal title={label(person)} onClose={() => setOpenId('')}>
        <div className="space-y-4 p-5">
          <p className="text-sm text-text-secondary">{times(person.id)}</p>
          <div className="flex flex-wrap gap-3">
            {hasPhone(person.phone) ? <a className="rounded-xl border border-border px-4 py-2 text-sm font-semibold text-text" href={tel(person.phone)}>Call</a> : <span className="text-xs text-text-secondary">Add a phone number to call.</span>}
            {person.user_id ? <Button variant="gold" onClick={() => void callTeam({ action: 'ring', personId: person.id }).then(() => toast(`Ringing ${person.name}`), (e: Error) => toast(e.message, 'error'))}>Ring</Button> : <span className="text-xs text-text-secondary">Create a login to ring.</span>}
          </div>
          {list('Pending', theirs.filter((t) => !t.done_at), false)}
          {list('Completed today', theirs.filter((t) => t.done_at), true)}
        </div>
      </Modal>}
    </div>
  );
}
