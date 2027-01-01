import { Button, Modal } from '@/components/ui';
import { PhotoViewer } from '@/components/TaskPhoto';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { check, db, label, type Person, type Task } from '@/lib/team';

/** Who has checked in and out today, with their photos. */
export function AttendanceToday({ people }: { people: Person[] }) {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const day = today;
  const [past, setPast] = useState(false);
  const shift = useQuery({ queryKey: ['team-shift', day], refetchInterval: 5000, retry: false, queryFn: async () =>
    check(await db().from('attendance').select('person_id, in_at, out_at').eq('day', day)) as { person_id: string; in_at: string; out_at: string | null }[] });
  const [photo, setPhoto] = useState<{ src: string; caption: string } | null>(null);
  const pics = useQuery({ queryKey: ['shift-pics', day], refetchInterval: 5000, retry: false, queryFn: async () => {
    const ids = async (c: string) => (check(await db().from('attendance').select('person_id').eq('day', day).not(c, 'is', null)) as { person_id: string }[]).map((x) => x.person_id);
    return { in: await ids('in_photo'), out: await ids('out_photo') };
  } });
  const view = async (id: string, column: 'in_photo' | 'out_photo') => {
    const { data } = await db().from('attendance').select(column).eq('person_id', id).eq('day', day).maybeSingle();
    const src = (data as Record<string, string | null> | null)?.[column];
    if (src) setPhoto({ src, caption: `${label(people.find((p) => p.id === id)!)} · ${column === 'in_photo' ? 'Check in' : 'Check out'} · ${new Date(day).toLocaleDateString('en-IN')}` });
  };
  const clock = (d: string) => new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  if (!people.length) return null;
  return (
    <>
      <section aria-label="Attendance" className="rounded-2xl border-2 border-info/40 bg-surface-hover p-4">
        <p className="mb-3 text-base font-semibold text-text">🕒 Attendance today <span className="text-xs font-normal text-text-secondary">· {people.filter((p) => shift.data?.some((x) => x.person_id === p.id)).length} of {people.length} checked in</span></p>
        <Button size="sm" className="mb-2" onClick={() => setPast(true)}>Past attendance</Button>
        {past && <PastAttendance people={people} onClose={() => setPast(false)} />}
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


/** Every past day with each person's check in and check out, newest first. */
function PastAttendance({ people, onClose }: { people: Person[]; onClose: () => void }) {
  const q = useQuery({ queryKey: ['attendance-history', people.map((p) => p.id).join()], retry: false, queryFn: async () =>
    check(await db().from('attendance').select('person_id, day, in_at, out_at').in('person_id', people.map((p) => p.id)).order('day', { ascending: false }).limit(500)) as { person_id: string; day: string; in_at: string; out_at: string | null }[] });
  const time = (d: string | null) => d ? new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—';
  const days = [...new Set(q.data?.map((r) => r.day))];
  return (
    <Modal title="Past attendance" onClose={onClose}>
      <div className="max-h-[65vh] space-y-4 overflow-y-auto p-5">
        {q.isLoading && <p className="text-sm text-text-secondary">Loading…</p>}
        {q.error && <p className="text-sm text-error">{q.error.message}</p>}
        {q.data?.length === 0 && <p className="text-sm text-text-secondary">No attendance recorded yet.</p>}
        {days.map((d) => (
          <section key={d}>
            <p className="mb-1 rounded-lg bg-surface-hover px-3 py-1.5 text-xs font-semibold text-text">{new Date(d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</p>
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-text-secondary"><th className="px-3 py-1 font-medium">Name</th><th className="font-medium">Check in</th><th className="font-medium">Check out</th></tr></thead>
              <tbody>{q.data!.filter((r) => r.day === d).map((r) => { const p = people.find((x) => x.id === r.person_id); return (
                <tr key={r.person_id} className="border-t border-border/70"><td className="px-3 py-2">{p ? p.name || p.role : '—'}</td><td className="text-success">{time(r.in_at)}</td><td className={r.out_at ? 'text-success' : 'text-error'}>{r.out_at ? time(r.out_at) : 'Not checked out'}</td></tr>
              ); })}</tbody>
            </table>
          </section>
        ))}
      </div>
    </Modal>
  );
}
