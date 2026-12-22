import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, BellRing, Download, Eye, FileSpreadsheet, Mail, MessageCircle, Phone, Printer } from 'lucide-react';
import { ProfitSection } from '@/components/ProfitSection';
import { Menu } from '@/components/Menu';
import { Badge, Button, Card, CardHeader, EmptyState, Modal, Select, Spinner, useUi } from '@/components/ui';
import { RangePicker } from '@/components/RangePicker';
import { StatusBadge } from '@/components/PaymentBadge';
import { useBusiness, useLogActivity, usePayment, useQuotes, useSession } from '@/lib/api';
import { quoteProfit } from '@/lib/profit';
import { paymentRequest } from '@/lib/activity';
import { dueInfo, dueMessage, emailDueLink, whatsappDueLink } from '@/lib/dues';
import type { Quote } from '@/lib/types';
import { useBranchScope } from '@/lib/branch';
import { formatEventDates, inr, inrCompact } from '@/lib/format';
import { dayOf, eventSpan, inPeriod, loadRange, resolveRange, saveRange, type RangeState } from '@/lib/range';
import { earliestDate } from '@/lib/stats';
import { quoteDates, quotePaymentState } from '@/lib/pricing';
import { buildProfitReportBlob, buildReportBlob, saveBlob } from '@/pdf/generate';
import { usePdfPreview } from '@/components/PdfPreview';

type PayFilter = 'all' | 'paid' | 'unpaid';
const csvCell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;

export function Reports() {
  const { data: quotes = [], isLoading } = useQuotes();
  const { business } = useBusiness();
  const { toast } = useUi();
  const [range, setRange] = useState<RangeState>(() => loadRange('reports'));
  const [order, setOrder] = useState<'new' | 'old'>('new');
  const [busy, setBusy] = useState(false);
  const [payFilter, setPayFilter] = useState<PayFilter>('all');
  const [sendOpen, setSendOpen] = useState(false);
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 }>({ key: 'date', dir: -1 });
  const { payment: paySettings } = usePayment();
  const logActivity = useLogActivity();
  const { isAdmin } = useSession();

  const span = useMemo(() => eventSpan(quotes), [quotes]);
  const earliest = [earliestDate(quotes), span.first].filter(Boolean).sort()[0];
  const r = useMemo(() => resolveRange(range, earliest, span.last), [range, earliest, span.last]);
  const rows = useMemo(() => quotes.filter((q) => q.status !== 'draft').filter((q) => inPeriod(quoteDates(q.customer)[0] ?? dayOf(q.createdAt), r)).filter((q) => { const d = dueInfo(q); return payFilter === 'all' || (payFilter === 'paid' ? d.isPaid : d.isUnpaid); }), [quotes, r, payFilter]);
  const sorted = useMemo(() => {
    const val = (q: Quote): string | number => {
      const p = quotePaymentState(q.pricing);
      switch (sort.key) {
        case 'bill': return q.reference; case 'customer': return q.customer.name.toLowerCase(); case 'status': return q.status;
        case 'total': return q.pricing.grandTotal; case 'recv': return p.received; case 'bal': return p.balance;
        case 'profit': return q.status === 'confirmed' ? quoteProfit(q).profit : Number.NEGATIVE_INFINITY;
        default: return quoteDates(q.customer)[0] ?? dayOf(q.createdAt);
      }
    };
    return [...rows].sort((a, b) => { const x = val(a), y = val(b); return (x < y ? -1 : x > y ? 1 : 0) * sort.dir; });
  }, [rows, sort]);
  const dueRows = useMemo(() => rows.filter((q) => dueInfo(q).isUnpaid), [rows]);
  const { current: viewBranch } = useBranchScope();
  const { preview: openPreview, element: previewElement } = usePdfPreview();

  if (isLoading) return <Spinner label="Loading reports" />;

  const sum = rows.reduce((a, q) => { const p = quotePaymentState(q.pricing); return { total: a.total + q.pricing.grandTotal, recv: a.recv + p.received, bal: a.bal + p.balance, booked: a.booked + (q.status === 'confirmed' ? 1 : 0) }; }, { total: 0, recv: 0, bal: 0, booked: 0 });
  const profit = rows.filter((q) => q.status === 'confirmed').reduce((a, q) => { const x = quoteProfit(q); return { costs: a.costs + x.costs, net: a.net + x.profit }; }, { costs: 0, net: 0 });
  const title = `Report — ${r.label}${viewBranch ? ` · ${viewBranch.name}` : ''}${payFilter === 'all' ? '' : payFilter === 'paid' ? ' · Paid' : ' · Unpaid'}`;
  const fileKey = `${r.from}_${r.to}`;

  const pdf = () => openPreview({ title, eyebrow: 'Report preview', filename: `eventora-report-${fileKey}.pdf`, build: () => buildReportBlob(title, rows, business) });

  const profitPdf = () => openPreview({ title: `Profit & expenses — ${r.label}`, eyebrow: 'Owner-only report', filename: `eventora-profit-${fileKey}.pdf`, build: () => buildProfitReportBlob(`Profit & expense report — ${r.label}${viewBranch ? ` · ${viewBranch.name}` : ''}`, rows, business) });

  const csv = () => {
    const head = ['Bill no', 'Customer', 'Mobile', 'Email', 'Event', 'Dates', 'Guests', 'Status', 'Total', 'Received', 'Balance', 'Payment', ...(isAdmin ? ['Est. costs', 'Actual costs', 'Profit (ex-GST)'] : [])];
    const body = rows.map((q) => { const p = quotePaymentState(q.pricing); return [q.reference, q.customer.name, q.customer.mobile, q.customer.email ?? '', q.customer.eventType, formatEventDates(quoteDates(q.customer)), q.customer.guests, q.status === 'confirmed' ? 'Booked' : 'Enquiry', Math.round(q.pricing.grandTotal), Math.round(p.received), Math.round(p.balance), p.balance <= 0 ? 'Paid' : p.received > 0 ? 'Part paid' : 'Unpaid', ...(isAdmin ? (q.status === 'confirmed' ? [Math.round(quoteProfit(q).estimatedCosts), Math.round(quoteProfit(q).costs), Math.round(quoteProfit(q).profit)] : ['', '', '']) : [])]; });
    saveBlob(new Blob([[head, ...body].map((r) => r.map(csvCell).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' }), `eventora-report-${fileKey}.csv`);
  };

  const noteSent = (q: Quote, via: string) => { void logActivity(paymentRequest(q, dueInfo(q).balance)); toast(`${via} opened for ${q.customer.name}. Press Send there.`, 'info'); };

  return (
    <div className="space-y-6">
      {previewElement}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div><h2 className="font-display text-2xl font-semibold text-text">Reports</h2><p className="mt-1 text-sm text-text-secondary">Choose any period, then download a PDF or spreadsheet. The report follows the branch you chose at the top.</p></div>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" onClick={() => setSendOpen(true)} disabled={dueRows.length === 0}><BellRing size={15} /> Send payment requests{dueRows.length > 0 ? ` (${dueRows.length})` : ''}</Button>
          <Menu variant="gold" label="Export" icon={<Download size={15} />} items={[
            { label: 'Preview PDF report', icon: <Eye size={15} />, onClick: pdf, disabled: busy || rows.length === 0 },
            { label: 'Profit & expense PDF (owner only)', icon: <Eye size={15} />, onClick: profitPdf, disabled: rows.every((q) => q.status !== 'confirmed'), hidden: !isAdmin },
            { label: 'Download CSV (spreadsheet)', icon: <FileSpreadsheet size={15} />, onClick: csv, disabled: rows.length === 0 },
            { label: 'Print this page', icon: <Printer size={15} />, onClick: () => window.print(), divider: true },
          ]} />
        </div>
      </div>

      <Card className="flex flex-wrap items-center gap-3 p-4">
        <RangePicker value={range} onChange={(v) => { setRange(v); saveRange('reports', v); }} earliest={earliest} latest={span.last} grouping={false} />
        <Select value={order} onChange={(e) => { const v = e.target.value as 'new' | 'old'; setOrder(v); setSort({ key: 'date', dir: v === 'new' ? -1 : 1 }); }} className="h-10 w-52" aria-label="Sort by event date"><option value="new">Newest first</option><option value="old">Oldest first</option></Select>
        <div className="flex gap-1 rounded-xl border border-border bg-surface p-1" role="group" aria-label="Payment status">
          {([['all', 'All'], ['paid', 'Paid'], ['unpaid', 'Unpaid']] as const).map(([id, l]) => <button key={id} type="button" onClick={() => setPayFilter(id)} className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors ${payFilter === id ? 'bg-gold text-text-on-gold' : 'text-text-secondary hover:text-text'}`}>{l}</button>)}
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-7">
        {[['Quotations', String(rows.length)], ['Booked', String(sum.booked)], ['Total value', inrCompact(sum.total)], ['Collected', inrCompact(sum.recv)], ['Outstanding', inrCompact(sum.bal)], ...(isAdmin ? [['Costs (booked)', inrCompact(profit.costs)], ['Net profit (booked)', inrCompact(profit.net)]] : [])].map(([l, v]) => (
          <Card key={l} className="p-5"><p className="text-xs text-text-secondary">{l}</p><p className={`mt-1 text-2xl font-semibold tabular ${l === 'Net profit (booked)' ? (profit.net < 0 ? 'text-error' : 'text-success') : 'text-text'}`}>{v}</p></Card>
        ))}
      </div>

      {isAdmin && <ProfitSection quotes={rows} period={r} />}

      <Card>
        <CardHeader title={title} subtitle={`${rows.length} record${rows.length === 1 ? '' : 's'}`} />
        {rows.length === 0 ? <EmptyState icon={<FileSpreadsheet />} title="No records" text="Nothing matches this period." /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1060px] text-left text-sm">
              <thead><tr className="border-b border-border/70 text-[11px] uppercase tracking-wide text-text-disabled">
                {([['bill', 'Bill', ''], ['customer', 'Customer', ''], [null, 'Contact', ''], ['date', 'Date', ''], ['status', 'Status', ''], ['total', 'Total', 'text-right'], ['recv', 'Received', 'text-right'], ['bal', 'Balance', 'text-right'], ...(isAdmin ? [['profit', 'Profit', 'text-right']] : []), [null, 'Remind', 'text-right']] as [string | null, string, string][]).map(([k, label, al]) => (
                  <th key={label} className={`px-5 py-3 ${al}`} aria-sort={k && sort.key === k ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}>
                    {k ? <button type="button" onClick={() => setSort((x) => ({ key: k, dir: x.key === k ? (x.dir === 1 ? -1 : 1) : 1 }))} className={`inline-flex items-center gap-1 uppercase tracking-wide hover:text-text ${sort.key === k ? 'text-gold' : ''}`}>{label}{sort.key === k && (sort.dir === 1 ? <ArrowUp size={11} /> : <ArrowDown size={11} />)}</button> : label}
                  </th>
                ))}
              </tr></thead>
              <tbody>
                {sorted.map((q) => { const p = quotePaymentState(q.pricing); return (
                  <tr key={q.id} className="border-b border-border/50 last:border-0">
                    <td className="px-5 py-3 font-mono text-xs font-semibold text-gold">{q.reference}</td>
                    <td className="px-5 py-3"><p className="font-medium text-text">{q.customer.name}</p><p className="text-xs text-text-secondary">{q.customer.eventType}</p></td>
                    <td className="px-5 py-3 text-xs text-text-secondary"><p className="flex items-center gap-1.5"><Phone size={12} />{q.customer.mobile || '—'}</p><p className="mt-0.5 flex items-center gap-1.5"><Mail size={12} />{q.customer.email || '—'}</p></td>
                    <td className="px-5 py-3 text-text-secondary">{formatEventDates(quoteDates(q.customer))}</td>
                    <td className="px-5 py-3"><StatusBadge status={q.status} /></td>
                    <td className="px-5 py-3 text-right font-semibold tabular text-text">{inr(q.pricing.grandTotal)}</td>
                    <td className="px-5 py-3 text-right tabular text-success">{inr(p.received)}</td>
                    <td className="px-5 py-3 text-right tabular text-warning">{inr(p.balance)}</td>
                    {isAdmin && <td className="px-5 py-3 text-right tabular">{q.status === 'confirmed' ? <span className={quoteProfit(q).profit < 0 ? 'font-semibold text-error' : 'font-semibold text-success'}>{inr(quoteProfit(q).profit)}{!quoteProfit(q).hasCosts && <span className="block text-[10px] font-normal text-text-disabled">no costs yet</span>}</span> : <span className="text-text-disabled">—</span>}</td>}
                    <td className="px-5 py-3 text-right">{p.balance > 0 ? <span className="inline-flex gap-1.5"><a href={whatsappDueLink(q, business, paySettings)} target="_blank" rel="noreferrer" onClick={() => noteSent(q, 'WhatsApp')} title={p.received > 0 ? 'Send payment reminder on WhatsApp' : 'Send payment request on WhatsApp'}><Button size="sm" variant="outline"><MessageCircle size={13} /></Button></a>{q.customer.email ? <a href={emailDueLink(q, business, paySettings)} onClick={() => noteSent(q, 'E-mail')} title="Send by e-mail"><Button size="sm" variant="outline"><Mail size={13} /></Button></a> : null}</span> : <Badge tone="success">Paid</Badge>}</td>
                  </tr>
                ); })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {sendOpen && (
        <Modal title={`Payment requests (${dueRows.length})`} eyebrow="Reports" onClose={() => setSendOpen(false)} width="max-w-2xl" footer={<Button variant="gold" onClick={() => setSendOpen(false)}>Done</Button>}>
          <p className="mb-3 text-xs text-text-secondary">Customers in this report who still owe money. WhatsApp or your e-mail app opens with the message ready for each person; you press Send. Customers who already paid part get a <strong className="text-text">reminder</strong>, the rest get a <strong className="text-text">payment request</strong>.</p>
          <ul className="max-h-[420px] divide-y divide-border/60 overflow-y-auto rounded-xl border border-border">
            {dueRows.map((q) => { const d = dueInfo(q); const m = dueMessage(q, business, paySettings); return (
              <li key={q.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="min-w-0"><span className="flex items-center gap-2 font-medium text-text">{q.customer.name}<Badge tone={m.kind === 'reminder' ? 'warning' : 'info'}>{m.kind === 'reminder' ? 'Reminder' : 'Request'}</Badge></span><span className="block truncate text-[11px] text-text-disabled">{q.reference} · {q.customer.mobile || 'no mobile'}{q.customer.email ? ` · ${q.customer.email}` : ''}</span></span>
                <span className="flex items-center gap-2"><span className="font-semibold text-warning tabular">{inr(d.balance)}</span>
                  <a href={whatsappDueLink(q, business, paySettings)} target="_blank" rel="noreferrer" onClick={() => noteSent(q, 'WhatsApp')}><Button size="sm" variant="outline"><MessageCircle size={13} /> WhatsApp</Button></a>
                  {q.customer.email ? <a href={emailDueLink(q, business, paySettings)} onClick={() => noteSent(q, 'E-mail')}><Button size="sm" variant="outline"><Mail size={13} /> E-mail</Button></a> : <span className="text-[11px] text-text-disabled">no e-mail</span>}
                </span>
              </li>
            ); })}
          </ul>
        </Modal>
      )}
    </div>
  );
}
