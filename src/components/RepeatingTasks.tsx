import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { PersonOptions } from '@/components/TaskForms';
import { TaskRow } from '@/components/TaskRow';
import { TimePicker } from '@/components/TimePicker';
import { Button, Input, Modal, Select, useUi } from '@/components/ui';
import { check, db, label, type Person, type Rule, type Task } from '@/lib/team';

/** Today in India, the same date the database puts in a daily task's key. */
export const todayKey = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

type Daily = { id: string; person_id: string; title: string; at_time: string; needs_photo?: boolean };
const ANCHORS: Record<string, string> = { before_start: 'before event starts', before_end: 'before event ends', after_end: 'after event ends', daily: 'every day' };
const span = (m: number) => (m % 60 ? `${m} min` : `${m / 60} hr`);
const clock = (t: string) => new Date(`2000-01-01T${t}`).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
const NEW_DAILY = { id: '', title: '', who: '', at: '09:00', photo: false };
const NEW_RULE = { id: '', title: '', who: '', anchor: 'before_start', mins: '120', time: '10:00', notice: '1' };

type Props = { branchId: string; people: Person[]; tasks: Task[]; photoIds: string[]; onNewTask?: () => void; onToggle?: (taskId: string, done: boolean) => void; rulesOnly?: boolean; show?: 'today' | 'daily' | 'auto' };

/** Daily and automatic tasks with today's status, plus the one row of "add" buttons. */
export function RepeatingTasks({ branchId, people, tasks, photoIds, onNewTask, onToggle, rulesOnly, show = 'auto' }: Props) {
  const { toast, confirm } = useUi();
  const [daily, setDaily] = useState<typeof NEW_DAILY | null>(null);
  const [rule, setRule] = useState<typeof NEW_RULE | null>(null);
  const dailies = useQuery({ queryKey: ['daily', branchId], enabled: !rulesOnly, retry: false, refetchInterval: 5000, queryFn: async () => check(await db().from('daily_tasks').select('*').eq('branch_id', branchId).order('at_time')) as Daily[] });
  const rules = useQuery({ queryKey: ['task-rules', branchId], retry: false, queryFn: async () => check(await db().from('task_rules').select('*').eq('branch_id', branchId)) as Rule[] });
  const act = async (job: () => Promise<unknown>) => { try { await job(); await Promise.all([dailies.refetch(), rules.refetch()]); } catch (e) { toast((e as Error).message, 'error'); } };
  const remove = async (table: 'daily_tasks' | 'task_rules', id: string, title: string) => {
    if (await confirm({ title: `Remove ${title}?`, text: 'It will stop repeating.' })) await act(async () => check(await db().from(table).delete().eq('id', id)));
  };
  const who = (id: string) => { const p = people.find((x) => x.id === id); return p ? label(p) : 'Unassigned'; };

  const row = (key: string, title: string, detail: string, task: Task | undefined, needsPhoto: boolean, onEdit: () => void, onRemove: () => void) => (
    <TaskRow key={key} title={title} detail={detail} task={task} needsPhoto={needsPhoto} hasPhoto={Boolean(task && photoIds.includes(task.id))} who={who(task?.person_id ?? '')}
      onToggle={task && onToggle ? (done) => onToggle(task.id, done) : undefined} onEdit={onEdit} onRemove={onRemove} />
  );

  const saveDaily = (f: typeof NEW_DAILY) => act(async () => {
    const data = { person_id: f.who, title: f.title.trim(), at_time: f.at, needs_photo: f.photo };
    check(await (f.id ? db().from('daily_tasks').update(data).eq('id', f.id) : db().from('daily_tasks').insert({ ...data, branch_id: branchId })));
    setDaily(null);
  });
  const saveRule = (f: typeof NEW_RULE) => act(async () => {
    const data = { person_id: f.who, title: f.title.trim(), anchor: f.anchor, minutes: f.anchor === 'daily' ? 0 : Math.round(Number(f.mins)), daily_time: f.time, notice: Math.round(Number(f.notice) * 60) };
    check(await (f.id ? db().from('task_rules').update(data).eq('id', f.id) : db().from('task_rules').insert({ ...data, branch_id: branchId })));
    setRule(null);
  });

  return (
    <>
      <div>
        {show === 'daily' && <div>
          {dailies.error && <p className="text-sm text-error">{dailies.error.message}</p>}
          {dailies.data?.length === 0 && <p className="text-sm text-text-secondary">No daily tasks yet.</p>}
          <ul>{dailies.data?.map((d) => row(d.id, d.title, `${who(d.person_id)} · by ${clock(d.at_time)}`, tasks.find((t) => t.auto_key === `daily:${d.id}:${todayKey()}`), Boolean(d.needs_photo),
            () => setDaily({ id: d.id, title: d.title, who: d.person_id, at: d.at_time.slice(0, 5), photo: Boolean(d.needs_photo) }), () => void remove('daily_tasks', d.id, d.title)))}</ul>
        </div>}
        {show === 'auto' && <div>
          {rules.error && <p className="text-sm text-error">{rules.error.message}</p>}
          {rules.data?.length === 0 && <p className="text-sm text-text-secondary">No automatic tasks yet.</p>}
          <ul>{rules.data?.flatMap((r) => {
            const made = tasks.filter((t) => t.rule_id === r.id);
            const when = r.anchor === 'daily' ? `daily by ${clock(r.daily_time)}` : `${span(r.minutes)} ${ANCHORS[r.anchor]}`;
            return (made.length ? made : [undefined]).map((t) => row(t?.id ?? r.id, r.title, [who(r.person_id), when, t?.event_note].filter(Boolean).join(' · '), t, false,
              () => setRule({ id: r.id, title: r.title, who: r.person_id ?? '', anchor: r.anchor, mins: String(r.minutes), time: r.daily_time.slice(0, 5), notice: String(r.notice / 60) }), () => void remove('task_rules', r.id, r.title)));
          })}</ul>
        </div>}
      </div>

      <div className="sticky bottom-0 z-20 flex flex-wrap justify-end gap-3 border-t border-border/60 bg-surface py-3">
        {!rulesOnly && <Button variant="outline" onClick={() => setDaily(NEW_DAILY)}>+ Daily task</Button>}
        <Button variant="outline" onClick={() => setRule(NEW_RULE)}>+ Automatic task</Button>
        {onNewTask && <Button variant="gold" onClick={onNewTask}>+ New task</Button>}
      </div>

      {daily && <Modal title={daily.id ? 'Edit daily task' : 'New daily task'} onClose={() => setDaily(null)}><div className="flex flex-wrap items-center gap-3 p-5">
        <Input className="h-10 min-w-48 flex-1" placeholder="e.g. Clean the lawn" value={daily.title} onChange={(e) => setDaily({ ...daily, title: e.target.value })} />
        <Select className="h-10 w-44" aria-label="Assign to" value={daily.who} onChange={(e) => setDaily({ ...daily, who: e.target.value })}><option value="">Assign to…</option><PersonOptions people={people} /></Select>
        <div className="w-36"><TimePicker label="Done by" value={daily.at} fallback="09:00" onChange={(at) => setDaily((x) => x && { ...x, at })} /></div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4" checked={daily.photo} onChange={(e) => setDaily({ ...daily, photo: e.target.checked })} />Photo required</label>
        <Button variant="gold" disabled={!daily.title.trim() || !daily.who || !daily.at} onClick={() => void saveDaily(daily)}>Save</Button>
      </div></Modal>}

      {rule && <Modal title={rule.id ? 'Edit automatic task' : 'New automatic task'} onClose={() => setRule(null)}><div className="flex flex-wrap items-center gap-3 p-5">
        <Input className="h-10 min-w-40 flex-1" placeholder="Task, e.g. Lawn cleaning" value={rule.title} onChange={(e) => setRule({ ...rule, title: e.target.value })} />
        <Select className="h-10 w-40" aria-label="Assign to" value={rule.who} onChange={(e) => setRule({ ...rule, who: e.target.value })}><option value="">Assign to…</option><PersonOptions people={people} /></Select>
        {rule.anchor === 'daily'
          ? <div className="w-36"><TimePicker label="Done by" value={rule.time} fallback="10:00" onChange={(time) => setRule((x) => x && { ...x, time })} /></div>
          : <label className="flex items-center gap-1 text-sm">Done <Input type="number" min={0} step={5} className="h-10 w-20" value={rule.mins} onChange={(e) => setRule({ ...rule, mins: e.target.value })} /> min</label>}
        <Select className="h-10 w-48" aria-label="Timing" value={rule.anchor} onChange={(e) => setRule({ ...rule, anchor: e.target.value })}>{Object.entries(ANCHORS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        <label className="flex items-center gap-1 text-sm">Notify <Input type="number" min={0} step={0.5} className="h-10 w-20" value={rule.notice} onChange={(e) => setRule({ ...rule, notice: e.target.value })} /> hr ahead</label>
        <Button variant="gold" disabled={!rule.title.trim() || !rule.who} onClick={() => void saveRule(rule)}>Save</Button>
      </div></Modal>}
    </>
  );
}
