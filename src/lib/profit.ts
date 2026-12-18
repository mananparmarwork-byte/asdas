import { quoteDates, quotePaymentState } from './pricing';
import { bucketKey, dayOf, inPeriod, type Resolved } from './range';
import type { CostCategory, Quote, QuoteCost } from './types';

/** A booked event earning less than this share of its revenue is flagged as a low margin. */
export const LOW_MARGIN = 15;

export const COST_CATEGORIES: { id: CostCategory; label: string; color: string }[] = [
  { id: 'food', label: 'Food & catering', color: '#3478F6' },
  { id: 'decor', label: 'Decor & flowers', color: '#8B5CF6' },
  { id: 'staff', label: 'Staff & labour', color: '#16A36A' },
  { id: 'vendor', label: 'Vendors (DJ, photo…)', color: '#E9A23B' },
  { id: 'venue', label: 'Electricity, rent & upkeep', color: '#0EA5A5' },
  { id: 'transport', label: 'Transport', color: '#EC6A9C' },
  { id: 'other', label: 'Other', color: '#94A3B8' },
];
export const categoryMeta = (id: CostCategory) => COST_CATEGORIES.find((c) => c.id === id) ?? COST_CATEGORIES[COST_CATEGORIES.length - 1];

export const quoteCosts = (q: Quote): QuoteCost[] => q.pricing.costs ?? [];
export const quoteCostTotal = (q: Quote) => quoteCosts(q).reduce((a, c) => a + (Number(c.amount) || 0), 0);
/** Planned spend: the estimate where one was entered, otherwise what was actually spent. */
export const lineEstimate = (c: QuoteCost) => (c.estimated !== undefined && c.estimated > 0 ? c.estimated : Number(c.amount) || 0);
export const quoteEstimatedTotal = (q: Quote) => quoteCosts(q).reduce((a, c) => a + lineEstimate(c), 0);
/** Over (+) or under (−) budget, counted only on items that have actually been spent. */
export const quoteVariance = (q: Quote) => quoteCosts(q).filter((c) => (Number(c.amount) || 0) > 0).reduce((a, c) => a + (Number(c.amount) - lineEstimate(c)), 0);
/** Planned money not spent yet. */
export const quotePlanned = (q: Quote) => quoteCosts(q).filter((c) => !(Number(c.amount) > 0)).reduce((a, c) => a + lineEstimate(c), 0);
/** Money already spent but not yet paid to the vendor. */
export const quoteToPay = (q: Quote) => quoteCosts(q).filter((c) => c.paid === false).reduce((a, c) => a + (Number(c.amount) || 0), 0);

/**
 * Profit of ONE bill.
 * GST is collected for the government, so it is NOT income: revenue = grand total minus GST.
 * `received` is what the customer has actually paid so far (for the cash view).
 */
export function quoteProfit(q: Quote) {
  const revenue = q.pricing.grandTotal - (q.pricing.gstEnabled ? q.pricing.gstAmount || 0 : 0);
  const costs = quoteCostTotal(q);
  const estimatedCosts = quoteEstimatedTotal(q);
  const profit = revenue - costs;
  const margin = revenue > 0 ? (profit / revenue) * 100 : 0;
  const hasCosts = quoteCosts(q).length > 0;
  return { revenue, costs, estimatedCosts, estimatedProfit: revenue - estimatedCosts, variance: quoteVariance(q), planned: quotePlanned(q), toPay: quoteToPay(q), profit, margin, hasCosts, low: hasCosts && margin < LOW_MARGIN };
}

/** The day a bill's profit is counted on: its first event date (falls back to the day it was made). */
export const profitDay = (q: Quote) => quoteDates(q.customer)[0] ?? dayOf(q.createdAt);

/** Only booked (confirmed) events count: an enquiry is not earned money yet. */
export const profitQuotes = (quotes: Quote[]) => quotes.filter((q) => q.status === 'confirmed');

export type ProfitSummary = {
  events: number; withCosts: number; missing: Quote[];
  revenue: number; costs: number; profit: number; margin: number; received: number; cash: number;
  byType: { type: string; count: number; revenue: number; costs: number; profit: number; margin: number }[];
  byCategory: { id: CostCategory; label: string; color: string; amount: number }[];
  rows: (ReturnType<typeof quoteProfit> & { quote: Quote })[];
};

export function profitSummary(quotes: Quote[], p: { from: string; to: string }): ProfitSummary {
  const rows = profitQuotes(quotes).filter((q) => inPeriod(profitDay(q), p)).map((q) => ({ quote: q, ...quoteProfit(q) }));
  const revenue = rows.reduce((a, r) => a + r.revenue, 0);
  const costs = rows.reduce((a, r) => a + r.costs, 0);
  const sums = new Map<CostCategory, number>();
  rows.forEach((r) => quoteCosts(r.quote).forEach((c) => sums.set(c.category, (sums.get(c.category) ?? 0) + (Number(c.amount) || 0))));
  const received = rows.reduce((a, r) => a + quotePaymentState(r.quote.pricing).received, 0);
  const types = new Map<string, { count: number; revenue: number; costs: number; profit: number }>();
  rows.forEach((r) => { const k = r.quote.customer.eventType || 'Other'; const t = types.get(k) ?? { count: 0, revenue: 0, costs: 0, profit: 0 }; t.count += 1; t.revenue += r.revenue; t.costs += r.costs; t.profit += r.profit; types.set(k, t); });
  return {
    received, cash: received - costs,
    byType: Array.from(types.entries()).map(([type, t]) => ({ type, ...t, margin: t.revenue > 0 ? (t.profit / t.revenue) * 100 : 0 })).sort((a, b) => b.profit - a.profit),
    events: rows.length, withCosts: rows.filter((r) => r.hasCosts).length, missing: rows.filter((r) => !r.hasCosts).map((r) => r.quote),
    revenue, costs, profit: revenue - costs, margin: revenue > 0 ? ((revenue - costs) / revenue) * 100 : 0,
    byCategory: COST_CATEGORIES.map((c) => ({ id: c.id, label: c.label, color: c.color, amount: sums.get(c.id) ?? 0 })).filter((c) => c.amount > 0).sort((a, b) => b.amount - a.amount),
    rows,
  };
}

/** Revenue, costs and profit per chart bucket (day / week / month). */
export function profitSeries(quotes: Quote[], r: Resolved) {
  const index = new Map(r.buckets.map((b, i) => [b.key, i]));
  const out = r.buckets.map(() => ({ revenue: 0, costs: 0, profit: 0 }));
  profitQuotes(quotes).forEach((q) => {
    const day = profitDay(q);
    if (!inPeriod(day, r)) return;
    const i = index.get(bucketKey(day, r.gran));
    if (i === undefined) return;
    const x = quoteProfit(q);
    out[i].revenue += x.revenue; out[i].costs += x.costs; out[i].profit += x.profit;
  });
  return out;
}

export const marginText = (m: number) => `${m.toFixed(m % 1 === 0 ? 0 : 1)}%`;
