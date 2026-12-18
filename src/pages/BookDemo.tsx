import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'wouter';
import { CalendarClock, CheckCircle2, Loader2, MapPin, Monitor, Send } from 'lucide-react';
import { Button, Field, Input, Select, Textarea } from '@/components/ui';
import { ContactButtons, PublicFooter, PublicHeader } from '@/components/PublicChrome';
import { demoTakenSlots, submitDemo } from '@/lib/apiExt';
import { BUSINESS_TYPES, SITE, cleanMobile, isEmail } from '@/lib/siteContact';
import { cn } from '@/lib/format';

const SLOTS = ['10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00'];
const label = (t: string) => { const h = Number(t.slice(0, 2)); return `${h > 12 ? h - 12 : h}:00 ${h >= 12 ? 'PM' : 'AM'}`; };
/** yyyy-mm-dd of today + n days in India time (the demo calendar is in IST) */
function istDate(plus: number) {
  const d = new Date(Date.now() + 5.5 * 3600_000 + plus * 86_400_000);
  return d.toISOString().slice(0, 10);
}
const EMPTY = { business: '', name: '', phone: '', email: '', businessType: '', mode: 'online' as 'online' | 'in_person', date: '', time: '', message: '', website: '' };
type Form = typeof EMPTY;
type Errors = Partial<Record<keyof Form, string>>;

export function BookDemo() {
  const [form, setForm] = useState<Form>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [taken, setTaken] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const set = <K extends keyof Form>(k: K, v: Form[K]) => { setForm((f) => ({ ...f, [k]: v })); if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined })); };
  const min = istDate(1), max = istDate(60);

  // slots already confirmed for another business on that day are greyed out
  useEffect(() => {
    if (!form.date) { setTaken([]); return; }
    let live = true;
    demoTakenSlots(form.date).then((t) => { if (live) { setTaken(t); setForm((f) => (t.includes(f.time) ? { ...f, time: '' } : f)); } }).catch(() => { if (live) setTaken([]); });
    return () => { live = false; };
  }, [form.date]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Errors = {};
    if (form.business.trim().length < 2) errs.business = 'Enter your business name.';
    if (form.name.trim().length < 2) errs.name = 'Enter your name.';
    if (!cleanMobile(form.phone)) errs.phone = 'Enter a valid 10-digit mobile number.';
    if (form.email.trim() && !isEmail(form.email)) errs.email = 'Enter a valid email address or leave it empty.';
    if (!form.businessType) errs.businessType = 'Choose your business type.';
    if (!form.date || form.date < min || form.date > max) errs.date = 'Choose a date from tomorrow up to 60 days ahead.';
    if (!form.time) errs.time = 'Choose a time.';
    setErrors(errs);
    if (Object.keys(errs).length) { setError('Please fix the highlighted fields.'); return; }
    setBusy(true); setError('');
    try {
      await submitDemo({ ...form, business: form.business.trim(), name: form.name.trim(), phone: cleanMobile(form.phone), email: form.email.trim().toLowerCase(), message: form.message.trim() });
      setDone(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not send your request. Please try again or call us.'); }
    finally { setBusy(false); }
  };

  const prettyDate = form.date ? new Date(`${form.date}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '';

  return (
    <div className="min-h-dvh bg-page text-text">
      <PublicHeader current="demo" />
      <main className="relative overflow-hidden px-4 py-12 sm:px-8 sm:py-16">
        <div className="pointer-events-none absolute -top-40 left-1/2 size-[640px] -translate-x-1/2 rounded-full bg-gold/[0.07] blur-3xl" />
        <div className="relative mx-auto grid max-w-5xl gap-10 lg:grid-cols-[1fr_1.35fr]">
          <aside className="lg:pt-4">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold">Book a demo</p>
            <h1 className="mt-3 font-display text-3xl font-semibold leading-tight sm:text-4xl">See Eventora OS working for your venue</h1>
            <p className="mt-4 text-sm leading-relaxed text-text-secondary">Choose a time that suits you and tell us what you would like to see. A demo request is confirmed by our team, so you will hear from us before the time is final. Times are in India Standard Time.</p>
            <ul className="mt-6 space-y-3 text-sm text-text-secondary">
              <li className="flex gap-3"><Monitor size={18} className="mt-0.5 shrink-0 text-gold" /> Online demo over a video call or screen share</li>
              <li className="flex gap-3"><MapPin size={18} className="mt-0.5 shrink-0 text-gold" /> Or an in-person visit, where we can travel to you</li>
            </ul>
            <p className="mt-6 text-sm text-text-secondary">Prefer to talk first? Call <a className="font-semibold text-text hover:text-gold" href={`tel:${SITE.phoneTel}`}>{SITE.phoneDisplay}</a>.</p>
            <ContactButtons className="mt-5" />
            <p className="mt-6 text-xs text-text-secondary">Ready to start instead? <Link href="/request-access" className="font-semibold text-gold hover:underline">Request access</Link></p>
          </aside>

          <section className="fade-up rounded-3xl border border-border bg-surface p-6 card-glow sm:p-8" aria-live="polite">
            {done ? (
              <div className="py-6 text-center">
                <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-success-bg text-success"><CheckCircle2 size={30} /></span>
                <h2 className="mt-5 font-display text-2xl font-semibold">Demo request received</h2>
                <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-text-secondary">You asked for an {form.mode === 'online' ? 'online' : 'in-person'} demo on <strong className="text-text">{prettyDate}</strong> at <strong className="text-text">{label(form.time)}</strong>. This is not final until our team confirms it.</p>
                <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-text-secondary">Our team will contact you shortly. If you do not receive a call from us, please contact us directly at {SITE.phoneDisplay}.</p>
                <div className="mt-6"><Link href="/"><Button variant="outline">Back to home</Button></Link></div>
              </div>
            ) : (
              <form onSubmit={submit} noValidate className="space-y-4">
                <h2 className="font-display text-2xl font-semibold">Request a demo</h2>
                <div className="absolute -left-[9999px] h-0 w-0 overflow-hidden" aria-hidden="true"><label>Website<input tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => set('website', e.target.value)} /></label></div>
                <Field label="Demo type" as="div">
                  <div className="grid grid-cols-2 gap-2">
                    {([['online', 'Online', Monitor], ['in_person', 'In person', MapPin]] as const).map(([id, text, Icon]) => (
                      <button key={id} type="button" onClick={() => set('mode', id)} aria-pressed={form.mode === id}
                        className={cn('flex h-11 items-center justify-center gap-2 rounded-xl border text-sm font-medium transition-colors', form.mode === id ? 'border-gold bg-gold/10 text-gold' : 'border-border bg-input text-text-secondary hover:border-steel-blue')}><Icon size={15} /> {text}</button>
                    ))}
                  </div>
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Business name" required error={errors.business}><Input value={form.business} onChange={(e) => set('business', e.target.value)} autoComplete="organization" maxLength={100} /></Field>
                  <Field label="Your name" required error={errors.name}><Input value={form.name} onChange={(e) => set('name', e.target.value)} autoComplete="name" maxLength={80} /></Field>
                  <Field label="Mobile number" required error={errors.phone}><Input value={form.phone} onChange={(e) => set('phone', e.target.value)} inputMode="tel" autoComplete="tel" placeholder="98765 43210" maxLength={18} /></Field>
                  <Field label="Email" hint="optional, for confirmation" error={errors.email}><Input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} autoComplete="email" maxLength={120} /></Field>
                  <Field label="Business type" required error={errors.businessType} className="sm:col-span-2">
                    <Select value={form.businessType} onChange={(e) => set('businessType', e.target.value)}><option value="">Select…</option>{BUSINESS_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}</Select>
                  </Field>
                  <Field label="Preferred date" required error={errors.date} className="sm:col-span-2"><Input type="date" min={min} max={max} value={form.date} onChange={(e) => set('date', e.target.value)} /></Field>
                </div>
                <Field label="Preferred time" required error={errors.time} as="div">
                  {!form.date ? <p className="rounded-xl border border-dashed border-border px-3.5 py-3 text-xs text-text-secondary"><CalendarClock size={14} className="mr-1.5 inline" /> Choose a date to see the available times.</p> : (
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                      {SLOTS.map((t) => {
                        const off = taken.includes(t);
                        return <button key={t} type="button" disabled={off} onClick={() => set('time', t)} aria-pressed={form.time === t}
                          className={cn('h-10 rounded-xl border text-xs font-medium transition-colors', off ? 'cursor-not-allowed border-border bg-surface-hover text-text-disabled line-through' : form.time === t ? 'border-gold bg-gold text-text-on-gold' : 'border-border bg-input text-text hover:border-gold')}>{label(t)}</button>;
                      })}
                    </div>
                  )}
                </Field>
                <Field label="What would you like to see?" hint="optional"><Textarea rows={3} value={form.message} onChange={(e) => set('message', e.target.value)} maxLength={1000} placeholder="Quotations, calendar, payments, profit reports, multiple branches…" /></Field>
                {error && <p className="rounded-xl bg-error-bg px-3.5 py-2.5 text-sm text-error" role="alert">{error}</p>}
                <Button type="submit" variant="gold" size="lg" className="w-full" disabled={busy}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} {busy ? 'Sending…' : 'Request demo'}</Button>
              </form>
            )}
          </section>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
