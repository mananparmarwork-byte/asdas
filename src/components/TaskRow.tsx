import { Bell, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { Menu } from '@/components/Menu';
import { ViewPhoto } from '@/components/TaskPhoto';
import { callTeam, type Task } from '@/lib/team';
import { useUi } from '@/components/ui';

export const timeOf = (d: string) => new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

/** Sends the person the same task again as a notification. */
export function useRemind() {
  const { toast } = useUi();
  return (taskId: string) => void callTeam({ action: 'remind', taskId }).then(
    (r) => toast(r.sent ? 'Reminder sent.' : 'They have not turned on notifications yet.', r.sent ? undefined : 'error'),
    (e: Error) => toast(e.message, 'error'));
}

type Props = { title: string; detail: string; task?: Task; hasPhoto: boolean; needsPhoto: boolean; who: string; onToggle?: (done: boolean) => void; onEdit?: () => void; onRemove?: () => void };

/** One line per task: tick, name, who, one status, and the rest behind "⋯". */
export function TaskRow({ title, detail, task, hasPhoto, needsPhoto, who, onToggle, onEdit, onRemove }: Props) {
  const remind = useRemind();
  const done = Boolean(task?.done_at);
  const late = !done && Boolean(task?.due_at && Date.parse(task.due_at) < Date.now());
  const help = !done && Boolean(task?.event_note.startsWith('⚠'));
  const [status, tone] = !task ? ['Not due yet', 'text-text-secondary'] : done ? [`Done ${timeOf(task.done_at!)}`, 'text-success'] : help ? ['Needs help', 'text-error'] : late ? ['Late', 'text-error'] : ['Pending', 'text-gold'];
  return (
    <li className={`my-2 flex items-center gap-3 rounded-xl border-l-4 px-3 py-3 text-sm ${!task ? 'border-l-border bg-surface-hover' : done ? 'border-l-success bg-success/10' : late || help ? 'border-l-error bg-error/10' : 'border-l-info bg-info/10'}`}>
      <input type="checkbox" className="size-4 shrink-0" aria-label={`Done: ${title}`} disabled={!task || !onToggle} checked={done} onChange={(e) => onToggle?.(e.target.checked)} />
      <span className="min-w-0 flex-1">
        <span className={`block break-words ${done ? 'text-text-secondary line-through' : 'text-text'}`}>{title}</span>
        <span className="block text-xs text-text-secondary">{[detail, needsPhoto && !done && !hasPhoto && 'photo needed'].filter(Boolean).join(' · ')}</span>
      </span>
      {task && hasPhoto && <ViewPhoto taskId={task.id} name={who} />}
      <span className={`shrink-0 text-xs font-semibold ${tone}`}>{status}</span>
      <Menu iconOnly variant="ghost" ariaLabel={`Options for ${title}`} icon={<MoreHorizontal size={18} />} items={[
        { label: 'Remind', icon: <Bell size={15} />, onClick: () => task && remind(task.id), hidden: !task || done || !task.person_id },
        { label: 'Edit', icon: <Pencil size={15} />, onClick: onEdit, hidden: !onEdit },
        { label: 'Remove', icon: <Trash2 size={15} />, onClick: onRemove, danger: true, hidden: !onRemove },
      ]} />
    </li>
  );
}
