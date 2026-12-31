import { Link } from 'wouter';
import { EnquiryLinks } from '@/components/EnquiryLinks';
import { Card, CardHeader, Spinner } from '@/components/ui';
import { usePermissions, useQuotes, useSession } from '@/lib/api';
import { useBranchScope } from '@/lib/branch';
import { fmtDate, inr } from '@/lib/format';

/** Daily desk: share the enquiry link, call new enquiries, collect pending payments. The database limits employees to their branch. */
export function Desk() {
  const { isAdmin } = useSession();
  const { permissions } = usePermissions();
  const { filter } = useBranchScope();
  const { data: all = [], isLoading } = useQuotes();
  if (isLoading) return <Spinner label="Loading" />;
  const quotes = filter(all);
  const fresh = quotes.filter((q) => q.status === 'draft');
  const due = quotes.filter((q) => q.status === 'confirmed' && (q.pricing.balanceDue ?? 0) > 0);
  const row = (q: (typeof quotes)[number], note: string) => (
    <li key={q.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
      <Link href={`/admin/quotes/${encodeURIComponent(q.reference)}`} className="min-w-0 flex-1"><strong className="block text-text">{q.customer.name}</strong><span className="text-xs text-text-secondary">{note}</span></Link>
      <a href={`tel:${q.customer.mobile}`} className="font-semibold text-gold">Call</a>
      <a href={`https://wa.me/91${q.customer.mobile.replace(/\D/g, '').slice(-10)}`} target="_blank" rel="noreferrer" className="font-semibold text-gold">WhatsApp</a>
    </li>
  );
  return (
    <div className="space-y-6">
      <details className="rounded-xl border border-border bg-surface p-4"><summary className="cursor-pointer text-sm font-semibold text-gold">Show enquiry links</summary><div className="mt-4"><EnquiryLinks /></div></details>
      <Card><CardHeader title={`New enquiries (${fresh.length})`} subtitle="Call and complete the quotation" />
        <ul className="divide-y divide-border/60">{fresh.length ? fresh.map((q) => row(q, `${q.customer.eventType} · received ${fmtDate(q.createdAt.slice(0, 10))}`)) : <li className="px-5 py-4 text-sm text-text-secondary">No new enquiries.</li>}</ul></Card>
      {(isAdmin || permissions.staffDues) && (
        <Card><CardHeader title={`Payments to collect (${due.length})`} subtitle={inr(due.reduce((n, q) => n + (q.pricing.balanceDue ?? 0), 0))} />
          <ul className="divide-y divide-border/60">{due.length ? due.map((q) => row(q, `${q.reference} · balance ${inr((q.pricing.balanceDue ?? 0))}`)) : <li className="px-5 py-4 text-sm text-text-secondary">Nothing pending.</li>}</ul></Card>
      )}
    </div>
  );
}
