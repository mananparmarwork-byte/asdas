/**
 * Eventora OS — printable quotation / invoice (real PDF, built with @react-pdf/renderer).
 *
 * THE WHOLE PDF LAYOUT LIVES IN THIS ONE FILE.
 * Want a different layout? Edit `styles` and the JSX below — nothing else in the app needs to change.
 * Uses the built-in PDF fonts (Helvetica / Times) so nothing has to be downloaded; money is written as "INR 1,25,000.00".
 */
import { Document, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import { amountInWords, fmtDate, fmtTime, formatEventDates } from '@/lib/format';
import { scheduleLines, timeText, durationText } from '@/lib/booking';
import { quoteAdvance, quoteDates, discountLabel } from '@/lib/pricing';
import type { BusinessProfile, PaymentSettings, Quote, QuoteService } from '@/lib/types';

export type BillKind = 'quotation' | 'invoice';

const C = {
  ink: '#1C2434', inkSoft: '#2B3550', gold: '#A8814A', goldBright: '#C9A56B', goldSoft: '#F4ECDD', cream: '#FBF8F3', ivory: '#FBF8F3',
  muted: '#7B7568', line: '#E9E2D6', white: '#FFFFFF', green: '#3F7D5B', red: '#B04A4F',
};
const SERIF = 'Times-Roman';
const SERIF_BOLD = 'Times-Bold';

const s = StyleSheet.create({
  page: { paddingTop: 0, paddingBottom: 60, paddingHorizontal: 0, fontFamily: 'Helvetica', fontSize: 9, color: C.ink, backgroundColor: C.white },
  topStrip: { position: 'absolute', top: 0, left: 0, right: 0, height: 5, backgroundColor: C.goldBright },
  band: { paddingHorizontal: 40, paddingTop: 38, paddingBottom: 18, flexDirection: 'row', justifyContent: 'space-between' },
  rule: { marginHorizontal: 40, flexDirection: 'row', alignItems: 'center' },
  ruleGold: { width: 54, height: 2, backgroundColor: C.goldBright },
  ruleLine: { flex: 1, height: 0.7, backgroundColor: C.line },
  brandRow: { flexDirection: 'row', alignItems: 'center' },
  mark: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.goldSoft, borderWidth: 1, borderColor: C.goldBright, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  bar: { height: 2.6, borderRadius: 2, backgroundColor: C.gold, marginVertical: 1.8 },
  bizName: { fontFamily: SERIF_BOLD, fontSize: 21, color: C.ink },
  bizTag: { fontSize: 7.5, color: C.gold, letterSpacing: 2, textTransform: 'uppercase', marginTop: 3 },
  bizMeta: { fontSize: 8, color: C.muted, marginTop: 9, lineHeight: 1.5, maxWidth: 260 },
  docType: { fontFamily: SERIF, fontSize: 22, color: C.gold, textAlign: 'right', letterSpacing: 4 },
  docMetaRow: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 4 },
  docMetaLabel: { fontSize: 7.5, color: C.muted, marginRight: 8, width: 62, textAlign: 'right', letterSpacing: 1, textTransform: 'uppercase' },
  docMetaValue: { fontSize: 9, color: C.ink, fontFamily: 'Helvetica-Bold', width: 96, textAlign: 'right' },
  body: { paddingHorizontal: 40, paddingTop: 20 },
  twoCol: { flexDirection: 'row' },
  box: { flex: 1, backgroundColor: C.cream, borderRadius: 8, padding: 13, borderWidth: 0.8, borderColor: C.line },
  boxLabel: { fontSize: 7, color: C.gold, letterSpacing: 2, textTransform: 'uppercase', fontFamily: 'Helvetica-Bold', marginBottom: 7 },
  boxName: { fontFamily: SERIF_BOLD, fontSize: 13, marginBottom: 4, color: C.ink },
  line: { fontSize: 9, color: C.ink, lineHeight: 1.5 },
  lineMuted: { fontSize: 9, color: C.muted, lineHeight: 1.55 },
  kv: { flexDirection: 'row', marginBottom: 2.5 },
  k: { width: 62, color: C.muted, fontSize: 9 },
  v: { flex: 1, fontSize: 9, fontFamily: 'Helvetica-Bold', color: C.ink },
  thead: { flexDirection: 'row', paddingVertical: 7, paddingHorizontal: 8, marginTop: 20, borderBottomWidth: 1.2, borderBottomColor: C.gold },
  th: { color: C.ink, fontSize: 7, fontFamily: 'Helvetica-Bold', letterSpacing: 1.6, textTransform: 'uppercase' },
  catRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: C.goldSoft, paddingVertical: 5.5, paddingHorizontal: 8, marginTop: 9, borderRadius: 4 },
  catName: { fontFamily: SERIF_BOLD, fontSize: 10.5, color: C.ink },
  catTotal: { fontFamily: 'Helvetica-Bold', fontSize: 9, color: C.gold },
  row: { flexDirection: 'row', paddingVertical: 6.5, paddingHorizontal: 8, borderBottomWidth: 0.6, borderBottomColor: C.line },
  cName: { flex: 5.2, paddingRight: 8 },
  cRate: { flex: 2.2, textAlign: 'right' },
  cQty: { flex: 1.5, textAlign: 'right' },
  cAmt: { flex: 2.2, textAlign: 'right' },
  itemName: { fontFamily: 'Helvetica-Bold', fontSize: 9.2, color: C.ink },
  itemDesc: { fontSize: 7.8, color: C.muted, marginTop: 1.5, lineHeight: 1.4 },
  summaryWrap: { flexDirection: 'row', marginTop: 20 },
  summaryLeft: { flex: 1, paddingRight: 20 },
  summaryRight: { width: 224 },
  totRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3.5, paddingHorizontal: 4 },
  totLabel: { color: C.muted, fontSize: 9 },
  totValue: { fontSize: 9, fontFamily: 'Helvetica-Bold', color: C.ink },
  grand: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: C.ink, borderRadius: 8, paddingVertical: 10, paddingHorizontal: 12, marginTop: 7 },
  grandLabel: { color: C.goldBright, fontFamily: 'Helvetica-Bold', fontSize: 8, letterSpacing: 1.8, textTransform: 'uppercase' },
  grandValue: { color: C.white, fontFamily: SERIF_BOLD, fontSize: 14 },
  balance: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderWidth: 1, borderColor: C.goldBright, borderRadius: 8, paddingVertical: 8, paddingHorizontal: 12, marginTop: 6, backgroundColor: C.goldSoft },
  words: { backgroundColor: C.cream, borderRadius: 8, borderWidth: 0.8, borderColor: C.line, padding: 12 },
  wordsLabel: { fontSize: 7, color: C.gold, letterSpacing: 2, textTransform: 'uppercase', fontFamily: 'Helvetica-Bold', marginBottom: 4 },
  wordsText: { fontFamily: 'Times-Italic', fontSize: 11, lineHeight: 1.4, color: C.inkSoft },
  heading: { fontFamily: 'Helvetica-Bold', fontSize: 7.5, color: C.gold, letterSpacing: 2, textTransform: 'uppercase', marginBottom: 7 },
  terms: { marginTop: 22, paddingTop: 12, borderTopWidth: 0.7, borderTopColor: C.line },
  termRow: { flexDirection: 'row', marginBottom: 3 },
  termNo: { width: 14, color: C.gold, fontFamily: 'Helvetica-Bold', fontSize: 8 },
  termText: { flex: 1, fontSize: 8, color: C.muted, lineHeight: 1.5 },
  footer: { position: 'absolute', left: 40, right: 40, bottom: 24, borderTopWidth: 0.7, borderTopColor: C.goldBright, paddingTop: 7, flexDirection: 'row', justifyContent: 'space-between' },
  footerText: { fontSize: 7.5, color: C.muted },
});

const money = (n: number) => `INR ${new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number.isFinite(n) ? n : 0)}`;
const plain = (n: number) => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Number.isFinite(n) ? n : 0);

function rateText(service: QuoteService) {
  if (service.pricingType === 'perPerson') return `${plain(service.unitPrice)} / plate`;
  if (service.pricingType === 'perUnit') return `${plain(service.unitPrice)} / unit`;
  return `${plain(service.unitPrice)}`;
}
function qtyText(service: QuoteService, guests: number) {
  if (service.pricingType === 'perPerson') return `${plain(guests)}`;
  if (service.pricingType === 'perUnit') return `${service.quantity}`;
  return '1';
}

function groupServices(services: QuoteService[]) {
  const groups: { name: string; items: QuoteService[] }[] = [];
  services.forEach((svc) => {
    const g = groups.find((x) => x.name === svc.category);
    if (g) g.items.push(svc); else groups.push({ name: svc.category || 'Services', items: [svc] });
  });
  return groups;
}

/** `payment` and `qr` are accepted for compatibility but the bill no longer prints payment details or a QR code. */
export type BillProps = { quote: Quote; business: BusinessProfile; payment?: PaymentSettings; kind: BillKind; qr?: string };

export function BillDocument({ quote, business, kind }: BillProps) {
  const { customer, pricing } = quote;
  const dates = quoteDates(customer);
  const advance = quoteAdvance(pricing);
  const taxable = pricing.subtotal - (pricing.discountEnabled ? pricing.discountAmount ?? 0 : 0);
  const showGst = pricing.gstEnabled && pricing.gstAmount > 0;
  const half = pricing.gstRate / 2;
  const groups = groupServices(quote.services);
  const schedule = scheduleLines(dates, customer.eventSlots);
  const termLines = business.terms.split('\n').map((t) => t.trim()).filter(Boolean);
  const docTitle = kind === 'invoice' ? 'INVOICE' : 'QUOTATION';
  const timeIssued = fmtTime(quote.createdAt);
  const addressLines = business.address.split('\n').map((l) => l.trim()).filter(Boolean);
  const contact = [business.phone && `Tel: ${business.phone}`, business.email, business.website].filter(Boolean).join('  |  ');

  return (
    <Document title={`${docTitle} ${quote.reference}`} author={business.name} subject={`${docTitle} for ${customer.name}`} creator="Eventora OS">
      <Page size="A4" style={s.page}>
        {/* ---- header ---- */}
        <View style={s.topStrip} fixed />
        <View style={s.band}>
          <View>
            <View style={s.brandRow}>
              {business.logo ? (
                <Image src={business.logo} style={{ width: 42, height: 42, objectFit: 'contain', marginRight: 12 }} />
              ) : (
                <View style={s.mark}>
                  <View style={[s.bar, { width: 16 }]} /><View style={[s.bar, { width: 10 }]} /><View style={[s.bar, { width: 16 }]} />
                </View>
              )}
              <View>
                <Text style={s.bizName}>{business.name}</Text>
                {business.tagline ? <Text style={s.bizTag}>{business.tagline}</Text> : null}
              </View>
            </View>
            <Text style={s.bizMeta}>
              {[...addressLines, contact, (pricing.gstNumber || business.gstin) && pricing.gstNumberVisible !== false ? `GSTIN: ${pricing.gstNumber || business.gstin}` : ''].filter(Boolean).join('\n')}
            </Text>
          </View>
          <View>
            <Text style={s.docType}>{docTitle}</Text>
            <View style={[s.docMetaRow, { marginTop: 12 }]}><Text style={s.docMetaLabel}>No.</Text><Text style={s.docMetaValue}>{quote.reference}</Text></View>
            <View style={s.docMetaRow}><Text style={s.docMetaLabel}>Date</Text><Text style={s.docMetaValue}>{fmtDate(quote.createdAt)}</Text></View>
            {timeIssued ? <View style={s.docMetaRow}><Text style={s.docMetaLabel}>Time</Text><Text style={s.docMetaValue}>{timeIssued}</Text></View> : null}
          </View>
        </View>
        <View style={s.rule}><View style={s.ruleGold} /><View style={s.ruleLine} /></View>

        <View style={s.body}>
          {/* ---- parties ---- */}
          <View style={s.twoCol}>
            <View style={[s.box, { marginRight: 10 }]}>
              <Text style={s.boxLabel}>Billed to</Text>
              <Text style={s.boxName}>{customer.name}</Text>
              <Text style={s.lineMuted}>Mobile: {customer.mobile}</Text>
              {customer.gstNumber && pricing.customerGstNumberVisible !== false ? <Text style={s.lineMuted}>GSTIN: {customer.gstNumber}</Text> : null}
              {customer.panNumber && pricing.customerPanVisible !== false ? <Text style={s.lineMuted}>PAN: {customer.panNumber}</Text> : null}
            </View>
            <View style={s.box}>
              <Text style={s.boxLabel}>Event details</Text>
              <View style={s.kv}><Text style={s.k}>Occasion</Text><Text style={s.v}>{customer.eventType}</Text></View>
              <View style={s.kv}><Text style={s.k}>{dates.length > 1 ? 'Dates' : 'Date'}</Text><Text style={s.v}>{formatEventDates(dates)}</Text></View>
              {schedule.map((l) => (
                <View key={l.date} style={s.kv}>
                  <Text style={s.k}>{dates.length > 1 ? fmtDate(l.date, { day: '2-digit', month: 'short' }) : 'Time'}</Text>
                  <Text style={s.v}>{l.text}{durationText(customer.eventSlots?.[l.date]) && timeText(customer.eventSlots?.[l.date]) ? `  (${durationText(customer.eventSlots?.[l.date])})` : ''}</Text>
                </View>
              ))}
              <View style={s.kv}><Text style={s.k}>Guests</Text><Text style={s.v}>{plain(customer.guests)}</Text></View>
            </View>
          </View>

          {/* ---- items ---- */}
          <View style={s.thead}>
            <Text style={[s.th, s.cName]}>Description</Text>
            <Text style={[s.th, s.cRate]}>Rate (INR)</Text>
            <Text style={[s.th, s.cQty]}>Qty</Text>
            <Text style={[s.th, s.cAmt]}>Amount (INR)</Text>
          </View>
          {groups.map((g) => (
            <View key={g.name}>
              <View style={s.catRow} wrap={false}>
                <Text style={s.catName}>{g.name}</Text>
                <Text style={s.catTotal}>{plain(g.items.reduce((a, i) => a + i.total, 0))}</Text>
              </View>
              {g.items.map((item) => (
                <View key={item.id} style={s.row} wrap={false}>
                  <View style={s.cName}>
                    <Text style={s.itemName}>{item.name}</Text>
                    {item.description ? <Text style={s.itemDesc}>{item.description}</Text> : null}
                  </View>
                  <Text style={s.cRate}>{rateText(item)}</Text>
                  <Text style={s.cQty}>{qtyText(item, customer.guests)}</Text>
                  <Text style={[s.cAmt, { fontFamily: 'Helvetica-Bold' }]}>{plain(item.total)}</Text>
                </View>
              ))}
            </View>
          ))}

          {/* ---- totals ---- */}
          <View style={s.summaryWrap} wrap={false}>
            <View style={s.summaryLeft}>
              <View style={s.words}>
                <Text style={s.wordsLabel}>Amount in words</Text>
                <Text style={s.wordsText}>{amountInWords(pricing.grandTotal)}</Text>
              </View>
              {pricing.showCostPerGuest !== false && customer.guests > 0 ? (
                <Text style={[s.lineMuted, { marginTop: 8 }]}>Effective cost per guest: {money(pricing.costPerGuest)}</Text>
              ) : null}
            </View>
            <View style={s.summaryRight}>
              <View style={s.totRow}><Text style={s.totLabel}>Subtotal</Text><Text style={s.totValue}>{money(pricing.subtotal)}</Text></View>
              {pricing.discountEnabled && (pricing.discountAmount ?? 0) > 0 ? (
                <View style={s.totRow}><Text style={s.totLabel}>{discountLabel(pricing.discountPercent ?? 0, pricing.discountFlat ?? 0)}</Text><Text style={[s.totValue, { color: C.green }]}>- {money(pricing.discountAmount ?? 0)}</Text></View>
              ) : null}
              {showGst ? (
                <>
                  <View style={s.totRow}><Text style={s.totLabel}>Taxable amount</Text><Text style={s.totValue}>{money(taxable)}</Text></View>
                  {business.gstSplit ? (
                    <>
                      <View style={s.totRow}><Text style={s.totLabel}>CGST @ {half}%</Text><Text style={s.totValue}>{money(pricing.gstAmount / 2)}</Text></View>
                      <View style={s.totRow}><Text style={s.totLabel}>SGST @ {half}%</Text><Text style={s.totValue}>{money(pricing.gstAmount / 2)}</Text></View>
                    </>
                  ) : (
                    <View style={s.totRow}><Text style={s.totLabel}>GST @ {pricing.gstRate}%</Text><Text style={s.totValue}>{money(pricing.gstAmount)}</Text></View>
                  )}
                </>
              ) : null}
              <View style={s.grand}><Text style={s.grandLabel}>Grand total</Text><Text style={s.grandValue}>{money(pricing.grandTotal)}</Text></View>
              {advance.paid ? (
                <>
                  <View style={[s.totRow, { marginTop: 4 }]}><Text style={s.totLabel}>Received</Text><Text style={[s.totValue, { color: C.green }]}>- {money(advance.amount)}</Text></View>
                  <View style={s.balance}>
                    <Text style={[s.totLabel, { color: C.ink, fontFamily: 'Helvetica-Bold' }]}>{advance.balance > 0 ? 'Balance due' : 'Paid in full'}</Text>
                    <Text style={[s.totValue, { fontSize: 11, color: advance.balance > 0 ? C.red : C.green }]}>{money(advance.balance)}</Text>
                  </View>
                </>
              ) : null}
            </View>
          </View>

          {/* ---- terms ---- */}
          {termLines.length ? (
            <View style={s.terms} wrap={false}>
              <Text style={s.heading}>Terms & conditions</Text>
              {termLines.map((t, i) => (
                <View key={i} style={s.termRow}><Text style={s.termNo}>{i + 1}.</Text><Text style={s.termText}>{t}</Text></View>
              ))}
            </View>
          ) : null}
        </View>

        {/* ---- footer on every page ---- */}
        <View style={s.footer} fixed>
          <Text style={s.footerText}>{business.footerNote}</Text>
          <Text style={s.footerText} render={({ pageNumber, totalPages }) => `${quote.reference}  ·  Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}
