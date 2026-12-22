import { useState, type ReactNode } from 'react';
import { Link } from 'wouter';
import { Menu as Burger, X } from 'lucide-react';
import { Brand } from '@/components/Logo';
import { ContactButtons, PublicFooter } from '@/components/PublicChrome';
import { ACCESS_MESSAGE, SITE } from '@/lib/siteContact';
import { DEMOS, Workflow } from './landingDemos';
import './landing.css';

// Hash routing owns the URL, so section links scroll instead of using #anchors.
const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
const NAV = [['product', 'Product'], ['features', 'Features'], ['how', 'How it works'], ['solutions', 'Solutions'], ['contact', 'Contact']];

const PROBLEMS: [string, string][] = [
  ['Booking details live in diaries and chats', 'One calendar that blocks booked time'],
  ['Quotations are typed out by hand', 'Pick services and share a branded PDF'],
  ['Pending payments get forgotten', 'Received and balance shown on every bill'],
  ['Profit is a guess after the event', 'Expenses and margin for each event'],
  ['Staff see too much or too little', 'Owner and employee access'],
];
const AUDIENCE: [string, string][] = [
  ['Banquet halls', 'Date and time clash checks, quotations and advance tracking.'],
  ['Party plots', 'Multi-date events on one calendar, with dues per bill.'],
  ['Restaurants', 'Per-plate pricing for functions and private dining.'],
  ['Event venues', 'Your own catalog and rates, with profit by event type.'],
];
const ONBOARD: [string, string][] = [['Request access', 'Send your venue details or book a demo.'], ['See it with our team', 'We call you and walk you through the product.'], ['Go live', 'After approval we create your owner login.']];

const CTAs = ({ center = false }: { center?: boolean }) => (
  <div className={`mt-8 flex flex-wrap gap-3 ${center ? 'justify-center' : ''}`}><Link href="/request-access" className="btn">Request access</Link><Link href="/book-demo" className="btn line">Book a demo</Link></div>
);
const Flow = ({ items }: { items: string[] }) => (
  <div className="mt-6 flex flex-col items-stretch gap-3 md:flex-row md:items-center">
    {items.map((x, i) => <Frag key={x}>{i > 0 && <span className="link hidden md:block" />}<span className="rounded-lg border px-4 py-3 text-center text-sm font-semibold" style={{ borderColor: '#d2a45677', background: '#263750' }}>{x}</span></Frag>)}
  </div>
);
const Frag = ({ children }: { children: ReactNode }) => <>{children}</>;

export function Landing() {
  const [open, setOpen] = useState(false);
  const links = NAV.map(([id, label]) => <button key={id} type="button" className="py-2 text-sm text-[#AAB8CC] hover:text-white" onClick={() => { setOpen(false); go(id); }}>{label}</button>);
  return (
    <div className="lp min-h-dvh">
      <header className="sticky top-0 z-30 border-b text-white" style={{ background: '#091326', borderColor: '#d2a45644' }}>
        <div className="wrap flex h-[72px] items-center justify-between gap-3 px-4">
          <Brand subtitle="Venue & event operations" onDark />
          <nav className="hidden gap-7 lg:flex" aria-label="Main">{links}</nav>
          <div className="flex items-center gap-3 sm:gap-4">
            <a href={`tel:${SITE.phoneTel}`} className="hidden items-center gap-2 text-sm text-[#DCE6F5] transition-colors hover:text-[#E7B64F] xl:flex">{SITE.phoneDisplay}</a>
            <span className="hidden h-6 w-px bg-white/20 xl:block" />
            <Link href="/book-demo" className="hidden text-sm text-[#DCE6F5] transition-colors hover:text-[#E7B64F] md:block">Book a demo</Link>
            <span className="hidden h-6 w-px bg-white/20 md:block" />
            <Link href="/login" className="hidden text-sm text-[#DCE6F5] transition-colors hover:text-[#E7B64F] sm:block">Sign in</Link>
            <span className="hidden sm:block"><Link href="/request-access" className="btn">Request access <span aria-hidden="true">→</span></Link></span>
            <button type="button" className="lg:hidden" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Menu">{open ? <X /> : <Burger />}</button>
          </div>
        </div>
        {open && <nav className="flex flex-col items-start gap-1 px-5 pb-4 lg:hidden" aria-label="Mobile">{links}<a href={`tel:${SITE.phoneTel}`} className="py-2 text-sm">{SITE.phoneDisplay}</a><Link href="/book-demo" className="py-2 text-sm">Book a demo</Link><Link href="/login" className="py-2 text-sm">Sign in</Link><Link href="/request-access" className="btn mt-2">Request access →</Link></nav>}
      </header>

      <section id="product" className="dark">
        <div className="wrap two">
          <div>
            <h1>Run your venue from <span className="gold">one calm dashboard.</span></h1>
            <p className="muted mt-5 max-w-lg text-lg leading-relaxed">Quotations, bookings, payments, profit and your team in one secure workspace, with a full record of everything that happens.</p>
            <CTAs />
            <p className="muted mt-4 text-sm">Already a customer? <Link href="/login" className="underline">Sign in</Link></p>
          </div>
          <div className="win in" role="img" aria-label="Sample dashboard with bookings, revenue and a payment notice">
            <div className="bar"><b>Dashboard</b><span style={{ color: '#AAB8CC' }}>Sample data</span></div>
            <div className="space-y-3 p-4">
              <div className="grid grid-cols-7 gap-1.5 text-center text-xs">{Array.from({ length: 28 }, (_, i) => { const b = [4, 11, 12, 19, 25].includes(i); return <span key={i} className="in rounded py-1.5" style={{ animationDelay: `${0.3 + i * 0.02}s`, background: b ? '#1D3765' : '#F4F6FA', color: b ? '#fff' : '#56657f' }}>{i + 1}</span>; })}</div>
              <div className="in row" style={{ animationDelay: '1s' }}><span>Revenue this month</span><b>₹8,40,000</b></div>
              <div className="in row" style={{ animationDelay: '1.4s' }}><span>Wedding reception, 400 guests</span><b>Booked</b></div>
              <div className="toast" style={{ animationDelay: '2s' }}>✓ Advance received</div>
            </div>
          </div>
        </div>
      </section>

      <section style={{ background: '#F4F6FA' }}>
        <div className="wrap">
          <h2>Less chasing, clearer numbers</h2>
          <dl className="mt-8 divide-y divide-[#d9e0ec]">{PROBLEMS.map(([p, s]) => <div key={p} className="grid gap-1 py-4 md:grid-cols-2"><dt className="muted">{p}</dt><dd className="font-semibold">{s}</dd></div>)}</dl>
        </div>
      </section>

      <section id="features">
        <div className="wrap"><h2>See how the work gets done</h2>{DEMOS.map((d, i) => <Workflow key={d.screen} demo={d} flip={i % 2 === 1} />)}</div>
      </section>

      <section className="dark">
        <div className="wrap">
          <h2>One record, <span className="gold">connected all the way</span></h2>
          <p className="muted mt-3">Each step uses the same bill, so you never type the details twice.</p>
          <Flow items={['Enquiry', 'Quotation', 'Booking and calendar', 'Payments', 'Expenses', 'Reports']} />
          <p className="muted mt-6 text-sm">Around it: your price catalog, team access, branches and the activity log.</p>
        </div>
      </section>

      <section id="solutions">
        <div className="wrap">
          <h2>Made for places that host events</h2>
          <div className="mt-8 grid gap-x-10 gap-y-8 sm:grid-cols-2">{AUDIENCE.map(([t, d]) => <div key={t} className="border-t-2 pt-4" style={{ borderColor: '#D2A456' }}><h3 className="text-lg font-semibold">{t}</h3><p className="muted mt-1">{d}</p></div>)}</div>
        </div>
      </section>

      <section id="how" style={{ background: '#E8F1FF' }}>
        <div className="wrap">
          <h2>How you get started</h2>
          <ol className="mt-8 grid gap-8 md:grid-cols-3">{ONBOARD.map(([t, d], i) => <li key={t}><span className="text-3xl font-semibold" style={{ color: '#1D3765' }}>{i + 1}</span><h3 className="mt-2 font-semibold">{t}</h3><p className="muted mt-1">{d}</p></li>)}</ol>
        </div>
      </section>

      <section id="contact" className="dark text-center">
        <div className="wrap">
          <h2>Bring every part of your venue <span className="gold">together.</span></h2>
          <p className="muted mt-4">Manage your bookings, operations and business from one connected workspace.</p>
          <CTAs center />
          <p className="muted mx-auto mt-8 max-w-2xl text-sm">{ACCESS_MESSAGE}</p>
          <p className="mt-3 text-sm"><a href={`tel:${SITE.phoneTel}`}>{SITE.phoneDisplay}</a><br /><a href={`mailto:${SITE.email}`} className="break-all">{SITE.email}</a></p>
          <ContactButtons onDark className="mt-5 justify-center" />
        </div>
      </section>
      <PublicFooter />
    </div>
  );
}
