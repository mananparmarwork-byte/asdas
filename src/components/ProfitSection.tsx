import { useMemo } from 'react';
import { Link } from 'wouter';
import { AlertTriangle, ArrowUpRight  } from 'lucide-react';
import { Badge, Card, CardHeader } from './ui';
import { quotePaymentState } from '@/lib/pricing';
import { cn, fmtDate, inr, inrCompact } from '@/lib/format';
import { LOW_MARGIN, marginText, profitSeries, profitSummary } from '@/lib/profit';
import type { Resolved } from '@/lib/range';
import type { Quote } from '@/lib/types';

/** Revenue and cost bars per period, with the profit as a line (can go below zero). */
function ProfitChart({ labels, data }: { labels: string[]; data: { revenue: number; costs: number; profit: number }[] }) {
  const W = 640, H = 240, pl = 46, pb = 30, pt = 12, pr = 10;
  const hi = Math.max(1, ...data.map((d) => Math.max(d.revenue, d.costs, d.profit)));
  const lo = Math.min(0, ...data.map((d) => d.profit));
  const span = hi - lo;
  const n = data.length;
  const y = (v: number) => pt + ((hi - v) / span) * (H - pt - pb);
  const x = (i: number) => pl + ((i + 0.5) / n) * (W - pl - pr);
  const bw = Math.max(3, Math.min(22, ((W - pl - pr) / n) * 0.34));
  const every = Math.max(1, Math.ceil(n / 8));
  const ticks = lo < 0 ? [lo, 0, hi / 2, hi] : [0, hi / 2, hi];
  const line = data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(d.profit).toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-60 w-full" role="img" aria-label="Revenue, costs and profit over time">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pl} x2={W - pr} y1={y(t)} y2={y(t)} stroke={t === 0 ? '#CBD5E3' : '#E5EAF1'} strokeDasharray={t === 0 ? undefined : '3 5'} />
          <text x={pl - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#64748B">{inrCompact(t).replace('₹', '')}</text>
        </g>
      ))}
      {data.map((d, i) => (
        <g key={i}>
          <rect x={x(i) - bw - 1} y={y(d.revenue)} width={bw} height={Math.max(d.revenue > 0 ? 2 : 0, y(0) - y(d.revenue))} rx="3" fill="#3478F6" opacity=".9"><title>{`${labels[i]} · revenue ${inr(d.revenue)}`}</title></rect>
          <rect x={x(i) + 1} y={y(d.costs)} width={bw} height={Math.max(d.costs > 0 ? 2 : 0, y(0) - y(d.costs))} rx="3" fill="#E9A23B" opacity=".95"><title>{`${labels[i]} · costs ${inr(d.costs)}`}</title></rect>
          {i % every === 0 && <text x={x(i)} y={H - 9} textAnchor="middle" fontSize="11" fill="#64748B">{labels[i]}</text>}
        </g>
      ))}
      {n > 1 && <path d={line} fill="none" stroke="#16A36A" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />}
      {data.map((d, i) => <circle key={i} cx={x(i)} cy={y(d.profit)} r="3.5" fill="#fff" stroke={d.profit < 0 ? '#DC4545' : '#16A36A'} strokeWidth="2"><title>{`${labels[i]} · profit ${inr(d.profit)}`}</title></circle>)}
    </svg>
  );
}

/** Owner-only profit dashboard for the chosen period. Booked events only; GST is not counted as income. */
export function ProfitSection({ quotes, period }: { quotes: Quote[]; period: Resolved }) {
  const sum = useMemo(() => profitSummary(quotes, period), [quotes, period]);
  const series = useMemo(() => profitSeries(quotes, period), [quotes, period]);
  const best = useMemo(() => [...sum.rows].sort((a, b) => b.profit - a.profit).slice(0, 6), [sum]);
  const loss = sum.profit < 0;
  const due = sum.rows.reduce((a, r) => a + quotePaymentState(r.quote.pricing).balance, 0);

  return (
    <section className="space-y-4" aria-label="Profit">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="font-display text-xl font-semibold text-text">Profit</h3>
          <p className="text-xs text-text-secondary">Booked events in {period.label}, counted on the event date · GST is not counted as income · only you can see this</p>
        </div>
      </div>

      {sum.missing.length > 0 && (
        <div className="flex items-start gap-3 rounded-2xl border border-warning/40 bg-warning-bg px-4 py-3 text-sm text-text">
          <AlertTriangle size={17} className="mt-0.5 shrink-0 text-warning" />
          <p><strong>{sum.missing.length} of {sum.events}</strong> booked event{sum.events === 1 ? ' has' : 's have'} no costs added, so the profit below is too high.{' '}
            {sum.missing.slice(0, 3).map((q, i) => <span key={q.id}>{i > 0 && ', '}<Link href={`/admin/quotes/${encodeURIComponent(q.reference)}`} className="font-semibold text-gold hover:underline">{q.reference}</Link></span>)}
            {sum.missing.length > 3 && ` and ${sum.missing.length - 3} more`} — open the bill and add the costs.</p>
        </div>
      )}

      <Card className="p-5">
        <div className="grid items-center gap-3 sm:grid-cols-[1fr_auto_1fr_auto_1fr]">
          {([['Money from events', sum.revenue, `${sum.events} booked event${sum.events === 1 ? '' : 's'}, without GST`, 'bg-info/10 text-text'], ['−'], ['Money you pay out', sum.costs, 'Food, staff, decoration and other costs', 'bg-warning-bg text-text'], ['='], [loss ? 'Your loss' : 'Your profit', Math.abs(sum.profit), sum.missing.length ? 'Some costs are still missing' : 'What you keep', loss ? 'bg-error-bg text-error' : 'bg-success-bg text-success']] as const).map((x) => x.length === 1
            ? <span key={x[0]} className="text-center text-2xl font-semibold text-text-secondary">{x[0]}</span>
            : <div key={x[0]} className={cn('rounded-xl p-4', x[3])}><p className="text-xs text-text-secondary">{x[0]}</p><p className="mt-1 text-2xl font-semibold tabular">{inr(x[1])}</p><p className="mt-1 text-[11px] text-text-secondary">{x[2]}</p></div>)}
        </div>
        {sum.revenue > 0 && <p className={cn('mt-4 text-sm font-medium', sum.margin < LOW_MARGIN ? 'text-error' : 'text-text')}>{loss ? `For every ₹100 you earn, you lose ₹${Math.abs(Math.round(sum.margin))}.` : `For every ₹100 you earn, you keep ₹${Math.round(sum.margin)}.`}</p>}
        <p className="mt-2 border-t border-border/70 pt-3 text-sm text-text-secondary">Received from customers so far: <strong className="text-text">{inr(sum.received)}</strong> · Still to collect: <strong className={due > 0 ? 'text-error' : 'text-text'}>{inr(due)}</strong> <span className="text-xs">(both include GST)</span></p>
      </Card>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Earned, paid out and profit" subtitle={`${period.label} · by ${period.gran}`}
            action={<span className="flex flex-wrap items-center gap-3 text-[11px] text-text-secondary"><span className="inline-flex items-center gap-1"><i className="size-2.5 rounded-sm bg-[#3478F6]" />Revenue</span><span className="inline-flex items-center gap-1"><i className="size-2.5 rounded-sm bg-[#E9A23B]" />Costs</span><span className="inline-flex items-center gap-1"><i className="h-0.5 w-3.5 rounded bg-[#16A36A]" />Profit</span></span>} />
          <div className="px-3 py-4 sm:px-5"><ProfitChart labels={period.buckets.map((b) => b.label)} data={series} /></div>
        </Card>

        <Card>
          <CardHeader title="Where your money goes" subtitle="What you pay out, by type" />
          {sum.byCategory.length === 0 ? <p className="px-5 py-10 text-center text-sm text-text-secondary">No costs added in this period yet.</p> : (
            <div className="space-y-4 p-5">
              <div className="flex h-3 overflow-hidden rounded-full bg-input" role="img" aria-label="Cost split">
                {sum.byCategory.map((c) => <span key={c.id} style={{ width: `${(c.amount / sum.costs) * 100}%`, background: c.color }} title={`${c.label}: ${inr(c.amount)}`} />)}
              </div>
              <ul className="space-y-2.5">
                {sum.byCategory.map((c) => (
                  <li key={c.id} className="flex items-center gap-2.5 text-sm">
                    <span className="size-2.5 shrink-0 rounded-full" style={{ background: c.color }} />
                    <span className="min-w-0 flex-1 truncate text-text">{c.label}</span>
                    <span className="text-xs text-text-secondary tabular">{Math.round((c.amount / sum.costs) * 100)}%</span>
                    <span className="w-20 text-right font-semibold tabular text-text">{inrCompact(c.amount)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      </div>

      <Card>
        <CardHeader title="Profit by event type" subtitle="Which kinds of events are worth chasing" />
        {sum.byType.length === 0 ? <p className="px-5 py-8 text-center text-sm text-text-secondary">No booked events in this period.</p> : (
          <ul className="space-y-3.5 p-5">
            {(() => { const top = Math.max(1, ...sum.byType.map((t) => Math.abs(t.profit))); return sum.byType.map((t) => (
              <li key={t.type}>
                <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate font-medium text-text">{t.type} <span className="text-xs font-normal text-text-secondary">· {t.count} event{t.count === 1 ? '' : 's'}</span></span>
                  <span className="shrink-0 tabular"><span className={cn('font-semibold', t.profit < 0 ? 'text-error' : 'text-success')}>{inrCompact(t.profit)}</span> <span className="text-xs text-text-secondary">{marginText(t.margin)}</span></span>
                </div>
                <span className="block h-2.5 overflow-hidden rounded-full bg-input"><span className="block h-full rounded-full" style={{ width: `${Math.max(2, (Math.abs(t.profit) / top) * 100)}%`, background: t.profit < 0 ? '#DC4545' : '#16A36A' }} /></span>
              </li>
            )); })()}
          </ul>
        )}
      </Card>

      <Card>
        <CardHeader title="Most profitable events" subtitle="Click a row to open the bill" />
        {best.length === 0 ? <p className="px-5 py-8 text-center text-sm text-text-secondary">No booked events in this period.</p> : (
          <ul className="divide-y divide-border/60">
            {best.map(({ quote, revenue, costs, profit, margin, hasCosts, low }) => (
              <li key={quote.id}>
                <Link href={`/admin/quotes/${encodeURIComponent(quote.reference)}`} className="flex items-center gap-4 px-5 py-3 transition-colors hover:bg-surface-hover">
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-text">{quote.customer.eventType} · {quote.customer.name}</span><span className="block truncate text-xs text-text-secondary">{quote.reference} · {fmtDate(quote.customer.eventDates?.[0] ?? quote.customer.eventDate)}{!hasCosts ? ' · costs not added' : ''}</span></span>
                  <span className="hidden text-right text-xs text-text-secondary sm:block"><span className="block tabular">Revenue {inrCompact(revenue)}</span><span className="block tabular">Costs {inrCompact(costs)}</span></span>
                  <span className="w-28 text-right"><span className={cn('block text-sm font-semibold tabular', profit < 0 ? 'text-error' : 'text-success')}>{inrCompact(profit)}</span><span className="block text-[11px] text-text-secondary">{marginText(margin)}{low && <Badge tone="error" className="ml-1.5">Low</Badge>}</span></span>
                  <ArrowUpRight size={14} className="text-text-disabled" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </section>
  );
}

