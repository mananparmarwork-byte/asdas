import { useState } from 'react';
import { Check, FileDown, Pencil, Plus, Trash2, TrendingDown, TrendingUp, X } from 'lucide-react';
import { Badge, Button, Card, CardHeader, Input, Select, useUi } from './ui';
import { ExpensePresets } from './ExpensePresets';
import { usePdfPreview } from './PdfPreview';
import { useBusiness, useSubscription, useUpdatePricing } from '@/lib/api';
import { cn, inr } from '@/lib/format';
import { COST_CATEGORIES, LOW_MARGIN, categoryMeta, lineEstimate, marginText, quoteProfit } from '@/lib/profit';
import { newId } from '@/lib/settings';
import { buildEventPnLBlob } from '@/pdf/generate';
import type { CostCategory, Quote, QuoteCost } from '@/lib/types';

const money = (v: string) => Math.round((Number(v) || 0) * 100) / 100;

/** Owner-only card on a bill: estimated vs actual expenses, who is still to be paid, and the profit that is left. */
export function CostPanel({ quote, hideProfit = false }: { quote: Quote; hideProfit?: boolean }) {
  const { toast, confirm } = useUi();
  const mutation = useUpdatePricing();
  const { writable } = useSubscription();
  const { business } = useBusiness();
  const { preview, element: previewElement } = usePdfPreview();
  const [category, setCategory] = useState<CostCategory>('food');
  const [label, setLabel] = useState('');
  const [estimated, setEstimated] = useState('');
  const [actual, setActual] = useState('');
  const [toPay, setToPay] = useState(false);
  const [editing, setEditing] = useState<{ id: string; actual: string; estimated: string } | null>(null);

  const costs = quote.pricing.costs ?? [];
  const p = quoteProfit(quote);
  const guests = quote.customer.guests;
  const gst = quote.pricing.gstEnabled ? quote.pricing.gstAmount || 0 : 0;
  const over = p.variance;
  const busy = mutation.isPending || !writable;

  const save = (next: QuoteCost[], done?: () => void) =>
    mutation.mutate({ reference: quote.reference, pricing: { ...quote.pricing, costs: next }, version: quote.version }, { onSuccess: done, onError: (e) => toast(e.message, 'error') });

  const add = () => {
    const est = money(estimated), act = money(actual);
    if (est <= 0 && act <= 0) { toast('Enter an estimate, the amount actually spent, or both.', 'error'); return; }
    const name = label.trim() || categoryMeta(category).label;
    save([...costs, { id: newId(), category, label: name, amount: act, ...(est > 0 ? { estimated: est } : {}), ...(toPay && act > 0 ? { paid: false } : {}) }], () => { setLabel(''); setEstimated(''); setActual(''); setToPay(false); });
  };

  const patch = (id: string, change: Partial<QuoteCost>, done?: () => void) => save(costs.map((c) => (c.id === id ? { ...c, ...change } : c)), done);
  const saveEdit = () => {
    if (!editing) return;
    const est = money(editing.estimated), act = money(editing.actual);
    patch(editing.id, { amount: act, estimated: est > 0 ? est : undefined }, () => setEditing(null));
  };
  const remove = async (c: QuoteCost) => {
    if (!(await confirm({ title: `Remove “${c.label}”?`, text: `${inr(c.amount)} will no longer be counted as a cost of this event.`, confirmLabel: 'Remove', danger: true }))) return;
    save(costs.filter((x) => x.id !== c.id));
  };
  const pdf = () => preview({ title: `Event P&L ${quote.reference}`, eyebrow: quote.customer.name, filename: `Event-PnL-${quote.reference}.pdf`, build: () => buildEventPnLBlob(quote, business) });

  const loss = p.profit < 0;
  return (
    <Card>
      {previewElement}
      {hideProfit ? <CardHeader title="Expenses" subtitle="Amounts to pay to others" /> : <CardHeader title="Expenses & profit" subtitle="Only you (the owner) can see this" action={<Button size="sm" variant="outline" onClick={pdf}><FileDown size={14} /> P&L PDF</Button>} />}
      <div className="space-y-5 p-5">
        {!hideProfit && (
        <div className={cn('rounded-2xl p-4', loss ? 'bg-error-bg' : 'bg-success-bg')}>
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-text-secondary">Net profit of this event</p>
              <p className={cn('mt-1 text-3xl font-semibold tabular', loss ? 'text-error' : 'text-success')}>{inr(p.profit)}</p>
            </div>
            <span className={cn('inline-flex items-center gap-1 rounded-lg bg-white/70 px-2.5 py-1 text-xs font-semibold', loss ? 'text-error' : 'text-success')}>{loss ? <TrendingDown size={14} /> : <TrendingUp size={14} />}{marginText(p.margin)} margin</span>
          </div>
          <dl className="mt-3 space-y-1 text-sm">
            <div className="flex justify-between text-text-secondary"><dt>Bill total</dt><dd className="tabular">{inr(quote.pricing.grandTotal)}</dd></div>
            {gst > 0 && <div className="flex justify-between text-text-secondary"><dt>− GST (belongs to government)</dt><dd className="tabular">{inr(gst)}</dd></div>}
            <div className="flex justify-between text-text-secondary"><dt>− Actual costs</dt><dd className="tabular">{inr(p.costs)}</dd></div>
            <div className="flex justify-between border-t border-black/5 pt-1 text-xs text-text-secondary"><dt>Estimated costs</dt><dd className="tabular">{inr(p.estimatedCosts)}</dd></div>
            {p.costs > 0 && p.estimatedCosts > 0 && <div className="flex justify-between text-xs"><dt className="text-text-secondary">{over > 0 ? 'Spent items are over budget by' : over < 0 ? 'Spent items are under budget by' : 'Spent items are on budget'}</dt><dd className={cn('font-semibold tabular', over > 0 ? 'text-error' : 'text-success')}>{over === 0 ? '—' : inr(Math.abs(over))}</dd></div>}
            {p.planned > 0 && <div className="flex justify-between text-xs"><dt className="text-text-secondary">Planned, not spent yet</dt><dd className="font-semibold tabular text-text">{inr(p.planned)}</dd></div>}
            {p.toPay > 0 && <div className="flex justify-between text-xs"><dt className="text-text-secondary">Still to pay vendors</dt><dd className="font-semibold tabular text-warning">{inr(p.toPay)}</dd></div>}
            {guests > 0 && p.costs > 0 && <div className="flex justify-between text-xs text-text-secondary"><dt>Cost per guest · you charge</dt><dd className="tabular">{inr(p.costs / guests)} · {inr(p.revenue / guests)}</dd></div>}
          </dl>
        </div>
        )}

        {!hideProfit && p.low && <p className="rounded-xl bg-error-bg px-3.5 py-2.5 text-xs font-medium text-error">Low margin: this event keeps less than {LOW_MARGIN}% of what you charged. Check your prices or costs.</p>}
        {!hideProfit && !p.hasCosts && <p className="rounded-xl bg-warning-bg px-3.5 py-2.5 text-xs text-text">No expenses added yet, so the profit above is the full bill amount. Add what you plan to spend, then the actual amounts.</p>}

        {costs.length > 0 && (
          <ul className="divide-y divide-border/60 rounded-xl border border-border">
            {costs.map((c) => {
              const m = categoryMeta(c.category); const est = lineEstimate(c); const d = (Number(c.amount) || 0) - est; const isEditing = editing?.id === c.id;
              return (
                <li key={c.id} className="px-3.5 py-2.5 text-sm">
                  <div className="flex items-center gap-3">
                    <span className="size-2.5 shrink-0 rounded-full" style={{ background: m.color }} aria-hidden="true" />
                    <span className="min-w-0 flex-1"><span className="block truncate font-medium text-text">{c.label}</span><span className="block text-[11px] text-text-secondary">{m.label}{c.paid === false && <Badge tone="warning" className="ml-2">To pay</Badge>}</span></span>
                    {!isEditing && <span className="text-right"><span className="block font-semibold tabular text-text">{c.amount > 0 ? inr(c.amount) : <span className="text-text-disabled">not spent yet</span>}</span>{est > 0 && c.amount !== est && <span className="block text-[11px] tabular text-text-secondary">est. {inr(est)}{c.amount > 0 && <span className={d > 0 ? ' text-error' : ' text-success'}> ({d > 0 ? '+' : '−'}{inr(Math.abs(d))})</span>}</span>}</span>}
                    {!isEditing && (
                      <span className="flex shrink-0 items-center">
                        {c.amount > 0 && <button type="button" onClick={() => patch(c.id, { paid: c.paid === false ? true : false })} disabled={busy} aria-label={c.paid === false ? 'Mark as paid' : 'Mark as still to pay'} title={c.paid === false ? 'Mark as paid' : 'Mark as still to pay'} className={cn('grid size-8 place-items-center rounded-lg hover:bg-surface-hover disabled:opacity-40', c.paid === false ? 'text-warning' : 'text-success')}><Check size={15} /></button>}
                        <button type="button" onClick={() => setEditing({ id: c.id, actual: c.amount ? String(c.amount) : '', estimated: c.estimated ? String(c.estimated) : '' })} disabled={busy} aria-label={`Edit ${c.label}`} className="grid size-8 place-items-center rounded-lg text-text-disabled hover:bg-surface-hover hover:text-text disabled:opacity-40"><Pencil size={14} /></button>
                        <button type="button" onClick={() => remove(c)} disabled={busy} aria-label={`Remove ${c.label}`} className="grid size-8 place-items-center rounded-lg text-text-disabled hover:bg-error-bg hover:text-error disabled:opacity-40"><Trash2 size={14} /></button>
                      </span>
                    )}
                  </div>
                  {isEditing && editing && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <Input className="h-9 w-28" inputMode="decimal" placeholder="Estimate ₹" value={editing.estimated} onChange={(e) => setEditing({ ...editing, estimated: e.target.value.replace(/[^\d.]/g, '') })} aria-label="Estimated amount" />
                      <Input className="h-9 w-28" inputMode="decimal" placeholder="Actual ₹" value={editing.actual} onChange={(e) => setEditing({ ...editing, actual: e.target.value.replace(/[^\d.]/g, '') })} onKeyDown={(e) => { if (e.key === 'Enter') saveEdit(); }} aria-label="Actual amount" autoFocus />
                      <Button size="sm" variant="gold" onClick={saveEdit} loading={mutation.isPending}>Save</Button>
                      <Button size="sm" variant="ghost" onClick={() => setEditing(null)} aria-label="Cancel"><X size={14} /></Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        <div className="space-y-2.5 rounded-xl bg-input/60 p-3.5">
          <p className="text-xs font-semibold text-text">Add an expense</p>
          <ExpensePresets storeKey={business.name} onPick={(x) => { setCategory(x.category); setLabel(x.name); setEstimated(x.amount ? String(x.amount) : ''); }} />
          <Select value={category} onChange={(e) => setCategory(e.target.value as CostCategory)} aria-label="Expense type" className="h-10">{COST_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select>
          <Input className="h-10" placeholder="What for? (e.g. Caterer advance)" value={label} onChange={(e) => setLabel(e.target.value)} aria-label="Expense description" />
          <div className="grid grid-cols-2 gap-2">
            <Input className="h-10" inputMode="decimal" placeholder="Estimate ₹" value={estimated} onChange={(e) => setEstimated(e.target.value.replace(/[^\d.]/g, ''))} aria-label="Estimated amount" />
            <Input className="h-10" inputMode="decimal" placeholder="Actual ₹" value={actual} onChange={(e) => setActual(e.target.value.replace(/[^\d.]/g, ''))} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} aria-label="Actual amount" />
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-xs text-text-secondary"><input type="checkbox" checked={toPay} onChange={(e) => setToPay(e.target.checked)} className="size-4 accent-[#3478F6]" /> Not paid to the vendor yet</label>
          <Button variant="gold" className="w-full" onClick={add} loading={mutation.isPending} disabled={!writable}><Plus size={15} /> Add expense</Button>
        </div>
      </div>
    </Card>
  );
}
