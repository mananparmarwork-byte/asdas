import { Link } from 'wouter';
import { ArrowRight, BarChart3, Bell, Building2, CalendarCheck, CheckCircle2, ClipboardList, FileText, History, Layers, ShieldCheck, Users, Wallet } from 'lucide-react';
import { Button } from '@/components/ui';
import { ContactButtons, PublicFooter, PublicHeader } from '@/components/PublicChrome';
import { ACCESS_MESSAGE, SITE } from '@/lib/siteContact';

const FEATURES = [
  { icon: FileText, title: 'Quotations & invoices', text: 'Pick services, watch the price build live and share a branded PDF or WhatsApp message in minutes.' },
  { icon: CalendarCheck, title: 'No double bookings', text: 'A live calendar shows free time on every date and blocks booked slots automatically.' },
  { icon: Wallet, title: 'Payments & dues', text: 'UPI QR, cash and bank, tracked against the right bill, with payment reminders.' },
  { icon: BarChart3, title: 'Profit & expenses', text: 'Estimated against actual costs, margin and cost per guest for every event.' },
  { icon: Building2, title: 'Branches, one login', text: 'Run several halls or outlets together while each keeps its own bills, staff and calendar.' },
  { icon: ShieldCheck, title: 'Private and secure', text: 'Two-step verification, automatic sign-out and data that only your own team can see.' },
];

const STEPS = [
  { n: '1', title: 'Tell us about your venue', text: 'Send the access request form, or book a demo at a time that suits you.' },
  { n: '2', title: 'We talk and show you around', text: 'Our team calls you, understands your needs and walks you through Eventora OS.' },
  { n: '3', title: 'Your workspace goes live', text: 'After approval we create your secure owner login and set up your business.' },
];

/** Abstract product picture: a calendar, a revenue chart and a few activity rows. Pure CSS, no images to load. */
function HeroArt() {
  const bars = [38, 56, 44, 72, 60, 88, 76];
  return (
    <div className="relative mx-auto w-full max-w-[520px]" aria-hidden="true">
      <div className="absolute -inset-6 rounded-[2rem] bg-gradient-to-br from-[#3478F6]/30 via-transparent to-[#6AA2FF]/20 blur-2xl" />
      <div className="relative rounded-3xl border border-white/15 bg-white/[0.07] p-4 shadow-[0_30px_80px_rgba(5,10,25,.55)] backdrop-blur-sm sm:p-5">
        <div className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-white/25" /><span className="size-2.5 rounded-full bg-white/25" /><span className="size-2.5 rounded-full bg-white/25" /></div>
        <div className="mt-4 grid grid-cols-5 gap-3">
          <div className="col-span-3 rounded-2xl bg-white p-4 text-[#172B4D]">
            <div className="flex items-center justify-between"><span className="text-[11px] font-semibold">December</span><span className="rounded-full bg-[#E7F6EF] px-2 py-0.5 text-[9px] font-semibold text-[#16A36A]">10 booked</span></div>
            <div className="mt-3 grid grid-cols-7 gap-1.5 text-center text-[9px] text-[#64748B]">
              {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i}>{d}</span>)}
              {Array.from({ length: 28 }, (_, i) => {
                const booked = [4, 5, 11, 12, 13, 18, 19, 20, 25, 26].includes(i);
                const hold = [8, 22].includes(i);
                return <span key={i} className={`grid aspect-square place-items-center rounded-md text-[9px] ${booked ? 'bg-[#3478F6] font-semibold text-white' : hold ? 'bg-[#FDF3E0] text-[#B7791F]' : 'bg-[#F1F4F9]'}`}>{i + 1}</span>;
              })}
            </div>
          </div>
          <div className="col-span-2 flex flex-col gap-3">
            <div className="rounded-2xl bg-[#3478F6] p-3.5 text-white"><p className="text-[9px] uppercase tracking-wider text-white/70">This month</p><p className="mt-1 text-xl font-semibold">₹8.4L</p><p className="text-[9px] text-white/70">collected</p></div>
            <div className="flex-1 rounded-2xl bg-white p-3.5">
              <p className="text-[9px] font-semibold text-[#64748B]">Revenue</p>
              <div className="mt-2 flex h-14 items-end gap-1">
                {bars.map((h, i) => <span key={i} className="flex-1 rounded-sm bg-gradient-to-t from-[#3478F6] to-[#8DB6FF]" style={{ height: `${h}%` }} />)}
              </div>
            </div>
          </div>
        </div>
        <div className="mt-3 space-y-2">
          {[['Wedding reception · 450 guests', 'Booked'], ['Corporate dinner · 120 guests', 'Quotation sent']].map(([t, s]) => (
            <div key={t} className="flex items-center justify-between rounded-xl bg-white/10 px-3.5 py-2.5 text-[11px] text-white"><span>{t}</span><span className="rounded-full bg-white/15 px-2 py-0.5 text-[9px] font-semibold">{s}</span></div>
          ))}
        </div>
      </div>
      <div className="absolute -bottom-4 -left-3 flex items-center gap-2 rounded-2xl bg-white px-3.5 py-2.5 text-[11px] font-semibold text-[#172B4D] shadow-[0_14px_30px_rgba(5,10,25,.35)] sm:-left-8"><CheckCircle2 size={15} className="text-[#16A36A]" /> Advance received</div>
    </div>
  );
}

export function Landing() {
  return (
    <div className="min-h-dvh bg-page text-text">
      <PublicHeader current="home" />

      {/* hero */}
      <section className="sidebar-dark relative overflow-hidden bg-gradient-to-br from-[#0A1226] via-[#101D35] to-[#1B3160] px-4 pb-20 pt-14 sm:px-8 sm:pb-28 sm:pt-20">
        <div className="pointer-events-none absolute -right-40 -top-40 size-[560px] rounded-full bg-[#3478F6]/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-52 left-1/4 size-[480px] rounded-full bg-[#6AA2FF]/10 blur-3xl" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-14 lg:grid-cols-[1.05fr_1fr]">
          <div className="fade-up text-center lg:text-left">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#9CC0FF]">For banquets, party plots &amp; restaurants</p>
            <h1 className="mt-5 font-display text-4xl font-semibold leading-[1.1] tracking-tight text-white sm:text-5xl lg:text-[3.4rem]">Run your venue from one calm dashboard.</h1>
            <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-[#B8C6E2] lg:mx-0">Quotations, bookings, payments, profit and your team in one secure workspace, with a full record of everything that happens.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3 lg:justify-start">
              <Link href="/request-access"><Button variant="gold" size="lg" className="bg-[#3478F6] hover:bg-[#4A8AFF]">Request access <ArrowRight size={16} /></Button></Link>
              <Link href="/book-demo"><Button variant="outline" size="lg" className="border-white/25 bg-white/10 text-white hover:border-white/40 hover:bg-white/20">Book a demo</Button></Link>
            </div>
            <p className="mt-4 text-xs text-[#8FA1C4]">Already a customer? <Link href="/login" className="font-semibold text-[#9CC0FF] hover:underline">Sign in</Link></p>
          </div>
          <div className="fade-up"><HeroArt /></div>
        </div>
      </section>

      {/* features */}
      <section id="features" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-20 sm:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold">Everything in one place</p>
          <h2 className="mt-3 font-display text-3xl font-semibold sm:text-4xl">Built for how venues really work</h2>
          <p className="mt-3 text-sm leading-relaxed text-text-secondary">From the first enquiry to the final payment, Eventora OS keeps your team, your calendar and your numbers in step.</p>
        </div>
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="lift rounded-2xl border border-border bg-surface p-6 card-glow">
              <span className="grid size-11 place-items-center rounded-xl bg-gradient-to-br from-[#3478F6]/15 to-[#6AA2FF]/10 text-gold"><Icon size={20} /></span>
              <h3 className="mt-4 text-base font-semibold">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-text-secondary">{text}</p>
            </div>
          ))}
        </div>
        <div className="mx-auto mt-8 flex max-w-3xl flex-wrap justify-center gap-x-6 gap-y-2 text-xs text-text-secondary">
          {[[Users, 'Owner and employee roles'], [History, 'Activity log of every change'], [Layers, 'Your own menu and rates'], [Bell, 'Reminders and in-app messages'], [ClipboardList, 'Reports in PDF and Excel']].map(([I, t]) => {
            const Icon = I as typeof Users;
            return <span key={t as string} className="inline-flex items-center gap-1.5"><Icon size={13} className="text-gold" /> {t as string}</span>;
          })}
        </div>
      </section>

      {/* how it works */}
      <section className="border-y border-border bg-surface px-4 py-20 sm:px-8">
        <div className="mx-auto max-w-6xl">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold">Getting started</p>
            <h2 className="mt-3 font-display text-3xl font-semibold sm:text-4xl">Simple, personal onboarding</h2>
          </div>
          <ol className="mt-12 grid gap-6 md:grid-cols-3">
            {STEPS.map((s) => (
              <li key={s.n} className="relative rounded-2xl border border-border bg-page p-6">
                <span className="grid size-9 place-items-center rounded-full bg-gold text-sm font-semibold text-text-on-gold">{s.n}</span>
                <h3 className="mt-4 text-base font-semibold">{s.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-text-secondary">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* contact + access */}
      <section id="contact" className="scroll-mt-24 px-4 py-20 sm:px-8">
        <div className="sidebar-dark relative mx-auto max-w-5xl overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#0A1226] via-[#101D35] to-[#1F3A72] p-8 text-center shadow-[0_30px_70px_rgba(16,29,53,.35)] sm:p-12">
          <div className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-[#3478F6]/25 blur-3xl" />
          <div className="relative">
            <h2 className="font-display text-3xl font-semibold text-white sm:text-4xl">Want to access Eventora OS?</h2>
            <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-[#B8C6E2]">{ACCESS_MESSAGE}</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/request-access"><Button variant="gold" size="lg" className="bg-[#3478F6] hover:bg-[#4A8AFF]">Request access <ArrowRight size={16} /></Button></Link>
              <Link href="/book-demo"><Button variant="outline" size="lg" className="border-white/25 bg-white/10 text-white hover:border-white/40 hover:bg-white/20">Book a demo</Button></Link>
            </div>
            <div className="mx-auto mt-10 max-w-md border-t border-white/10 pt-8">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#9CC0FF]">Talk to us directly</p>
              <p className="mt-3 text-lg font-semibold text-white"><a href={`tel:${SITE.phoneTel}`} className="hover:underline">{SITE.phoneDisplay}</a></p>
              <p className="mt-1 break-all text-sm text-[#B8C6E2]"><a href={`mailto:${SITE.email}`} className="hover:underline">{SITE.email}</a></p>
              <ContactButtons onDark className="mt-5 justify-center" />
            </div>
          </div>
        </div>
      </section>

      <PublicFooter />
    </div>
  );
}
