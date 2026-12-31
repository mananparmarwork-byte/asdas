import { PhotoViewer } from '@/components/TaskPhoto';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { check, db, label, type Person, type Task } from '@/lib/team';

/** Who has checked in and out today, with their photos. */
export function AttendanceToday({ people }: { people: Person[] }) {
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
    <>
      <section aria-label="Attendance" className="rounded-2xl border-2 border-info/40 bg-surface-hover p-4">
        <p className="mb-3 text-base font-semibold text-text">🕒 Attendance today <span className="text-xs font-normal text-text-secondary">· {people.filter((p) => shift.data?.some((x) => x.person_id === p.id)).length} of {people.length} checked in</span></p>
        <ul className="divide-y divide-border">{people.map((p) => { const s = shift.data?.find((x) => x.person_id === p.id); return (
          <li key={p.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
            <span className="min-w-40 flex-1 font-semibold text-text">{label(p)}</span>
            {([['in', 'in_photo', 'Check in', s?.in_at], ['out', 'out_photo', 'Check out', s?.out_at]] as const).map(([k, col, text, at]) => (
              <span key={k} className="flex w-44 items-center gap-2 text-xs">
                <span className={at ? 'text-success' : 'text-text-secondary'}>{text}: <strong>{at ? clock(at) : '—'}</strong></span>
                {pics.data?.[k].includes(p.id) && <button type="button" aria-label={`${text} photo`} className="rounded-full bg-gold px-2 py-1 text-black" onClick={() => void view(p.id, col)}>📷</button>}
              </span>
            ))}
          </li>
        ); })}</ul>
      </section>
      {photo && <PhotoViewer src={photo.src} caption={photo.caption} onClose={() => setPhoto(null)} />}
    </>
  );
}

/** One tile per employee: what is done, waiting and late right now. */
export function TodayBoard({ people, tasks }: { people: Person[]; tasks: Task[] }) {
  if (!people.length) return null;
  return (
      <div>
      <p className="mb-2 text-sm font-semibold text-text">Today’s tasks</p>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{people.map((p) => {
        const mine = tasks.filter((t) => t.person_id === p.id);
        const done = mine.filter((t) => t.done_at).length;
        const late = mine.filter((t) => !t.done_at && t.due_at && Date.parse(t.due_at) < Date.now()).length;
        return (
          <li key={p.id} className={`rounded-xl border border-l-4 border-border p-3 ${late ? 'border-l-error' : mine.length && done === mine.length ? 'border-l-success' : 'border-l-gold'}`}>
            <strong className="block truncate text-sm text-text">{label(p)}</strong>
            <span className="text-xs text-text-secondary">{mine.length ? `${done} done · ${mine.length - done} pending` : 'No tasks today'}</span>
            {mine.some((t) => !t.done_at && t.event_note.startsWith('⚠')) && <span className="block text-xs font-semibold text-error">Needs help</span>}
            {late > 0 && <span className="ml-2 text-xs font-semibold text-error">{late} late</span>}
          </li>
        );
      })}</ul>
      </div>
  );
}
