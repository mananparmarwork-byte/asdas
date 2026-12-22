import { useMemo, useState } from 'react';
import { Link } from 'wouter';
import { ChevronDown, PiggyBank } from 'lucide-react';
import { CostPanel } from '@/components/CostPanel';
import { ProfitSection } from '@/components/ProfitSection';
import { RangePicker } from '@/components/RangePicker';
import { Badge, Card, CardHeader, EmptyState, Select, Spinner } from '@/components/ui';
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

  if (isLoading) return <Spinner label="Loading P&L" />;

  return (
    <div className="space-y-6">
      <div><h2 className="font-display text-2xl font-semibold text-text">Profit & Loss</h2><p className="mt-1 text-sm text-text-secondary">Booked and completed events. Open a bill to add what you have to pay others.</p></div>
      <Card className="flex flex-wrap items-center gap-3 p-4">
        <RangePicker value={range} onChange={setRange} earliest={span.first} latest={span.last} grouping={false} />
        <Select className="h-10 w-48" value={show} onChange={(e) => setShow(e.target.value as typeof show)} aria-label="Event state"><option value="all">Booked + completed</option><option value="booked">Booked (upcoming)</option><option value="completed">Completed</option></Select>
        <Select className="h-10 w-44" value={order} onChange={(e) => setOrder(e.target.value as typeof order)} aria-label="Sort by event date"><option value="new">Newest first</option><option value="old">Oldest first</option></Select>
      </Card>
      <ProfitSection quotes={rows.map((x) => x.q)} period={period} />
      <Card>
        <CardHeader title="Bills" subtitle={`${rows.length} event${rows.length === 1 ? '' : 's'}`} />
        {rows.length === 0 ? <EmptyState icon={<PiggyBank />} title="No bills" text="No booked events match these filters." /> : (
          <ul className="divide-y divide-border/60">
            {rows.map(({ q, completed }) => {
              const p = quoteProfit(q); const isOpen = open === q.id;
              return (
                <li key={q.id}>
                  <button type="button" onClick={() => setOpen(isOpen ? null : q.id)} aria-expanded={isOpen} className="flex w-full flex-wrap items-center gap-3 px-5 py-3 text-left hover:bg-surface-hover">
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-text">{q.customer.name} · {q.customer.eventType}</span><span className="block text-xs text-text-secondary">{q.reference} · {fmtDate(profitDay(q))}</span></span>
                    <Badge tone={completed ? 'success' : 'info'}>{completed ? 'Completed' : 'Booked'}</Badge>
                    <span className="text-right text-xs text-text-secondary tabular">Revenue {inr(p.revenue)}<br />Costs {inr(p.costs)}</span>
                    <span className={`w-28 text-right text-sm font-semibold tabular ${p.profit < 0 ? 'text-error' : 'text-success'}`}>{inr(p.profit)}{!p.hasCosts && <span className="block text-[10px] font-normal text-text-disabled">no costs yet</span>}</span>
                    <ChevronDown size={16} className={isOpen ? 'rotate-180' : ''} />
                  </button>
                  {isOpen && <div className="space-y-2 bg-input/40 p-4"><Link href={`/admin/quotes/${encodeURIComponent(q.reference)}`} className="text-xs font-semibold text-gold hover:underline">Open full bill</Link><CostPanel quote={q} /></div>}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
