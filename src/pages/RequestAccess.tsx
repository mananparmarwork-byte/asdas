import { useState, type FormEvent } from 'react';
import { Link } from 'wouter';
import { CalendarClock, CheckCircle2, Loader2, Send, ShieldCheck } from 'lucide-react';
import { Button, Field, Input, Select, Textarea } from '@/components/ui';
import { ContactButtons, PublicFooter, PublicHeader } from '@/components/PublicChrome';
import { submitAccessRequest } from '@/lib/apiExt';
import { ACCESS_MESSAGE, BUSINESS_TYPES, INDIAN_STATES, cleanMobile, isEmail } from '@/lib/siteContact';

const EMPTY = { business: '', name: '', phone: '', businessType: '', location: '', city: '', state: '', email: '', message: '', website: '' };
type Form = typeof EMPTY;
type Errors = Partial<Record<keyof Form, string>>;

/** Same rules as the database (which checks again): every field is required. */
function validate(f: Form): Errors {
  const e: Errors = {};
  if (f.business.trim().length < 2) e.business = 'Enter your business name.';
  if (f.name.trim().length < 2) e.name = 'Enter the contact person’s name.';
  if (!cleanMobile(f.phone)) e.phone = 'Enter a valid 10-digit mobile number.';
  if (!f.businessType) e.businessType = 'Choose your business type.';
  if (f.location.trim().length < 3) e.location = 'Enter the business location and area.';
  if (f.city.trim().length < 2) e.city = 'Enter the city.';
  if (!f.state) e.state = 'Choose the state.';
  if (!isEmail(f.email)) e.email = 'Enter a valid email address.';
  if (f.message.trim().length < 10) e.message = 'Briefly describe your business and requirements (at least 10 characters).';
  return e;
}

/** Public "Request Software Access" form. It saves a request for the Eventora team. It never creates an account. */
export function RequestAccess() {
  const [form, setForm] = useState<Form>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const set = (k: keyof Form, v: string) => { setForm((f) => ({ ...f, [k]: v })); if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined })); };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs = validate(form);
    setErrors(errs);
    if (Object.keys(errs).length) { setError('Please fix the highlighted fields.'); return; }
    setBusy(true); setError('');
    try {
      await submitAccessRequest({ ...form, business: form.business.trim(), name: form.name.trim(), phone: cleanMobile(form.phone), location: form.location.trim(), city: form.city.trim(), email: form.email.trim().toLowerCase(), message: form.message.trim() });
      setDone(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not send your request. Please try again or call us.'); }
    finally { setBusy(false); }
  };

  return (
    <div className="min-h-dvh bg-page text-text">
      <PublicHeader current="request" />
      <main className="relative overflow-hidden px-4 py-12 sm:px-8 sm:py-16">
        <div className="pointer-events-none absolute -top-40 left-1/2 size-[640px] -translate-x-1/2 rounded-full bg-gold/[0.07] blur-3xl" />
        <div className="relative mx-auto grid max-w-5xl gap-10 lg:grid-cols-[1fr_1.35fr]">
          <aside className="lg:pt-4">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold">Request software access</p>
            <h1 className="mt-3 font-display text-3xl font-semibold leading-tight sm:text-4xl">Bring your venue onto Eventora OS</h1>
            <p className="mt-4 text-sm leading-relaxed text-text-secondary">{ACCESS_MESSAGE}</p>
            <ul className="mt-6 space-y-3 text-sm text-text-secondary">
              <li className="flex gap-3"><ShieldCheck size={18} className="mt-0.5 shrink-0 text-gold" /> No account is created automatically. Our team contacts you first.</li>
              <li className="flex gap-3"><CalendarClock size={18} className="mt-0.5 shrink-0 text-gold" /> Prefer to see it first? <Link href="/book-demo" className="font-semibold text-gold hover:underline">Book a demo</Link>.</li>
            </ul>
            <ContactButtons className="mt-7" />
            <p className="mt-6 text-xs text-text-secondary">Already have a login? <Link href="/login" className="font-semibold text-gold hover:underline">Sign in</Link></p>
          </aside>

          <section className="fade-up rounded-3xl border border-border bg-surface p-6 card-glow sm:p-8" aria-live="polite">
            {done ? (
              <div className="py-6 text-center">
                <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-success-bg text-success"><CheckCircle2 size={30} /></span>
                <h2 className="mt-5 font-display text-2xl font-semibold">Request received</h2>
                <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-text-secondary">Thank you. We have saved the details of <strong className="text-text">{form.business.trim()}</strong> and a confirmation will be sent to {form.email.trim().toLowerCase()} if email delivery is available.</p>
                <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-text-secondary">{ACCESS_MESSAGE.split('Submit your business details through our access request form. ')[1]}</p>
                <div className="mt-6 flex flex-wrap justify-center gap-3"><Link href="/"><Button variant="outline">Back to home</Button></Link><Link href="/book-demo"><Button variant="gold">Book a demo</Button></Link></div>
              </div>
            ) : (
              <form onSubmit={submit} noValidate className="space-y-4">
                <div><h2 className="font-display text-2xl font-semibold">Your business details</h2><p className="mt-1 text-sm text-text-secondary">All fields are required.</p></div>
                {/* hidden trap for simple spam bots: real visitors never see or fill it */}
                <div className="absolute -left-[9999px] h-0 w-0 overflow-hidden" aria-hidden="true"><label>Website<input tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => set('website', e.target.value)} /></label></div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Business name" required error={errors.business}><Input value={form.business} onChange={(e) => set('business', e.target.value)} autoComplete="organization" maxLength={100} /></Field>
                  <Field label="Contact person" required error={errors.name}><Input value={form.name} onChange={(e) => set('name', e.target.value)} autoComplete="name" maxLength={80} /></Field>
                  <Field label="Mobile number" required error={errors.phone}><Input value={form.phone} onChange={(e) => set('phone', e.target.value)} inputMode="tel" autoComplete="tel" placeholder="98765 43210" maxLength={18} /></Field>
                  <Field label="Email address" required error={errors.email}><Input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} autoComplete="email" maxLength={120} /></Field>
                  <Field label="Business type" required error={errors.businessType}>
                    <Select value={form.businessType} onChange={(e) => set('businessType', e.target.value)}><option value="">Select…</option>{BUSINESS_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}</Select>
                  </Field>
                  <Field label="Location and area" required error={errors.location}><Input value={form.location} onChange={(e) => set('location', e.target.value)} placeholder="e.g. Waghodia Road" maxLength={160} /></Field>
                  <Field label="City" required error={errors.city}><Input value={form.city} onChange={(e) => set('city', e.target.value)} autoComplete="address-level2" maxLength={60} /></Field>
                  <Field label="State" required error={errors.state}>
                    <Select value={form.state} onChange={(e) => set('state', e.target.value)} autoComplete="address-level1"><option value="">Select…</option>{INDIAN_STATES.map((s) => <option key={s} value={s}>{s}</option>)}</Select>
                  </Field>
                </div>
                <Field label="Describe your business and requirements" required error={errors.message} hint={`${form.message.length}/1000`}>
                  <Textarea rows={4} value={form.message} onChange={(e) => set('message', e.target.value)} maxLength={1000} placeholder="Number of halls or branches, events per month, what you want Eventora to do for you…" />
                </Field>
                {error && <p className="rounded-xl bg-error-bg px-3.5 py-2.5 text-sm text-error" role="alert">{error}</p>}
                <Button type="submit" variant="gold" size="lg" className="w-full" disabled={busy}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} {busy ? 'Sending…' : 'Submit request'}</Button>
                <p className="text-center text-[11px] leading-relaxed text-text-disabled">By submitting you agree that Eventora may contact you about your request. See our <Link href="/legal/privacy" className="text-gold hover:underline">Privacy Policy</Link>.</p>
              </form>
            )}
          </section>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
