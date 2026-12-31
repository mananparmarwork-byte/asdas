import { Link } from 'wouter';

export const LEGAL_LINKS: { id: string; label: string }[] = [
  { id: 'privacy', label: 'Privacy' }, { id: 'terms', label: 'Terms' }, { id: 'cookies', label: 'Cookies' }, { id: 'dpa', label: 'Data processing' },
  { id: 'payment', label: 'Subscription & payment' }, { id: 'refund', label: 'Refund & cancellation' }, { id: 'support', label: 'Contact & support' },
];

/** The small row of legal links shown at the bottom of public pages. */
export function LegalLinks({ className = '' }: { className?: string }) {
  return <nav aria-label="Legal" className={`flex flex-wrap justify-center gap-x-4 gap-y-1 ${className}`}>{LEGAL_LINKS.map((l) => <Link key={l.id} href={`/legal/${l.id}`} className="hover:text-gold hover:underline">{l.label}</Link>)}</nav>;
}
