import { createElement } from 'react';
import type { BusinessProfile, Invoice, PaymentSettings, Quote } from '@/lib/types';
import type { BillKind } from './BillDocument';
import { whatsappLink } from '@/lib/settings';

// The PDF engine is large, so it is only downloaded the first time someone actually creates a PDF.
async function render(element: React.ReactElement): Promise<Blob> {
  const { pdf } = await import('@react-pdf/renderer');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return pdf(element as any).toBlob();
}

export async function buildBillBlob(quote: Quote, business: BusinessProfile, payment: PaymentSettings, kind: BillKind): Promise<Blob> {
  const { BillDocument } = await import('./BillDocument');
  return render(createElement(BillDocument, { quote, business, payment, kind }));
}

export async function buildReportBlob(title: string, quotes: Quote[], business: BusinessProfile): Promise<Blob> {
  const { ReportDocument } = await import('./ReportDocument');
  return render(createElement(ReportDocument, { title, quotes, business }));
}

export async function buildProfitReportBlob(title: string, quotes: Quote[], business: BusinessProfile): Promise<Blob> {
  const { ProfitReportDocument } = await import('./ProfitReportDocument');
  return render(createElement(ProfitReportDocument, { title, quotes, business }));
}

export async function buildEventPnLBlob(quote: Quote, business: BusinessProfile): Promise<Blob> {
  const { EventPnLDocument } = await import('./ProfitReportDocument');
  return render(createElement(EventPnLDocument, { quote, business }));
}

export async function buildInvoiceBlob(invoice: Invoice): Promise<Blob> {
  const { InvoiceDocument } = await import('./InvoiceDocument');
  return render(createElement(InvoiceDocument, { invoice }));
}

export const invoiceFileName = (i: Invoice) => `invoice-${i.number.replace(/[^A-Za-z0-9-]/g, '')}.pdf`;

export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function openBlob(blob: Blob) {
  const url = URL.createObjectURL(blob);
  const w = window.open(url, '_blank');
  if (!w) saveBlob(blob, 'document.pdf');
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export const billFileName = (quote: Quote, kind: BillKind) =>
  `${kind === 'invoice' ? 'Invoice' : 'Quotation'}-${quote.reference}-${quote.customer.name.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')}.pdf`;

export type WhatsAppResult = 'shared' | 'opened' | 'blocked';

/**
 * Sends a PDF to a customer on WhatsApp.
 *  - Phone / tablet: opens the share sheet with the PDF already attached; the person picks WhatsApp and the customer's chat.
 *  - Computer: saves the PDF, opens the customer's WhatsApp chat with the message typed, and the person drags the PDF in (or presses the clip button).
 * (A fully automatic send with no tap at all needs the paid WhatsApp Business API, which a browser app cannot do on its own.)
 */
export async function sendPdfOnWhatsApp(blob: Blob, filename: string, mobile: string, message: string): Promise<WhatsAppResult> {
  const file = new File([blob], filename, { type: 'application/pdf' });
  const touch = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  if (touch && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], text: message }); return 'shared'; }
    catch (e) { if (e instanceof DOMException && e.name === 'AbortError') return 'shared'; }
  }
  saveBlob(blob, filename);
  const w = window.open(whatsappLink(mobile, message), '_blank');
  return w ? 'opened' : 'blocked';
}

export const whatsappResultText = (r: WhatsAppResult) =>
  r === 'opened' ? 'The PDF was saved and the customer’s WhatsApp chat is open. Attach the PDF from your downloads (clip button) and press Send.'
    : r === 'blocked' ? 'Your browser blocked the WhatsApp window. Allow pop-ups and try again. The PDF was saved.'
      : 'Choose WhatsApp and the customer’s chat to send the PDF.';
