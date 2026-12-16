import { useMemo, useState } from 'react';
import { Link } from 'wouter';
import { CalendarDays } from 'lucide-react';
import { Card, CardHeader, EmptyState, Spinner } from '@/components/ui';
import { MonthGrid } from '@/components/MonthGrid';
import { StatusBadge } from '@/components/PaymentBadge';
import { useQuotes, useSession } from '@/lib/api';
import { ALL, branchName, useBranchScope } from '@/lib/branch';
import { fmtDate, inr, cn } from '@/lib/format';
import { freeWindows, occupancyEntries, rangesText, timeText, toMinutes } from '@/lib/booking';
import { quoteDates } from '@/lib/pricing';
import type { Quote, TimeRange } from '@/lib/types';

type Entry = { quote: Quote; range: TimeRange; timeKnown: boolean; booked: boolean };

/** One colour per branch, so a combined calendar shows at a glance which branch each booking belongs to. */
const BRANCH_COLORS = ['#3478F6', '#16A36A', '#E9A23B', '#8B5CF6', '#E5484D', '#0EA5A5'];
/** One colour per EVENT, so two events on the same day never look alike. */
const EVENT_COLORS = ['#3478F6', '#16A36A', '#E9A23B', '#8B5CF6', '#E5484D', '#0EA5A5', '#DB2777', '#65A30D', '#EA580C', '#4F46E5'];
const shortTime = (m: number) => { const h = Math.floor(m / 60) % 24, mm = m % 60; return `${h % 12 || 12}${mm ? `:${String(mm).padStart(2, '0')}` : ''} ${h >= 12 ? 'PM' : 'AM'}`; };
const chipTime = (e: { range: TimeRange; timeKnown: boolean }) => (e.timeKnown ? shortTime(toMinutes(e.range.start) ?? 0) : 'All day');
const stripeOf = (c: string) => `repeating-linear-gradient(45deg,${c}66,${c}66 3px,${c}33 3px,${c}33 6px)`;

function DayBar({ list, tall = false, eventColor }: { list: Entry[]; tall?: boolean; eventColor: (reference: string) => string }) {
  return (
    <span className={cn('relative block w-full overflow-hidden rounded-sm bg-input', tall ? 'h-3' : 'h-1.5')} aria-hidden="true">
      {list.map((e) => {
        const from = toMinutes(e.range.start) ?? 0;
        const to = toMinutes(e.range.end) ?? 1440;
        const c = eventColor(e.quote.reference);
        const look = e.booked ? { backgroundColor: c } : { backgroundImage: stripeOf(c), opacity: 0.8 };
        return <i key={`${e.quote.reference}-${e.range.start}`} className="absolute inset-y-0 block" style={{ left: `${(from / 1440) * 100}%`, width: `${Math.max(3, ((to - from) / 1440) * 100)}%`, ...look }} />;
      })}
    </span>
  );
}

export function CalendarPage() {
  const { data: quotes = [], isLoading } = useQuotes();
  const { isAdmin } = useSession();
  const [selected, setSelected] = useState<string | null>(null);
  const [hidden, setHidden] = useState<string[]>([]);
  const { scope, branches, multi } = useBranchScope();
  // branch colours and labels only appear when the owner looks at several branches together
  const combined = multi && scope === ALL;
  const colorOf = (id?: string) => (combined ? BRANCH_COLORS[Math.max(0, branches.findIndex((b) => b.id === id)) % BRANCH_COLORS.length] : null);
  const nameOf = (id?: string) => branchName(branches, id) || 'Branch';
  const toggleBranch = (id: string) => setHidden((h) => (h.includes(id) ? h.filter((x) => x !== id) : [...h, id]));

  // a fixed colour for every bill, in the order the bills were made, so colours do not jump around when you filter
  const colorByRef = useMemo(() => {
    const m = new Map<string, string>();
    [...quotes].filter((q) => q.status !== 'archived').sort((a, b) => a.createdAt.localeCompare(b.createdAt)).forEach((q, i) => m.set(q.reference, EVENT_COLORS[i % EVENT_COLORS.length]));
    return m;
  }, [quotes]);
  const eventColor = (ref: string) => colorByRef.get(ref) ?? EVENT_COLORS[0];

  const byDate = useMemo(() => {
    const map: Record<string, Entry[]> = {};
    quotes.filter((q) => q.status !== 'archived' && !(combined && hidden.includes(q.branchId ?? ''))).forEach((q) => {
      occupancyEntries(quoteDates(q.customer), q.customer.eventSlots).forEach((e) => {
        map[e.date] = [...(map[e.date] ?? []), { quote: q, range: e.range, timeKnown: e.timeKnown, booked: q.status === 'confirmed' }];
      });
    });
    Object.values(map).forEach((l) => l.sort((a, b) => (toMinutes(a.range.start) ?? 0) - (toMinutes(b.range.start) ?? 0)));
    return map;
  }, [quotes, combined, hidden]);

  if (isLoading) return <Spinner label="Loading calendar" />;
  const list = selected ? byDate[selected] ?? [] : [];
  const bookedRanges = list.filter((e) => e.booked).map((e) => e.range);

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
      <Card>
        <CardHeader title="Venue calendar" subtitle="Every event has its own colour, with its time and name. Faded and dashed means not booked yet." />
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 border-b border-border/70 px-5 py-2.5 text-xs text-text-secondary">
          <span className="inline-flex items-center gap-2"><span className="h-3.5 w-7 rounded border-l-[3px] border-gold bg-gold/25" /> Booked</span>
          <span className="inline-flex items-center gap-2"><span className="h-3.5 w-7 rounded border border-dashed border-gold/60 bg-gold/10 opacity-60" /> Not booked yet (enquiry or quotation)</span>
        </div>
        {combined && (
          <div className="flex flex-wrap items-center gap-2 border-b border-border/70 px-5 py-3">
            <span className="text-xs font-medium text-text-secondary">Branches:</span>
            {branches.filter((b) => b.active).map((b) => {
              const off = hidden.includes(b.id);
              const count = quotes.filter((q) => q.branchId === b.id && q.status !== 'archived').length;
              return (
                <button key={b.id} type="button" onClick={() => toggleBranch(b.id)} aria-pressed={!off} className={cn('inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium transition-colors', off ? 'border-border text-text-disabled line-through' : 'border-border bg-surface text-text hover:border-steel-blue')}>
                  <span className="size-2.5 rounded-full" style={{ backgroundColor: colorOf(b.id) ?? undefined, opacity: off ? 0.3 : 1 }} />{b.name}<span className="text-text-disabled">{count}</span>
                </button>
              );
            })}
          </div>
        )}
        <div className="p-4 sm:p-6">
          <MonthGrid renderDay={(iso, today) => {
            const entries = byDate[iso] ?? [];
            const booked = entries.filter((e) => e.booked);
            const active = selected === iso;
            const shown = entries.slice(0, 3);
            return (
              <button type="button" onClick={() => setSelected(iso)} aria-label={`${fmtDate(iso)}: ${entries.length} entries`}
                className={cn('flex h-[92px] w-full flex-col gap-1 overflow-hidden rounded-xl border p-1.5 text-left transition-colors sm:h-[148px] sm:p-2',
                  active ? 'border-gold bg-gold/10' : 'border-border/70 bg-input/40 hover:border-steel-blue hover:bg-surface-hover')}>
                <span className="flex items-center justify-between">
                  <span className={cn('grid size-6 place-items-center rounded-full text-xs font-semibold', today ? 'bg-gold text-text-on-gold' : 'text-text')}>{Number(iso.slice(8))}</span>
                  {entries.length > 0 && <span className="text-[10px] font-semibold text-text-secondary">{entries.length} event{entries.length === 1 ? '' : 's'}</span>}
                </span>
                {entries.length > 0 && (
                  <>
                    {/* phones: little coloured dots (too narrow for names) */}
                    <span className="flex flex-wrap gap-1 sm:hidden">{entries.slice(0, 6).map((e) => <span key={`${e.quote.reference}-${e.range.start}`} className={cn('size-2 rounded-full', !e.booked && 'opacity-50')} style={{ backgroundColor: eventColor(e.quote.reference) }} />)}</span>
                    {/* larger screens: time + name of each event */}
                    <span className="hidden min-h-0 flex-1 flex-col gap-1 sm:flex">
                      {shown.map((e) => {
                        const c = eventColor(e.quote.reference);
                        return (
                          <span key={`${e.quote.reference}-${e.range.start}`} title={`${e.quote.customer.name} · ${e.quote.customer.eventType} · ${e.timeKnown ? timeText(e.range) : 'time not set'}${e.booked ? '' : ' (not booked yet)'}`}
                            className={cn('block truncate rounded px-1.5 py-[3px] text-[10.5px] leading-tight text-text', e.booked ? 'border-l-[3px] font-semibold' : 'border border-dashed opacity-55')}
                            style={e.booked ? { backgroundColor: `${c}30`, borderLeftColor: c } : { backgroundColor: `${c}14`, borderColor: `${c}99` }}>
                            <span className="font-bold" style={{ color: c }}>{chipTime(e)}</span> {e.quote.customer.name || e.quote.customer.eventType}
                          </span>
                        );
                      })}
                      {entries.length > shown.length && <span className="px-1 text-[10px] font-semibold text-text-secondary">+{entries.length - shown.length} more</span>}
                    </span>
                    {combined && <span className="hidden flex-wrap gap-0.5 sm:flex">{Array.from(new Set(entries.map((e) => e.quote.branchId))).slice(0, 3).map((id) => <span key={id} className="max-w-full truncate rounded px-1 text-[9px] font-semibold text-white" style={{ backgroundColor: colorOf(id) ?? undefined }}>{nameOf(id).slice(0, 8)}</span>)}</span>}
                    <DayBar list={entries} eventColor={eventColor} />
                  </>
                )}
              </button>
            );
          }} />
        </div>
      </Card>

      <Card className="h-fit xl:sticky xl:top-24">
        <CardHeader title={selected ? fmtDate(selected, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : 'Pick a date'} subtitle={selected ? `${list.length} entr${list.length === 1 ? 'y' : 'ies'}` : 'Select a day to see its bookings'} />
        {!selected ? <EmptyState icon={<CalendarDays />} title="No date selected" text="Click any day in the calendar." /> : (
          <div className="space-y-4 p-5">
            <div><DayBar list={list} tall eventColor={eventColor} /><div className="mt-1 flex justify-between text-[10px] text-text-disabled"><span>12 AM</span><span>12 PM</span><span>12 AM</span></div></div>
            {combined ? (
              <div className="space-y-1.5 rounded-xl bg-input px-3 py-2.5 text-xs text-text-secondary">
                <p className="font-medium text-text">Free time in each branch</p>
                {branches.filter((b) => b.active && !hidden.includes(b.id)).map((b) => {
                  const r = list.filter((e) => e.booked && e.quote.branchId === b.id).map((e) => e.range);
                  return <p key={b.id} className="flex items-center gap-2"><span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: colorOf(b.id) ?? undefined }} /><span className="font-medium text-text">{b.name}:</span>{r.length === 0 ? <span className="text-success">whole day free</span> : <span className="text-success">{rangesText(freeWindows(r), true) || 'fully booked'}</span>}</p>;
                })}
              </div>
            ) : (
              <p className="rounded-xl bg-input px-3 py-2.5 text-xs text-text-secondary">
                {bookedRanges.length === 0 ? 'Whole day is free for new bookings.' : <>Free: <span className="font-medium text-success">{rangesText(freeWindows(bookedRanges), true) || 'fully booked'}</span></>}
              </p>
            )}
            {list.length === 0 ? <p className="text-sm text-text-secondary">No bookings or enquiries on this day.</p> : (
              <ul className="space-y-2.5">
                {list.map((e) => (
                  <li key={`${e.quote.reference}-${e.range.start}`}>
                    <Link href={`/admin/quotes/${encodeURIComponent(e.quote.reference)}`} className={cn('block rounded-xl border border-l-4 bg-input/50 p-3.5 transition-colors hover:border-gold/60', e.booked ? 'border-border' : 'border-dashed border-border opacity-70')} style={{ borderLeftColor: eventColor(e.quote.reference) }}>
                      {combined && <p className="mb-1 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-semibold text-white" style={{ backgroundColor: colorOf(e.quote.branchId) ?? undefined }}>{nameOf(e.quote.branchId)}</p>}
                      <div className="flex items-start justify-between gap-2"><p className="text-sm font-semibold text-text">{e.quote.customer.name}</p><StatusBadge status={e.quote.status} /></div>
                      <p className="mt-1 text-xs text-text-secondary">{e.quote.customer.eventType} · {e.timeKnown ? timeText(e.range) : 'Time not set (whole day held)'}</p>
                      <p className="mt-1 text-xs text-text-disabled">{e.quote.reference} · {e.quote.customer.guests} guests{isAdmin ? ` · ${inr(e.quote.pricing.grandTotal)}` : ''}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
