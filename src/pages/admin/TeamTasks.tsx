import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, CardHeader, Input, Select, Spinner, useUi } from '@/components/ui';
import { useBusiness, useSession } from '@/lib/api';
import { QuickTask, RulesEditor } from '@/components/TaskForms';
import { callTeam, check, db, enablePush, hasPhone, label, tel, wa, type Person, type Rule, type Task } from '@/lib/team';
import { useBranchScope } from '@/lib/branch';
import { fmtDate } from '@/lib/format';

export function TeamTasks() {
  const { isAdmin } = useSession();
  const { activeBranches, info, isLoading } = useBranchScope();
  const { toast } = useUi();
  const data = useQuery({ queryKey: ['team-tasks'], retry: false, queryFn: async () => ({
    people: check(await db().from('branch_people').select('*').order('created_at')) as Person[],
    tasks: check(await db().from('branch_tasks').select('*').order('created_at')) as Task[],
  }) });
  if (isLoading || data.isLoading) return <Spinner label="Loading team" />;
  if (data.error) return <p className="text-sm text-error">{data.error.message}</p>;
  const branches = activeBranches.filter((b) => isAdmin || b.id === info.myBranchId);
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <Button variant="outline" onClick={() => void enablePush().then(() => toast('Notifications are on.'), (e: Error) => toast(e.message, 'error'))}>Turn on my notifications</Button>
        <Button variant="outline" onClick={() => void callTeam({ action: 'test' }).then(() => toast('Test sent. It should appear in a few seconds.'), (e: Error) => toast(e.message, 'error'))}>Send test notification</Button>
        <span className="text-text-secondary">Staff sign in here: <a className="break-all underline" href="#/login">{`${window.location.origin}${window.location.pathname}#/login`}</a></span>
      </div>
      {branches.map((b) => <BranchTeam key={b.id} branchId={b.id} name={b.name} others={branches.filter((o) => o.id !== b.id)}
        allPeople={data.data!.people} allTasks={data.data!.tasks} />)}
    </div>
  );
}

function BranchTeam({ branchId, name, others, allPeople, allTasks }: { branchId: string; name: string; others: { id: string; name: string }[]; allPeople: Person[]; allTasks: Task[] }) {
  const { business } = useBusiness();
  const { toast, confirm } = useUi();
  const qc = useQueryClient();
  const run = useMutation({ mutationFn: (job: () => Promise<unknown>) => job(), onSuccess: () => qc.invalidateQueries({ queryKey: ['team-tasks'] }), onError: (e) => toast(e.message, 'error') });
  const people = allPeople.filter((p) => p.branch_id === branchId);
  const tasks = allTasks.filter((t) => t.branch_id === branchId);
  const [person, setPerson] = useState({ role: '', name: '', phone: '', manager: '' });
  const [login, setLogin] = useState({ id: '', email: '', password: '' });
  const [copy, setCopy] = useState({ to: '', names: false, tasks: true });
  const update = (table: 'branch_people' | 'branch_tasks', id: string, change: object) => run.mutate(async () => check(await db().from(table).update(change).eq('id', id)));
  const remove = async (table: 'branch_people' | 'branch_tasks', id: string, what: string) => {
    if (await confirm({ title: `Remove ${what}?`, text: 'This cannot be undone.' })) run.mutate(async () => check(await db().from(table).delete().eq('id', id)));
  };
  const addPerson = () => run.mutate(async () => {
    check(await db().from('branch_people').insert({ branch_id: branchId, role: person.role.trim(), name: person.name.trim(), phone: person.phone.trim(), manager_id: person.manager || null }));
    setPerson({ role: '', name: '', phone: '', manager: person.manager });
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

  const tree = (manager: string | null): ReactNode => people.filter((p) => p.manager_id === manager).map((p) => (
    <li key={p.id} className="mt-2">
      <div className="flex flex-wrap items-center gap-2">
        {field(p, 'role', 'Role')}{field(p, 'name', 'Name')}{field(p, 'phone', 'WhatsApp number')}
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
        <div>
          <ul>{tree(null)}</ul>
          {<div className="mt-3 flex flex-wrap gap-2">
            <Input className="h-10 w-36" placeholder="Designation" list="designations" value={person.role} onChange={(e) => setPerson({ ...person, role: e.target.value })} />
            <datalist id="designations">{['Cook', 'Cleaner', 'Waiter', 'Decorator', 'Electrician', 'Security'].map((r) => <option key={r} value={r} />)}</datalist>
            <Input className="h-10 w-36" placeholder="Name" value={person.name} onChange={(e) => setPerson({ ...person, name: e.target.value })} />
            <Input className="h-10 w-40" placeholder="WhatsApp number" inputMode="tel" value={person.phone} onChange={(e) => setPerson({ ...person, phone: e.target.value })} />
            <Select className="h-10 w-48" aria-label="Reports to" value={person.manager} onChange={(e) => setPerson({ ...person, manager: e.target.value })}><option value="">Reports to branch manager</option>{options}</Select>
            <Button variant="gold" disabled={!person.role.trim() || run.isPending} onClick={addPerson}>Add person</Button>
          </div>}
        </div>

        <div>
          <p className="text-sm font-semibold text-text">Checklist</p>
          <ul className="divide-y divide-border/60">{tasks.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
              <input type="checkbox" className="size-4" aria-label={`Done: ${t.title}`} checked={Boolean(t.done_at)} onChange={(e) => update('branch_tasks', t.id, { done_at: e.target.checked ? new Date().toISOString() : null })} />
              <span className="min-w-0 flex-1"><span className={t.done_at ? 'line-through' : ''}>{t.title}</span><span className="block text-xs text-text-secondary">{[t.event_note, t.done_at && `Done ${fmtDate(t.done_at.slice(0, 10))}`].filter(Boolean).join(' · ')}</span></span>
              <Select className="h-9 w-44" aria-label="Assigned to" value={t.person_id ?? ''} onChange={(e) => update('branch_tasks', t.id, { person_id: e.target.value || null })}><option value="">Unassigned</option>{options}</Select>
              {<button type="button" className="text-xs text-error" onClick={() => void remove('branch_tasks', t.id, t.title)}>Remove</button>}
            </li>
          ))}</ul>
          {<div className="mt-2"><QuickTask branchId={branchId} people={people} onDone={() => void qc.invalidateQueries({ queryKey: ['team-tasks'] })} /></div>}
        </div>

        {<RulesEditor branchId={branchId} people={people} />}

        {others.length > 0 && people.length > 0 && (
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
