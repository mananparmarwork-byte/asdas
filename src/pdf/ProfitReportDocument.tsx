import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import { fmtDate, formatEventDates } from '@/lib/format';
import { quoteDates } from '@/lib/pricing';
import { categoryMeta, COST_CATEGORIES, lineEstimate, marginText, profitSummary, quoteCosts, quoteProfit } from '@/lib/profit';
import type { BusinessProfile, Quote } from '@/lib/types';

const C = { navy: '#101D35', blue: '#2A66DB', ivory: '#F5F7FB', ink: '#172B4D', muted: '#64748B', line: '#E5EAF1', white: '#FFFFFF', green: '#16A36A', red: '#DC4545', amber: '#B7791F' };
const s = StyleSheet.create({
  page: { padding: 32, paddingBottom: 46, fontFamily: 'Helvetica', fontSize: 8.5, color: C.ink },
  head: { backgroundColor: C.navy, borderRadius: 8, padding: 16 },
  title: { fontFamily: 'Helvetica-Bold', fontSize: 18, color: C.white },
  sub: { fontSize: 8.5, color: '#9DBBF5', marginTop: 3, letterSpacing: 1, textTransform: 'uppercase' },
  stats: { flexDirection: 'row', marginTop: 12 },
  stat: { flex: 1, backgroundColor: C.ivory, borderWidth: 1, borderColor: C.line, borderRadius: 6, padding: 9, marginRight: 8 },
  statLabel: { fontSize: 7.5, color: C.muted, textTransform: 'uppercase', letterSpacing: 0.8 },
  statValue: { fontFamily: 'Helvetica-Bold', fontSize: 12.5, marginTop: 3 },
  h2: { fontFamily: 'Helvetica-Bold', fontSize: 10.5, color: C.navy, marginTop: 16, marginBottom: 4 },
  thead: { flexDirection: 'row', backgroundColor: C.navy, paddingVertical: 5, paddingHorizontal: 6 },
  th: { color: C.white, fontSize: 7, fontFamily: 'Helvetica-Bold', textTransform: 'uppercase', letterSpacing: 0.6 },
  row: { flexDirection: 'row', paddingVertical: 5, paddingHorizontal: 6, borderBottomWidth: 0.6, borderBottomColor: C.line },
  total: { flexDirection: 'row', paddingVertical: 6, paddingHorizontal: 6, backgroundColor: C.ivory, borderTopWidth: 1, borderTopColor: C.navy },
  footer: { position: 'absolute', left: 32, right: 32, bottom: 18, flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 0.6, borderTopColor: C.line, paddingTop: 5 },
  foot: { fontSize: 7.5, color: C.muted },
  note: { fontSize: 7.5, color: C.muted, marginTop: 10 },
});
const plain = (n: number) => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Number.isFinite(n) ? n : 0);
const money = (n: number) => `${n < 0 ? '-' : ''}INR ${plain(Math.abs(n))}`;
const tone = (n: number) => (n < 0 ? C.red : C.green);

function Footer({ business }: { business: BusinessProfile }) {
  return (
    <View style={s.footer} fixed>
      <Text style={s.foot}>{business.name} · Confidential: internal financial report · Eventora OS</Text>
      <Text style={s.foot} render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
    </View>
  );
}

/** Event-wise profit & expense report for a period (booked events only; GST is not income). */
export function ProfitReportDocument({ title, quotes, business }: { title: string; quotes: Quote[]; business: BusinessProfile }) {
  const booked = quotes.filter((q) => q.status === 'confirmed');
  const days = booked.flatMap((q) => quoteDates(q.customer)).sort();
  const sum = profitSummary(booked, { from: days[0] ?? '0000-01-01', to: days[days.length - 1] ?? '9999-12-31' });
  const est = sum.rows.reduce((a, r) => a + r.estimatedCosts, 0);
  const guests = sum.rows.reduce((a, r) => a + r.quote.customer.guests, 0);
  const rows = [...sum.rows].sort((a, b) => (quoteDates(a.quote.customer)[0] ?? '').localeCompare(quoteDates(b.quote.customer)[0] ?? ''));
  const col = { bill: 1.15, name: 2.3, date: 1.7, rev: 1.3, est: 1.2, act: 1.2, prof: 1.3, mar: 0.8 };
  return (
    <Document title={title} author={business.name} creator="Eventora OS">
      <Page size="A4" orientation="landscape" style={s.page}>
        <View style={s.head}><Text style={s.title}>{title}</Text><Text style={s.sub}>{business.name} · Generated {fmtDate(new Date().toISOString())}</Text></View>
        <View style={s.stats}>
          {[['Booked events', String(sum.events)], ['Revenue (ex-GST)', money(sum.revenue)], ['Estimated costs', money(est)], ['Actual costs', money(sum.costs)], ['Net profit', money(sum.profit)], ['Margin', marginText(sum.margin)], ['Cost / guest', guests ? money(sum.costs / guests) : '-']].map(([l, v], i, a) => (
            <View key={l} style={[s.stat, i === a.length - 1 ? { marginRight: 0 } : {}]}><Text style={s.statLabel}>{l}</Text><Text style={[s.statValue, l === 'Net profit' ? { color: tone(sum.profit) } : {}]}>{v}</Text></View>
          ))}
        </View>

        <Text style={s.h2}>Expenses by category</Text>
        <View style={s.thead}><Text style={[s.th, { flex: 3 }]}>Category</Text><Text style={[s.th, { flex: 1.4, textAlign: 'right' }]}>Amount</Text><Text style={[s.th, { flex: 1, textAlign: 'right' }]}>Share</Text></View>
        {sum.byCategory.length === 0 ? <View style={s.row}><Text style={{ color: C.muted }}>No expenses recorded for these events.</Text></View> : sum.byCategory.map((c) => (
          <View key={c.id} style={s.row} wrap={false}><Text style={{ flex: 3 }}>{c.label}</Text><Text style={{ flex: 1.4, textAlign: 'right' }}>{money(c.amount)}</Text><Text style={{ flex: 1, textAlign: 'right' }}>{sum.costs ? Math.round((c.amount / sum.costs) * 100) : 0}%</Text></View>
        ))}

        <Text style={s.h2}>Event-wise profit</Text>
        <View style={s.thead} wrap={false}>
          <Text style={[s.th, { flex: col.bill }]}>Bill no.</Text><Text style={[s.th, { flex: col.name }]}>Customer / event</Text><Text style={[s.th, { flex: col.date }]}>Date</Text>
          <Text style={[s.th, { flex: col.rev, textAlign: 'right' }]}>Revenue</Text><Text style={[s.th, { flex: col.est, textAlign: 'right' }]}>Est. cost</Text><Text style={[s.th, { flex: col.act, textAlign: 'right' }]}>Actual cost</Text>
          <Text style={[s.th, { flex: col.prof, textAlign: 'right' }]}>Net profit</Text><Text style={[s.th, { flex: col.mar, textAlign: 'right' }]}>Margin</Text>
        </View>
        {rows.map((r) => (
          <View key={r.quote.id} style={s.row} wrap={false}>
            <Text style={{ flex: col.bill, fontFamily: 'Helvetica-Bold' }}>{r.quote.reference}</Text>
            <View style={{ flex: col.name }}><Text style={{ fontFamily: 'Helvetica-Bold' }}>{r.quote.customer.name}</Text><Text style={{ color: C.muted, fontSize: 7.5 }}>{r.quote.customer.eventType}{r.hasCosts ? '' : ' · no costs entered'}</Text></View>
            <Text style={{ flex: col.date }}>{formatEventDates(quoteDates(r.quote.customer))}</Text>
            <Text style={{ flex: col.rev, textAlign: 'right' }}>{plain(r.revenue)}</Text><Text style={{ flex: col.est, textAlign: 'right' }}>{plain(r.estimatedCosts)}</Text><Text style={{ flex: col.act, textAlign: 'right' }}>{plain(r.costs)}</Text>
            <Text style={{ flex: col.prof, textAlign: 'right', fontFamily: 'Helvetica-Bold', color: tone(r.profit) }}>{plain(r.profit)}</Text><Text style={{ flex: col.mar, textAlign: 'right' }}>{marginText(r.margin)}</Text>
          </View>
        ))}
        <View style={s.total} wrap={false}>
          <Text style={{ flex: col.bill + col.name + col.date, fontFamily: 'Helvetica-Bold' }}>Total</Text>
          <Text style={{ flex: col.rev, textAlign: 'right', fontFamily: 'Helvetica-Bold' }}>{plain(sum.revenue)}</Text><Text style={{ flex: col.est, textAlign: 'right', fontFamily: 'Helvetica-Bold' }}>{plain(est)}</Text><Text style={{ flex: col.act, textAlign: 'right', fontFamily: 'Helvetica-Bold' }}>{plain(sum.costs)}</Text>
          <Text style={{ flex: col.prof, textAlign: 'right', fontFamily: 'Helvetica-Bold', color: tone(sum.profit) }}>{plain(sum.profit)}</Text><Text style={{ flex: col.mar, textAlign: 'right', fontFamily: 'Helvetica-Bold' }}>{marginText(sum.margin)}</Text>
        </View>
        <Text style={s.note}>Revenue excludes GST collected. Only booked events are included. Events with no costs entered show full revenue as profit. All amounts in INR.</Text>
        <Footer business={business} />
      </Page>
    </Document>
  );
}

/** One event's profit & loss statement. */
export function EventPnLDocument({ quote, business }: { quote: Quote; business: BusinessProfile }) {
  const p = quoteProfit(quote);
  const pr = quote.pricing;
  const lines = quoteCosts(quote);
  const guests = quote.customer.guests;
  const col = { cat: 1.6, item: 2.6, est: 1.2, act: 1.2, var: 1.2, paid: 0.9 };
  return (
    <Document title={`Event P&L ${quote.reference}`} author={business.name} creator="Eventora OS">
      <Page size="A4" style={s.page}>
        <View style={s.head}><Text style={s.title}>Event profit & loss</Text><Text style={s.sub}>{quote.reference} · {quote.customer.name} · {quote.customer.eventType} · {formatEventDates(quoteDates(quote.customer))}</Text></View>
        <View style={s.stats}>
          {[['Revenue (ex-GST)', money(p.revenue)], ['Actual costs', money(p.costs)], ['Net profit', money(p.profit)], ['Margin', marginText(p.margin)]].map(([l, v], i, a) => (
            <View key={l} style={[s.stat, i === a.length - 1 ? { marginRight: 0 } : {}]}><Text style={s.statLabel}>{l}</Text><Text style={[s.statValue, l === 'Net profit' ? { color: tone(p.profit) } : {}]}>{v}</Text></View>
          ))}
        </View>

        <Text style={s.h2}>Revenue</Text>
        {[['Bill subtotal', pr.subtotal], ...(pr.discountEnabled && (pr.discountAmount ?? 0) > 0 ? [['Discount', -(pr.discountAmount ?? 0)]] : []), ...(pr.gstEnabled ? [['GST collected (not income)', pr.gstAmount]] : []), ['Bill grand total', pr.grandTotal]].map(([l, v]) => (
          <View key={String(l)} style={s.row} wrap={false}><Text style={{ flex: 3 }}>{l}</Text><Text style={{ flex: 1.4, textAlign: 'right' }}>{money(Number(v))}</Text></View>
        ))}
        <View style={s.total} wrap={false}><Text style={{ flex: 3, fontFamily: 'Helvetica-Bold' }}>Revenue after GST</Text><Text style={{ flex: 1.4, textAlign: 'right', fontFamily: 'Helvetica-Bold' }}>{money(p.revenue)}</Text></View>

        <Text style={s.h2}>Expenses: estimated vs actual</Text>
        <View style={s.thead} wrap={false}>
          <Text style={[s.th, { flex: col.cat }]}>Category</Text><Text style={[s.th, { flex: col.item }]}>Item</Text><Text style={[s.th, { flex: col.est, textAlign: 'right' }]}>Estimated</Text>
          <Text style={[s.th, { flex: col.act, textAlign: 'right' }]}>Actual</Text><Text style={[s.th, { flex: col.var, textAlign: 'right' }]}>Over / under</Text><Text style={[s.th, { flex: col.paid, textAlign: 'center' }]}>Paid</Text>
        </View>
        {lines.length === 0 ? <View style={s.row}><Text style={{ color: C.muted }}>No expenses have been entered for this event.</Text></View> : lines.map((c) => {
          const est = lineEstimate(c); const spent = Number(c.amount) > 0; const over = spent ? (Number(c.amount) || 0) - est : 0;
          return (
            <View key={c.id} style={s.row} wrap={false}>
              <Text style={{ flex: col.cat }}>{categoryMeta(c.category).label}</Text><Text style={{ flex: col.item }}>{c.label}</Text>
              <Text style={{ flex: col.est, textAlign: 'right' }}>{plain(est)}</Text><Text style={{ flex: col.act, textAlign: 'right', fontFamily: 'Helvetica-Bold', color: spent ? C.ink : C.muted }}>{spent ? plain(c.amount) : '-'}</Text>
              <Text style={{ flex: col.var, textAlign: 'right', color: over > 0 ? C.red : over < 0 ? C.green : C.muted }}>{over === 0 ? '-' : `${over > 0 ? '+' : '-'}${plain(Math.abs(over))}`}</Text>
              <Text style={{ flex: col.paid, textAlign: 'center', color: c.paid === false ? C.amber : C.muted }}>{!spent ? 'Planned' : c.paid === false ? 'To pay' : 'Paid'}</Text>
            </View>
          );
        })}
        <View style={s.total} wrap={false}>
          <Text style={{ flex: col.cat + col.item, fontFamily: 'Helvetica-Bold' }}>Total expenses</Text>
          <Text style={{ flex: col.est, textAlign: 'right', fontFamily: 'Helvetica-Bold' }}>{plain(p.estimatedCosts)}</Text><Text style={{ flex: col.act, textAlign: 'right', fontFamily: 'Helvetica-Bold' }}>{plain(p.costs)}</Text>
          <Text style={{ flex: col.var, textAlign: 'right', fontFamily: 'Helvetica-Bold', color: p.variance > 0 ? C.red : C.green }}>{p.variance === 0 ? '-' : `${p.variance > 0 ? '+' : '-'}${plain(Math.abs(p.variance))}`}</Text><Text style={{ flex: col.paid }} />
        </View>

        <Text style={s.h2}>Result</Text>
        {[['Net profit (actual)', money(p.profit)], ['Profit if costs match the estimate', money(p.estimatedProfit)], ['Profit margin', marginText(p.margin)], ...(guests > 0 ? [['Cost per guest', money(p.costs / guests)], ['Revenue per guest', money(p.revenue / guests)]] : []), ...(p.planned > 0 ? [['Planned, not spent yet', money(p.planned)]] : []), ...(p.toPay > 0 ? [['Expenses still to be paid to vendors', money(p.toPay)]] : [])].map(([l, v]) => (
          <View key={String(l)} style={s.row} wrap={false}><Text style={{ flex: 3 }}>{l}</Text><Text style={{ flex: 1.4, textAlign: 'right', fontFamily: 'Helvetica-Bold' }}>{v}</Text></View>
        ))}
        <Text style={s.note}>Internal document for the business owner. Over / under compares only items already spent. Revenue excludes GST. Categories: {COST_CATEGORIES.map((c) => c.label).join(', ')}.</Text>
        <Footer business={business} />
      </Page>
    </Document>
  );
}
