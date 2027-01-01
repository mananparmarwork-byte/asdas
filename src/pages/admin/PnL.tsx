import { useEffect, useMemo, useState } from 'react';
import { Link } from 'wouter';
import { ChevronRight, PiggyBank, X } from 'lucide-react';
import { CostPanel } from '@/components/CostPanel';
import { ProfitSection } from '@/components/ProfitSection';
import { RangePicker } from '@/components/RangePicker';
import { Badge, Card, EmptyState, Select, Spinner } from '@/components/ui';
import { useQuotes } from '@/lib/api';
import { fmtDate, inr } from '@/lib/format';
import { profitDay, profitQuotes, quoteProfit } from '@/lib/profit';
import { quoteDates } from '@/lib/pricing';
import { eventSpan, inPeriod, resolveRange, type RangeState } from '@/lib/range';
import { todayISO } from '@/lib/format';

export function PnL() {
  const { data: quotes = [], isLoading } = useQuotes();
  const [range, setRange] = useState<RangeState>({ preset: 'all', from: '', to: '', gran: 'auto' });
  const [show, setShow] = useState<'all' | 'booked' | 'completed'>('all');
  const [order, setOrder] = useState<'new' | 'old'>('new');
  const [open, setOpen] = useState<string | null>(null);
  const span = useMemo(() => eventSpan(quotes), [quotes]);
  const period = useMemo(() => resolveRange(range, span.first, span.last), [range, span]);
  const rows = useMemo(() => {
    const today = todayISO();
    const done = (d: string[]) => d.length > 0 && [...d].sort()[d.length - 1] < today;
    return profitQuotes(quotes)
      .filter((q) => inPeriod(profitDay(q), period))
      .map((q) => ({ q, completed: done(quoteDates(q.customer)) }))
      .filter((x) => show === 'all' || x.completed === (show === 'completed'))
      .sort((a, b) => profitDay(a.q).localeCompare(profitDay(b.q)) * (order === 'new' ? -1 : 1));
  }, [quotes, period, show, order]);

  const active = rows.find((x) => x.q.id === open);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null); };
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', esc);
    return () => { document.body.style.overflow = before; window.removeEventListener('keydown', esc); };
  }, [open]);

  if (isLoading) return <Spinner label="Loading P&L" />;

  return (
    <div className="space-y-6">
      <div><h2 className="font-display text-2xl font-semibold text-text">Profit & Loss</h2><p className="mt-1 text-sm text-text-secondary">Profit = money from the event minus what you pay out. Tap a bill below to add its costs.</p></div>
      <Card className="flex flex-wrap items-center gap-3 p-4">
        <RangePicker value={range} onChange={setRange} earliest={span.first} latest={span.last} grouping={false} />
        <Select className="h-10 w-48" value={show} onChange={(e) => setShow(e.target.value as typeof show)} aria-label="Event state"><option value="all">Booked + completed</option><option value="booked">Booked (upcoming)</option><option value="completed">Completed</option></Select>
        <Select className="h-10 w-44" value={order} onChange={(e) => setOrder(e.target.value as typeof order)} aria-label="Sort by event date"><option value="new">Newest first</option><option value="old">Oldest first</option></Select>
      </Card>
      <ProfitSection quotes={rows.map((x) => x.q)} period={period} />
      <section className="space-y-3">
        <h3 className="font-display text-lg font-semibold text-text">Bills <span className="text-sm font-normal text-text-secondary">· {rows.length} event{rows.length === 1 ? '' : 's'}</span></h3>
        {rows.length === 0 ? <Card><EmptyState icon={<PiggyBank />} title="No bills" text="No booked events match these filters." /></Card> : (
          <ul className="space-y-3">
            {rows.map(({ q, completed }) => {
              const p = quoteProfit(q);
              const [day, month, year] = fmtDate(profitDay(q)).split(' ');
              return (
                <li key={q.id}>
                  <button type="button" onClick={() => setOpen(q.id)} aria-haspopup="dialog" className="group block w-full text-left">
                    <Card className={`flex flex-wrap items-center gap-4 border-l-4 p-4 transition group-hover:-translate-y-0.5 group-hover:shadow-lg ${completed ? 'border-l-success' : 'border-l-gold'}`}>
                      <span className="w-14 shrink-0 rounded-lg bg-surface-hover py-2 text-center">
                        <span className="block font-display text-xl font-semibold leading-none text-text">{day}</span>
                        <span className="mt-1 block text-[10px] uppercase text-text-secondary">{month} {year}</span>
                      </span>
                      <span className="min-w-40 flex-1">
                        <span className="block truncate text-base font-semibold text-text">{q.customer.name}</span>
                        <span className="mb-1 block text-xs text-text-secondary">{q.customer.eventType} · {q.reference}</span>
                        <Badge tone={completed ? 'success' : 'info'}>{completed ? 'Completed' : 'Booked'}</Badge>
                      </span>
                      <span className="grid w-full grid-cols-3 gap-4 text-right tabular sm:w-auto sm:min-w-[22rem]">
                        {([['You earn', p.revenue, 'text-text'], ['You pay', p.costs, 'text-text'], [p.profit < 0 ? 'Loss' : 'You keep', p.profit, p.profit < 0 ? 'text-error' : 'text-success']] as const).map(([label, value, tone]) => (
                          <span key={label}><span className="block text-xs text-text-secondary">{label}</span><span className={`block text-sm font-semibold ${tone}`}>{inr(value)}</span></span>
                        ))}
                        {!p.hasCosts && <span className="col-span-3 text-xs text-text-secondary">Costs not added yet</span>}
                      </span>
                      <ChevronRight size={18} className="hidden text-text-secondary sm:block" />
                    </Card>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      {active && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50" onClick={() => setOpen(null)}>
          <div role="dialog" aria-modal="true" aria-label={`Bill ${active.q.reference}`} className="h-full w-full max-w-2xl overflow-y-auto bg-surface shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-border bg-surface px-5 py-4">
              <div className="min-w-0 flex-1">
                <h3 className="truncate font-display text-xl font-semibold text-text">{active.q.customer.name}</h3>
                <p className="text-xs text-text-secondary">{active.q.customer.eventType} · {active.q.reference} · {fmtDate(profitDay(active.q))}</p>
              </div>
              <Link href={`/admin/quotes/${encodeURIComponent(active.q.reference)}`} className="text-sm font-semibold text-gold hover:underline">Open full bill</Link>
              <button type="button" autoFocus onClick={() => setOpen(null)} aria-label="Close" className="rounded-lg p-2 hover:bg-surface-hover"><X size={18} /></button>
            </header>
            <div className="p-4"><CostPanel key={active.q.id} quote={active.q} /></div>
          </div>
        </div>
      )}
    </div>
  );
}
