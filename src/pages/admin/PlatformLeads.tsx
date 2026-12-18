import { useMemo, useState } from 'react';
import { CalendarClock, Download, Inbox, Loader2, MessageCircle, Phone, Search, StickyNote, Trash2, UserPlus } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Field, Input, Modal, Select, Spinner, Textarea, useUi } from '@/components/ui';
import { useLeadFunnel, useLeadHistory, usePlatformDemos, usePlatformExt, usePlatformLeads } from '@/lib/apiExt';
import { cn, fmtDate, fmtDateTime } from '@/lib/format';
import { whatsappLink } from '@/lib/settings';
import type { DemoRequest, Lead, LeadStatus } from '@/lib/types';

export const LEAD_STATUSES: { id: LeadStatus; label: string; tone: 'gold' | 'info' | 'warning' | 'success' | 'error' | 'neutral' }[] = [
  { id: 'new', label: 'New Request', tone: 'gold' },
  { id: 'contacted', label: 'Contacted', tone: 'info' },
  { id: 'demo_scheduled', label: 'Demo Scheduled', tone: 'warning' },
  { id: 'demo_completed', label: 'Demo Completed', tone: 'info' },
  { id: 'approved', label: 'Approved', tone: 'success' },
  { id: 'rejected', label: 'Rejected', tone: 'error' },
  { id: 'activated', label: 'Activated', tone: 'success' },
];
const STATUS = Object.fromEntries(LEAD_STATUSES.map((s) => [s.id, s])) as Record<LeadStatus, (typeof LEAD_STATUSES)[number]>;
const CLOSED: LeadStatus[] = ['approved', 'rejected', 'activated'];
const isDue = (l: Lead) => Boolean(l.followUpAt) && new Date(l.followUpAt as string).getTime() <= Date.now() && !CLOSED.includes(l.status);

/** ISO -> value for <input type="datetime-local"> (local time) */
const toLocalInput = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

/** CSV cell: quoted, and text that a spreadsheet could run as a formula is made safe. */
const cell = (v: unknown) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
function exportCsv(rows: Lead[]) {
  const head = ['Submitted', 'Status', 'Business', 'Contact person', 'Mobile', 'Email', 'Business type', 'Location', 'City', 'State', 'Assigned to', 'Follow-up', 'Last contact', 'Source', 'Description'];
  const lines = [head, ...rows.map((l) => [l.createdAt, STATUS[l.status]?.label ?? l.status, l.business, l.name, l.phone, l.email, l.businessType, l.location, l.city, l.state, l.assignedTo, l.followUpAt ?? '', l.lastContactAt ?? '', l.source, l.message])];
  const blob = new Blob(['\ufeff' + lines.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `eventora-access-requests-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ------------------------------------------------------------------ one lead --- */
function LeadModal({ lead, onClose, onMake }: { lead: Lead; onClose: () => void; onMake: (l: Lead) => void }) {
  const { toast } = useUi();
  const { setLead, updateLead, addLeadEvent } = usePlatformExt();
  const history = useLeadHistory(lead.id);
  const [entry, setEntry] = useState('');
  const [follow, setFollow] = useState(toLocalInput(lead.followUpAt));
  const [assignee, setAssignee] = useState(lead.assignedTo);
  const err = (e: Error) => toast(e.message, 'error');

  const addEntry = (kind: 'note' | 'call') => {
    if (!entry.trim()) { toast('Write something first.', 'error'); return; }
    addLeadEvent.mutate({ id: lead.id, kind, text: entry.trim() }, { onSuccess: () => { setEntry(''); toast(kind === 'call' ? 'Call recorded' : 'Note added', 'success'); }, onError: err });
  };
  const saveFollow = () => updateLead.mutate({ id: lead.id, patch: { followUpAt: follow ? new Date(follow).toISOString() : null } }, { onSuccess: () => toast('Follow-up saved', 'success'), onError: err });
  const saveAssignee = () => updateLead.mutate({ id: lead.id, patch: { assignedTo: assignee.trim() } }, { onSuccess: () => toast('Assignment saved', 'success'), onError: err });
  const remove = () => { if (window.confirm(`Delete the request from ${lead.business || lead.name}? Its history is deleted too.`)) setLead.mutate({ id: lead.id, status: 'delete' }, { onSuccess: onClose, onError: err }); };

  const details: [string, string][] = [
    ['Business', lead.business], ['Contact person', lead.name], ['Mobile', lead.phone], ['Email', lead.email], ['Business type', lead.businessType],
    ['Location / area', lead.location], ['City', lead.city], ['State', lead.state], ['Submitted', fmtDateTime(lead.createdAt)], ['Source', lead.source === 'demo' ? 'Demo request' : lead.source === 'request_form' ? 'Request form' : 'Earlier request'],
  ];
  return (
    <Modal title={lead.business || lead.name} eyebrow="Access request" onClose={onClose} width="max-w-3xl"
      footer={<div className="flex flex-wrap justify-between gap-2"><Button variant="danger" onClick={remove}><Trash2 size={14} /> Delete</Button><Button variant="gold" onClick={() => onMake(lead)}><UserPlus size={14} /> Create owner login</Button></div>}>
      <div className="grid gap-6 md:grid-cols-2">
        <div className="space-y-5">
          <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-2 text-sm">
            {details.filter(([, v]) => v).map(([k, v]) => <div key={k} className="contents"><dt className="text-text-secondary">{k}</dt><dd className="break-words text-text">{v}</dd></div>)}
          </dl>
          {lead.message && <div><p className="text-xs font-medium text-text-secondary">Description and requirements</p><p className="mt-1 whitespace-pre-line rounded-xl bg-surface-hover p-3 text-sm text-text">{lead.message}</p></div>}
          <div className="flex flex-wrap gap-2">
            {lead.phone && <a href={`tel:${lead.phone}`}><Button size="sm" variant="outline"><Phone size={13} /> Call</Button></a>}
            {lead.phone && <a href={whatsappLink(lead.phone, `Hello ${lead.name}, thank you for your interest in Eventora OS.`)} target="_blank" rel="noreferrer"><Button size="sm" variant="outline"><MessageCircle size={13} /> WhatsApp</Button></a>}
          </div>
        </div>

        <div className="space-y-4">
          <Field label="Status">
            <Select value={lead.status} onChange={(e) => setLead.mutate({ id: lead.id, status: e.target.value as LeadStatus }, { onSuccess: () => toast('Status updated', 'success'), onError: err })}>
              {LEAD_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </Select>
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Follow-up date"><div className="flex gap-2"><Input type="datetime-local" value={follow} onChange={(e) => setFollow(e.target.value)} /><Button size="md" variant="soft" onClick={saveFollow} loading={updateLead.isPending}>Save</Button></div></Field>
            <Field label="Assigned to"><div className="flex gap-2"><Input value={assignee} onChange={(e) => setAssignee(e.target.value)} placeholder="Team member" maxLength={80} /><Button size="md" variant="soft" onClick={saveAssignee} loading={updateLead.isPending}>Save</Button></div></Field>
          </div>
          <Field label="Internal note or call record">
            <Textarea rows={3} value={entry} onChange={(e) => setEntry(e.target.value)} maxLength={2000} placeholder="What was discussed? Next steps?" />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => addEntry('note')} disabled={addLeadEvent.isPending}><StickyNote size={13} /> Add note</Button>
            <Button size="sm" variant="outline" onClick={() => addEntry('call')} disabled={addLeadEvent.isPending}><Phone size={13} /> Record call</Button>
          </div>
        </div>
      </div>

      <div className="mt-6 border-t border-border pt-4">
        <p className="text-sm font-semibold text-text">History</p>
        {history.isLoading ? <Spinner label="Loading history" /> : history.error ? <p className="mt-2 text-xs text-error">{(history.error as Error).message}</p> : (
          <ul className="mt-3 max-h-60 space-y-2.5 overflow-y-auto pr-1">
            {(history.data ?? []).map((h) => (
              <li key={h.id} className="rounded-xl bg-surface-hover px-3.5 py-2.5 text-sm">
                <p className="flex flex-wrap items-center gap-2 text-[11px] text-text-secondary"><Badge tone={h.kind === 'call' ? 'info' : h.kind === 'note' ? 'gold' : 'neutral'}>{h.kind.replace('_', ' ')}</Badge>{fmtDateTime(h.createdAt)} · {h.actor}</p>
                <p className="mt-1 whitespace-pre-line text-text">{h.detail}</p>
              </li>
            ))}
            {(history.data ?? []).length === 0 && <li className="text-xs text-text-secondary">No history yet.</li>}
          </ul>
        )}
      </div>
    </Modal>
  );
}

/* ----------------------------------------------------------------- leads list --- */
function LeadsList({ onMake }: { onMake: (l: Lead) => void }) {
  const leads = usePlatformLeads();
  const funnel = useLeadFunnel();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'all' | 'due' | LeadStatus>('all');
  const [assigned, setAssigned] = useState('all');
  const [sort, setSort] = useState<'new' | 'old' | 'follow' | 'name'>('new');
  const [openId, setOpenId] = useState<string | null>(null);

  const data = leads.data ?? [];
  const people = useMemo(() => [...new Set(data.map((l) => l.assignedTo).filter(Boolean))].sort(), [data]);
  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    const list = data.filter((l) =>
      (status === 'all' || (status === 'due' ? isDue(l) : l.status === status)) &&
      (assigned === 'all' || (assigned === '' ? !l.assignedTo : l.assignedTo === assigned)) &&
      (!t || [l.business, l.name, l.phone, l.email, l.city, l.state, l.location, l.message, l.businessType].some((x) => x.toLowerCase().includes(t))));
    const by: Record<typeof sort, (a: Lead, b: Lead) => number> = {
      new: (a, b) => b.createdAt.localeCompare(a.createdAt),
      old: (a, b) => a.createdAt.localeCompare(b.createdAt),
      follow: (a, b) => (a.followUpAt ?? '9999').localeCompare(b.followUpAt ?? '9999'),
      name: (a, b) => (a.business || a.name).localeCompare(b.business || b.name),
    };
    return [...list].sort(by[sort]);
  }, [data, q, status, assigned, sort]);
  const open = data.find((l) => l.id === openId) ?? null;
  const dueCount = data.filter(isDue).length;
  const f = funnel.data;

  return (
    <>
      {f && f.total > 0 && (
        <div className="grid grid-cols-2 gap-px overflow-hidden border-b border-border bg-border sm:grid-cols-5" aria-label="Conversion funnel">
          {([['Requests', f.total], ['Contacted', f.contacted], ['Reached demo', f.demo], ['Approved', f.approved], ['Activated', f.activated]] as const).map(([k, v], i) => (
            <div key={k} className="bg-surface px-4 py-3"><p className="text-[11px] text-text-secondary">{k}</p><p className="font-display text-xl font-semibold tabular text-text">{v}{i > 0 && f.total > 0 && <span className="ml-1.5 text-[11px] font-normal text-text-disabled">{Math.round((v / f.total) * 100)}%</span>}</p></div>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-end gap-3 border-b border-border p-4">
        <div className="relative min-w-[200px] flex-1"><Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-disabled" /><Input className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search business, name, mobile, city…" aria-label="Search requests" /></div>
        <Select className="w-44" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="Filter by status">
          <option value="all">All statuses</option>
          <option value="due">Follow-up due{dueCount ? ` (${dueCount})` : ''}</option>
          {LEAD_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </Select>
        <Select className="w-40" value={assigned} onChange={(e) => setAssigned(e.target.value)} aria-label="Filter by assignee"><option value="all">Anyone</option><option value="">Unassigned</option>{people.map((p) => <option key={p} value={p}>{p}</option>)}</Select>
        <Select className="w-40" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Sort"><option value="new">Newest first</option><option value="old">Oldest first</option><option value="follow">Follow-up date</option><option value="name">Business name</option></Select>
        <Button variant="outline" onClick={() => exportCsv(rows)} disabled={!rows.length}><Download size={14} /> Export CSV</Button>
      </div>

      {leads.isLoading ? <Spinner label="Loading requests" /> : leads.error ? <p className="p-5 text-sm text-error">{(leads.error as Error).message}</p> : rows.length === 0
        ? <EmptyState icon={<Inbox />} title={data.length ? 'No requests match' : 'No access requests yet'} text={data.length ? 'Try a different search or filter.' : 'Businesses that submit the Request Access form on your website appear here.'} />
        : (
          <ul className="divide-y divide-border/60">
            {rows.map((l) => (
              <li key={l.id}>
                <button type="button" onClick={() => setOpenId(l.id)} className="flex w-full flex-wrap items-center gap-3 px-5 py-4 text-left transition-colors hover:bg-surface-hover/60">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-text">{l.business || l.name}<Badge tone={STATUS[l.status]?.tone}>{STATUS[l.status]?.label ?? l.status}</Badge>{isDue(l) && <Badge tone="error">Follow-up due</Badge>}</p>
                    <p className="mt-0.5 truncate text-xs text-text-secondary">{[l.name, l.phone, [l.city, l.state].filter(Boolean).join(', '), l.businessType].filter(Boolean).join(' · ')}</p>
                  </div>
                  <div className="text-right text-[11px] text-text-secondary">
                    <p>{fmtDate(l.createdAt)}</p>
                    {l.followUpAt && <p className={cn('mt-0.5 inline-flex items-center gap-1', isDue(l) && 'font-semibold text-error')}><CalendarClock size={11} /> {fmtDateTime(l.followUpAt)}</p>}
                    {l.assignedTo && <p className="mt-0.5">→ {l.assignedTo}</p>}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      {open && <LeadModal lead={open} onClose={() => setOpenId(null)} onMake={onMake} />}
    </>
  );
}

/* ------------------------------------------------------------------ demos --- */
const DEMO_TONE = { pending: 'gold', accepted: 'success', rescheduled: 'warning', rejected: 'error', completed: 'neutral' } as const;
const DEMO_LABEL = { pending: 'Waiting', accepted: 'Accepted', rescheduled: 'Rescheduled', rejected: 'Rejected', completed: 'Completed' } as const;
const dayLabel = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const hhmm = (t: string) => { const h = Number(t.slice(0, 2)); return `${h > 12 ? h - 12 : h}:${t.slice(3, 5)} ${h >= 12 ? 'PM' : 'AM'}`; };
const SLOTS = ['10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00'];

function DemoModal({ demo, onClose, onLead }: { demo: DemoRequest; onClose: () => void; onLead: () => void }) {
  const { toast } = useUi();
  const { updateDemo, demoToLead } = usePlatformExt();
  const [date, setDate] = useState(demo.scheduledDate ?? demo.preferredDate);
  const [time, setTime] = useState(demo.scheduledTime ?? demo.preferredTime);
  const [notes, setNotes] = useState(demo.adminNotes);
  const busy = updateDemo.isPending || demoToLead.isPending;
  const act = (status: string, msg: string) => updateDemo.mutate({ id: demo.id, patch: { status, scheduledDate: date, scheduledTime: time, adminNotes: notes } }, { onSuccess: () => { toast(msg, 'success'); onClose(); }, onError: (e) => toast(e.message, 'error') });
  const saveNotes = () => updateDemo.mutate({ id: demo.id, patch: { adminNotes: notes } }, { onSuccess: () => toast('Notes saved', 'success'), onError: (e) => toast(e.message, 'error') });
  const convert = () => demoToLead.mutate(demo.id, { onSuccess: () => { toast('Added to Access requests as Approved', 'success'); onLead(); onClose(); }, onError: (e) => toast(e.message, 'error') });
  const confirmed = demo.status === 'accepted' || demo.status === 'rescheduled';

  return (
    <Modal title={demo.business} eyebrow={`Demo request · ${demo.mode === 'online' ? 'Online' : 'In person'}`} onClose={onClose} width="max-w-2xl"
      footer={<div className="flex flex-wrap justify-between gap-2">
        <Button variant="outline" onClick={convert} disabled={busy || Boolean(demo.leadId)}><UserPlus size={14} /> {demo.leadId ? 'Already an access request' : 'Convert to approved access request'}</Button>
        <div className="flex flex-wrap gap-2">
          {demo.status === 'pending' && <><Button variant="danger" onClick={() => act('rejected', 'Demo rejected')} disabled={busy}>Reject</Button><Button variant="gold" onClick={() => act('accepted', 'Demo accepted')} disabled={busy}>{busy ? <Loader2 size={14} className="animate-spin" /> : null} Accept</Button></>}
          {confirmed && <><Button variant="outline" onClick={() => act('rescheduled', 'Demo rescheduled')} disabled={busy}>Reschedule</Button><Button variant="gold" onClick={() => act('completed', 'Marked completed')} disabled={busy}>Mark completed</Button></>}
          {(demo.status === 'rejected' || demo.status === 'completed') && <Button variant="outline" onClick={() => act('pending', 'Moved back to waiting')} disabled={busy}>Reopen</Button>}
        </div>
      </div>}>
      <div className="space-y-4">
        <p className="flex flex-wrap items-center gap-2 text-sm"><Badge tone={DEMO_TONE[demo.status]}>{DEMO_LABEL[demo.status]}</Badge><span className="text-text-secondary">Requested {fmtDateTime(demo.createdAt)}</span></p>
        <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-2 text-sm">
          {([['Contact person', demo.name], ['Mobile', demo.phone], ['Email', demo.email], ['Business type', demo.businessType], ['Preferred', `${dayLabel(demo.preferredDate)} · ${hhmm(demo.preferredTime)}`]] as [string, string][]).filter(([, v]) => v).map(([k, v]) => <div key={k} className="contents"><dt className="text-text-secondary">{k}</dt><dd className="break-words text-text">{v}</dd></div>)}
        </dl>
        {demo.message && <div><p className="text-xs font-medium text-text-secondary">What they want to see</p><p className="mt-1 whitespace-pre-line rounded-xl bg-surface-hover p-3 text-sm">{demo.message}</p></div>}
        {demo.status !== 'rejected' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={confirmed ? 'Scheduled date' : 'Date to confirm'}><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
            <Field label="Time"><Select value={time} onChange={(e) => setTime(e.target.value)}>{!SLOTS.includes(time) && <option value={time}>{hhmm(time)}</option>}{SLOTS.map((t) => <option key={t} value={t}>{hhmm(t)}</option>)}</Select></Field>
          </div>
        )}
        <Field label="Follow-up notes"><div className="flex gap-2"><Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} /><Button variant="soft" onClick={saveNotes} disabled={busy}>Save</Button></div></Field>
        <div className="flex flex-wrap gap-2">
          <a href={`tel:${demo.phone}`}><Button size="sm" variant="outline"><Phone size={13} /> Call</Button></a>
          <a href={whatsappLink(demo.phone, `Hello ${demo.name}, this is Eventora OS about your demo request.`)} target="_blank" rel="noreferrer"><Button size="sm" variant="outline"><MessageCircle size={13} /> WhatsApp</Button></a>
        </div>
      </div>
    </Modal>
  );
}

function DemosList({ onLead }: { onLead: () => void }) {
  const demos = usePlatformDemos();
  const [filter, setFilter] = useState<'all' | DemoRequest['status']>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const data = demos.data ?? [];
  const rows = data.filter((d) => filter === 'all' || d.status === filter);
  const open = data.find((d) => d.id === openId) ?? null;
  return (
    <>
      <div className="flex flex-wrap gap-1 border-b border-border p-3">
        {(['all', 'pending', 'accepted', 'rescheduled', 'completed', 'rejected'] as const).map((s) => (
          <button key={s} type="button" onClick={() => setFilter(s)} className={cn('rounded-lg px-3 py-1.5 text-xs font-medium transition-colors', filter === s ? 'bg-gold text-text-on-gold' : 'text-text-secondary hover:bg-surface-hover')}>{s === 'all' ? 'All' : DEMO_LABEL[s]}{s === 'pending' && data.filter((d) => d.status === 'pending').length > 0 ? ` (${data.filter((d) => d.status === 'pending').length})` : ''}</button>
        ))}
      </div>
      {demos.isLoading ? <Spinner label="Loading demo requests" /> : demos.error ? <p className="p-5 text-sm text-error">{(demos.error as Error).message}</p> : rows.length === 0
        ? <EmptyState icon={<CalendarClock />} title="No demo requests" text="Visitors who use Book a Demo on your website appear here." />
        : (
          <ul className="divide-y divide-border/60">
            {rows.map((d) => (
              <li key={d.id}>
                <button type="button" onClick={() => setOpenId(d.id)} className="flex w-full flex-wrap items-center gap-3 px-5 py-4 text-left transition-colors hover:bg-surface-hover/60">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-text">{d.business}<Badge tone={DEMO_TONE[d.status]}>{DEMO_LABEL[d.status]}</Badge><Badge>{d.mode === 'online' ? 'Online' : 'In person'}</Badge></p>
                    <p className="mt-0.5 truncate text-xs text-text-secondary">{d.name} · {d.phone}</p>
                  </div>
                  <p className="text-right text-xs text-text-secondary">{d.scheduledDate && d.scheduledTime && d.status !== 'pending' ? <><span className="font-semibold text-text">{dayLabel(d.scheduledDate)}</span><br />{hhmm(d.scheduledTime)}</> : <>Wants {dayLabel(d.preferredDate)}<br />{hhmm(d.preferredTime)}</>}</p>
                </button>
              </li>
            ))}
          </ul>
        )}
      {open && <DemoModal demo={open} onClose={() => setOpenId(null)} onLead={onLead} />}
    </>
  );
}

/** Access requests (leads) and demo requests for the software owner. */
export function LeadsAndDemos({ onMake }: { onMake: (l: Lead) => void }) {
  const [tab, setTab] = useState<'leads' | 'demos'>('leads');
  const demos = usePlatformDemos();
  const waiting = (demos.data ?? []).filter((d) => d.status === 'pending').length;
  return (
    <Card>
      <div className="flex gap-1 border-b border-border p-3">
        <button type="button" onClick={() => setTab('leads')} className={cn('rounded-lg px-3.5 py-2 text-sm font-medium', tab === 'leads' ? 'bg-surface-hover text-text' : 'text-text-secondary hover:text-text')}>Access requests</button>
        <button type="button" onClick={() => setTab('demos')} className={cn('flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium', tab === 'demos' ? 'bg-surface-hover text-text' : 'text-text-secondary hover:text-text')}>Demo requests{waiting > 0 && <span className="grid min-w-5 place-items-center rounded-full bg-gold px-1.5 text-[11px] font-bold text-text-on-gold">{waiting}</span>}</button>
      </div>
      {tab === 'leads' ? <LeadsList onMake={onMake} /> : <DemosList onLead={() => setTab('leads')} />}
    </Card>
  );
}
