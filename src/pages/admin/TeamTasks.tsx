import { NotifyButton } from '@/components/NotifyButton';
import { TaskRow } from '@/components/TaskRow';
import { StaffBoard } from '@/components/StaffBoard';
import { RepeatingTasks, todayKey } from '@/components/RepeatingTasks';
import { AttendanceToday } from '@/components/TeamDay';
import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, CardHeader, Input, Select, Spinner, useUi, Modal } from '@/components/ui';
import { useBusiness, useSession } from '@/lib/api';
import { QuickTask } from '@/components/TaskForms';
import { callTeam, check, db, hasPhone, label, tel, wa, type Person, type Rule, type Task } from '@/lib/team';
import { useBranchScope } from '@/lib/branch';
import { fmtDate } from '@/lib/format';

export function TeamTasks() {
  const [view, setView] = useState<'work' | 'people'>('work');
  const { isAdmin } = useSession();
  const { activeBranches, info, isLoading } = useBranchScope();
  const { toast } = useUi();
  const data = useQuery({ queryKey: ['team-tasks'], refetchInterval: 2000, retry: false, queryFn: async () => ({
    people: check(await db().from('branch_people').select('*').order('created_at')) as Person[],
    tasks: check(await db().from('branch_tasks').select('*').order('created_at')) as Task[],
  }) });
  if (isLoading || data.isLoading) return <Spinner label="Loading team" />;
  if (data.error) return <p className="text-sm text-error">{data.error.message}</p>;
  const branches = activeBranches.filter((b) => isAdmin || b.id === info.myBranchId);
  return (
    <div className="space-y-8">
      <div role="tablist" aria-label="Team and tasks" className="inline-flex gap-1 rounded-2xl border border-border bg-surface p-1">
        {([['work', 'Tasks'], ['people', 'Employees & attendance']] as const).map(([k, text]) => <button key={k} type="button" role="tab" aria-selected={view === k} onClick={() => setView(k)} className={`rounded-xl px-4 py-2 text-sm font-semibold ${view === k ? 'bg-gold text-text-on-gold' : 'text-text-secondary hover:bg-surface-hover'}`}>{text}</button>)}
      </div>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <NotifyButton />
        <Button variant="outline" onClick={() => void callTeam({ action: 'test' }).then(() => toast('Test sent. It should appear in a few seconds.'), (e: Error) => toast(e.message, 'error'))}>Send test notification</Button>
        <span className="text-text-secondary">Staff sign in here: <a className="break-all underline" href="#/login">{`${window.location.origin}${window.location.pathname}#/login`}</a></span>
      </div>
      {branches.map((b) => <BranchTeam view={view} key={b.id} branchId={b.id} name={b.name} others={branches.filter((o) => o.id !== b.id)}
        allPeople={data.data!.people} allTasks={data.data!.tasks} />)}
    </div>
  );
}

function BranchTeam({ view, branchId, name, others, allPeople, allTasks }: { view: 'work' | 'people'; branchId: string; name: string; others: { id: string; name: string }[]; allPeople: Person[]; allTasks: Task[] }) {
  const { business } = useBusiness();
  const { toast, confirm } = useUi();
  const qc = useQueryClient();
  const run = useMutation({ mutationFn: (job: () => Promise<unknown>) => job(), onSuccess: () => qc.invalidateQueries({ queryKey: ['team-tasks'] }), onError: (e) => toast(e.message, 'error') });
  const people = allPeople.filter((p) => p.branch_id === branchId);
  const all = allTasks.filter((t) => t.branch_id === branchId);
  const [person, setPerson] = useState({ role: '', name: '', phone: '', email: '', password: '' });
  const [adding, setAdding] = useState(false);
  const [typing, setTyping] = useState(false);
  const [tab, setTab] = useState<'today' | 'daily' | 'auto'>('today');
  const [editing, setEditing] = useState<{ id: string; title: string; who: string } | null>(null);
  const photos = useQuery({ queryKey: ['photo-ids'], retry: false, refetchInterval: 2000, queryFn: async () => (check(await db().from('task_photos').select('task_id')) as { task_id: string }[]).map((x) => x.task_id) });
  const today = new Date().setHours(0, 0, 0, 0);
  const [login, setLogin] = useState({ id: '', email: '', password: '' });
  const tasks = all.filter((t) => !t.done_at || Date.parse(t.done_at) >= new Date().setHours(0, 0, 0, 0));
  const [copy, setCopy] = useState({ to: '', names: false, tasks: true });
  const update = (table: 'branch_people' | 'branch_tasks', id: string, change: object) => run.mutate(async () => check(await db().from(table).update(change).eq('id', id)));
  const remove = async (table: 'branch_people' | 'branch_tasks', id: string, what: string) => {
    if (await confirm({ title: `Remove ${what}?`, text: 'This cannot be undone.' })) run.mutate(async () => check(await db().from(table).delete().eq('id', id)));
  };
  const addPerson = () => run.mutate(async () => {
    const row = check(await db().from('branch_people').insert({ branch_id: branchId, role: person.role.trim(), name: person.name.trim(), phone: person.phone.trim() }).select('id').single()) as { id: string };
    try {
      await callTeam({ action: 'login', personId: row.id, email: person.email.trim(), password: person.password });
    } catch (e) {
      await db().from('branch_people').delete().eq('id', row.id); // no half-added employee
      throw e;
    }
    toast(`${person.name} added. They sign in with ${person.email}.`);
    setPerson({ role: '', name: '', phone: '', email: '', password: '' });
    setAdding(false);
  });
  const saveLogin = () => run.mutate(async () => {
    await callTeam({ action: 'login', personId: login.id, email: login.email, password: login.password });
    toast('Login saved. They sign in on the normal login page.');
    setLogin({ id: '', email: '', password: '' });
  });

  /** WhatsApp message to one person: each open task carries a ready-typed "completed" message to their manager. */
  const send = (p: Person) => {
    const boss = people.find((x) => x.id === p.manager_id);
    const to = boss && hasPhone(boss.phone) ? boss.phone : business.phone;
    const list = tasks.filter((t) => t.person_id === p.id && !t.done_at).map((t, i) => {
      const note = t.event_note ? ` (${t.event_note})` : '';
      return `${i + 1}. ${t.title}${note}\nWhen done, open this, attach a photo and send:\n${wa(to, `Task "${t.title}"${note} is completed. - ${p.name || p.role}, ${name}`)}`;
    });
    return wa(p.phone, `Hello ${p.name || p.role}, your tasks:\n\n${list.join('\n\n')}`);
  };

  /** Copies roles and the reporting structure (and optionally names and task list) into another branch. */
  const copyTo = () => run.mutate(async () => {
    if (allPeople.some((p) => p.branch_id === copy.to) && !(await confirm({ title: 'That branch already has a team', text: 'The copied roles will be added next to the existing ones.' }))) return;
    const ids = new Map(people.map((p) => [p.id, crypto.randomUUID()]));
    check(await db().from('branch_people').insert(people.map((p) => ({ id: ids.get(p.id), branch_id: copy.to, role: p.role, name: copy.names ? p.name : '', phone: copy.names ? p.phone : '', manager_id: p.manager_id ? ids.get(p.manager_id) : null, can_manage: Boolean(p.can_manage) }))));
    if (copy.tasks && tasks.length) check(await db().from('branch_tasks').insert(tasks.map((t) => ({ branch_id: copy.to, title: t.title, person_id: t.person_id ? ids.get(t.person_id) : null }))));
    if (copy.tasks) {
      const rules = check(await db().from('task_rules').select('*').eq('branch_id', branchId)) as Rule[];
      if (rules.length) check(await db().from('task_rules').insert(rules.map((r) => ({ branch_id: copy.to, person_id: ids.get(r.person_id), title: r.title, anchor: r.anchor, minutes: r.minutes, daily_time: r.daily_time, notice: r.notice }))));
    }
    toast('Team copied.');
  });

  const field = (p: Person, key: 'role' | 'name' | 'phone', hint: string) => <Input key={`${p.id}-${p[key]}`} className="h-9 min-w-0 flex-1" defaultValue={p[key]} placeholder={hint} aria-label={hint} onBlur={(e) => { const v = e.target.value.trim(); if (v !== p[key] && (v || key !== 'role')) update('branch_people', p.id, { [key]: v }); }} />

  const tree = (manager: string | null): ReactNode => people.filter((p) => p.manager_id === manager && !p.can_manage).map((p) => (
    <li key={p.id} className="mt-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-48 flex-1">
          <strong className="block text-text">{p.name || 'No name'} <span className="text-xs font-semibold text-gold">{p.role}</span></strong>
          <span className="block break-all text-xs text-text-secondary">{p.email ?? (p.user_id ? 'Login created' : 'No login yet')}{p.phone ? ` · ${p.phone}` : ''}</span>
        </span>
        {p.user_id && <Button size="sm" variant="gold" onClick={() => void callTeam({ action: 'ring', personId: p.id }).then(() => toast(`Ringing ${p.name}`), (e: Error) => toast(e.message, 'error'))}>Ring</Button>}
        {hasPhone(p.phone) && <a className="rounded-lg border border-border px-3 py-1.5 text-sm font-semibold" href={tel(p.phone)}>Call</a>}
        {<button type="button" className="text-xs font-semibold text-gold" onClick={() => setLogin({ id: p.id, email: '', password: '' })}>{p.user_id ? 'Reset password' : 'Create login'}</button>}
        {hasPhone(p.phone) && tasks.some((t) => t.person_id === p.id && !t.done_at) && <a className="text-sm font-semibold text-gold" href={send(p)} target="_blank" rel="noreferrer">Send tasks</a>}
        {<button type="button" className="text-xs text-error" onClick={() => void remove('branch_people', p.id, label(p))}>Remove</button>}
      </div>
      {login.id === p.id && (
        <div className="mt-2 flex flex-wrap gap-2">
          {!p.user_id && <Input type="email" className="h-9 w-52" placeholder="Their email" value={login.email} onChange={(e) => setLogin({ ...login, email: e.target.value })} />}
          <Input className="h-9 w-52" placeholder="Password (10+, letter and number)" value={login.password} onChange={(e) => setLogin({ ...login, password: e.target.value })} />
          <Button size="sm" variant="gold" disabled={run.isPending} onClick={saveLogin}>Save login</Button>
        </div>
      )}
      <ul className="ml-3 border-l-2 border-gold/40 pl-3">{tree(p.id)}</ul>
    </li>
  ));
  const options = people.map((p) => <option key={p.id} value={p.id}>{label(p)}</option>);

  return (
    <Card>
      <CardHeader title={name} subtitle={`${people.length} in team · ${tasks.filter((t) => !t.done_at).length} open tasks`} />
      <div className="space-y-6 p-5">
        {view === 'work' && <StaffBoard people={people.filter((p) => !p.can_manage)} tasks={tasks} photoIds={photos.data ?? []} />}
        {view === 'people' && <AttendanceToday people={people.filter((p) => !p.can_manage)} />}
        {view === 'people' && <div>
          <p className="mb-2 text-sm font-semibold text-text">Employees</p>
          <ul className="divide-y divide-border">{tree(null)}</ul>
          <Button className="mt-3" variant="outline" onClick={() => setAdding(true)}>+ Add employee</Button>
          {adding && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"><div role="dialog" aria-label="Add employee" className="grid max-h-full w-full max-w-lg gap-3 overflow-y-auto rounded-2xl bg-surface p-6 shadow-2xl sm:grid-cols-2">
            <p className="font-display text-lg font-semibold text-text sm:col-span-2">Add employee to {name}</p>
            {([['name', 'Full name', 'text'], ['role', 'Designation / work', 'text'], ['email', 'Login email', 'email'], ['password', 'Password (10+, letter and number)', 'text'], ['phone', 'Phone (optional)', 'tel']] as const).map(([k, text, type]) => (
              <label key={k} className="text-xs font-semibold text-text-secondary">{text}<Input type={type} className="mt-1 h-10 w-full" value={person[k]} onChange={(e) => setPerson({ ...person, [k]: e.target.value })} /></label>
            ))}
            <Button className="self-end" variant="gold" disabled={!person.name.trim() || !person.role.trim() || !person.email.trim() || person.password.length < 10 || run.isPending} onClick={addPerson}>Save employee</Button>
            <Button className="self-end" variant="outline" onClick={() => setAdding(false)}>← Back</Button>
          </div></div>}
        </div>}

        {view === 'work' && <div>
          <div role="tablist" aria-label="Task lists" className="mb-1 flex gap-5 border-b border-border">
            {([['today', 'Today'], ['daily', 'Every day'], ['auto', 'Automatic']] as const).map(([k, text]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`border-b-2 py-2 text-sm font-semibold ${tab === k ? 'border-gold text-text' : 'border-transparent text-text-secondary'}`}>{text}</button>)}
          </div>
          {tab === 'today' && (() => {
            const mine = tasks.filter((t) => !t.rule_id && !t.auto_key?.endsWith(todayKey()));
            const row = (t: Task) => { const p = people.find((x) => x.id === t.person_id); return (
              <TaskRow key={t.id} title={t.title} detail={[p ? label(p) : 'Unassigned', t.event_note].filter(Boolean).join(' · ')} task={t} needsPhoto={Boolean(t.needs_photo)} hasPhoto={Boolean(photos.data?.includes(t.id))} who={p?.name || ''}
                onToggle={(done) => update('branch_tasks', t.id, { done_at: done ? new Date().toISOString() : null })} onEdit={() => setEditing({ id: t.id, title: t.title, who: t.person_id ?? '' })} onRemove={() => void remove('branch_tasks', t.id, t.title)} />
            ); };
            const done = mine.filter((t) => t.done_at);
            return <>
              {!mine.some((t) => !t.done_at) && <p className="py-3 text-sm text-text-secondary">Nothing pending.</p>}
              <ul>{mine.filter((t) => !t.done_at).map(row)}</ul>
              {done.length > 0 && <details className="border-t border-border/70 py-3"><summary className="cursor-pointer text-sm font-semibold text-text-secondary">Completed ({done.length})</summary><ul>{done.map(row)}</ul></details>}
            </>;
          })()}
          {typing && <Modal title="New task" onClose={() => setTyping(false)}><div className="p-5"><QuickTask branchId={branchId} people={people} onDone={() => { setTyping(false); void qc.invalidateQueries({ queryKey: ['team-tasks'] }); }} /></div></Modal>}
          {editing && <Modal title="Edit task" onClose={() => setEditing(null)}><form className="flex flex-wrap gap-3 p-5" onSubmit={(e) => { e.preventDefault(); if (editing.title.trim()) { update('branch_tasks', editing.id, { title: editing.title.trim(), person_id: editing.who || null }); setEditing(null); } }}>
            <Input className="h-10 flex-1" aria-label="Task" value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} /><Select className="h-10 w-44" aria-label="Assigned to" value={editing.who} onChange={(e) => setEditing({ ...editing, who: e.target.value })}><option value="">Unassigned</option>{options}</Select><Button variant="gold" type="submit">Save</Button></form></Modal>}

        <RepeatingTasks show={tab} branchId={branchId} people={people.filter((p) => !p.can_manage)} tasks={tasks} photoIds={photos.data ?? []} onNewTask={() => setTyping(true)} onToggle={(id, done) => update('branch_tasks', id, { done_at: done ? new Date().toISOString() : null })} />
        </div>}

        {view === 'people' && others.length > 0 && people.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 border-t border-border/60 pt-4 text-sm">
            <span className="font-semibold">Copy this team to</span>
            <Select className="h-10 w-48" aria-label="Copy to branch" value={copy.to} onChange={(e) => setCopy({ ...copy, to: e.target.value })}><option value="">Choose branch</option>{others.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</Select>
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={copy.names} onChange={(e) => setCopy({ ...copy, names: e.target.checked })} /> Names and numbers too</label>
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={copy.tasks} onChange={(e) => setCopy({ ...copy, tasks: e.target.checked })} /> Task list too</label>
            <Button variant="outline" disabled={!copy.to || run.isPending} onClick={copyTo}>Copy</Button>
          </div>
        )}
      </div>
    </Card>
  );
}
