import { Link } from 'wouter';
import { Mail, MessageCircle, Phone } from 'lucide-react';
import { Brand } from '@/components/Logo';
import { Button } from '@/components/ui';
import { LegalLinks } from '@/components/LegalLinks';
import { SITE, waLink } from '@/lib/siteContact';
import { cn } from '@/lib/format';

/** Call, WhatsApp and e-mail buttons. Used on the website, login page, forms and footer. */
export function ContactButtons({ className, onDark = false, size = 'md' }: { className?: string; onDark?: boolean; size?: 'sm' | 'md' | 'lg' }) {
  const dark = 'border-white/20 bg-white/10 text-white hover:bg-white/20 hover:border-white/30';
  return (
    <div className={cn('flex flex-wrap gap-2', className)}>
      <a href={`tel:${SITE.phoneTel}`} aria-label={`Call ${SITE.phoneDisplay}`}><Button variant="outline" size={size} className={onDark ? dark : ''}><Phone size={15} /> Call now</Button></a>
      <a href={waLink()} target="_blank" rel="noreferrer" aria-label="Chat on WhatsApp"><Button variant="outline" size={size} className={onDark ? dark : ''}><MessageCircle size={15} /> WhatsApp</Button></a>
      <a href={`mailto:${SITE.email}?subject=${encodeURIComponent('Eventora OS inquiry')}`} aria-label={`Email ${SITE.email}`}><Button variant="outline" size={size} className={onDark ? dark : ''}><Mail size={15} /> Email us</Button></a>
    </div>
  );
}

/** Top bar of the public pages. */
export function PublicHeader({ current }: { current?: 'home' | 'request' | 'demo' | 'login' }) {
  return (
    <header className="sidebar-dark sticky top-0 z-30 bg-gradient-to-r from-[#0A1226] via-[#101D35] to-[#1B3160] shadow-[0_10px_30px_rgba(10,18,38,.35)]">
      <div className="mx-auto flex h-[68px] max-w-6xl items-center justify-between gap-3 px-4 sm:px-8">
        <Link href="/" aria-label="Eventora OS home"><Brand subtitle="Venue & event operations" onDark /></Link>
        <nav className="flex items-center gap-1.5 sm:gap-2" aria-label="Main">
          <a href={`tel:${SITE.phoneTel}`} className="hidden items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-[#CBD7EE] transition-colors hover:bg-white/10 hover:text-white md:inline-flex"><Phone size={14} /> {SITE.phoneDisplay}</a>
          {current !== 'demo' && <Link href="/book-demo" className="hidden sm:block"><Button variant="ghost" className="text-[#EAF0FB] hover:bg-white/10 hover:text-white">Book a demo</Button></Link>}
          {current !== 'login' && <Link href="/login"><Button variant="ghost" className="text-[#EAF0FB] hover:bg-white/10 hover:text-white">Sign in</Button></Link>}
          {current !== 'request' && <Link href="/request-access"><Button variant="gold" className="bg-[#3478F6] hover:bg-[#4A8AFF]">Request access</Button></Link>}
        </nav>
      </div>
      <div className="h-[3px] bg-gradient-to-r from-transparent via-[#3478F6] to-transparent" />
    </header>
  );
}

/** Footer with contact details and legal links, shared by every public page. */
export function PublicFooter() {
  return (
    <footer className="sidebar-dark bg-[#0A1226] px-4 pb-8 pt-12 sm:px-8">
      <div className="mx-auto grid max-w-6xl gap-10 md:grid-cols-[1.3fr_1fr_1fr]">
        <div>
          <Brand subtitle="Venue & event operations" onDark />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-[#A5B4CF]">Software for banquet halls, party plots, restaurants and event businesses.</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#6AA2FF]">Contact</p>
          <ul className="mt-4 space-y-2.5 text-sm text-[#CBD7EE]">
            <li><a className="inline-flex items-center gap-2 hover:text-white" href={`tel:${SITE.phoneTel}`}><Phone size={14} className="text-[#6AA2FF]" /> {SITE.phoneDisplay}</a></li>
            <li><a className="inline-flex items-center gap-2 break-all hover:text-white" href={`mailto:${SITE.email}`}><Mail size={14} className="shrink-0 text-[#6AA2FF]" /> {SITE.email}</a></li>
            <li><a className="inline-flex items-center gap-2 hover:text-white" href={waLink()} target="_blank" rel="noreferrer"><MessageCircle size={14} className="text-[#6AA2FF]" /> WhatsApp us</a></li>
          </ul>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#6AA2FF]">Get started</p>
          <ul className="mt-4 space-y-2.5 text-sm text-[#CBD7EE]">
            <li><Link href="/request-access" className="hover:text-white">Request access</Link></li>
            <li><Link href="/book-demo" className="hover:text-white">Book a demo</Link></li>
            <li><Link href="/login" className="hover:text-white">Sign in</Link></li>
            <li><Link href="/legal/support" className="hover:text-white">Contact &amp; support</Link></li>
          </ul>
        </div>
      </div>
      <div className="mx-auto mt-10 max-w-6xl border-t border-white/10 pt-6">
        <LegalLinks className="text-xs text-[#8FA1C4]" />
        <p className="mt-3 text-center text-xs text-[#8FA1C4]">© {new Date().getFullYear()} Eventora OS. All rights reserved.</p>
      </div>
    </footer>
  );
}

/** Small contact strip for the login page and forms. */
export function ContactStrip({ className }: { className?: string }) {
  return (
    <div className={cn('rounded-2xl border border-border bg-surface/80 p-4 text-center', className)}>
      <p className="text-xs text-text-secondary">Questions? Call <a className="font-semibold text-text hover:text-gold" href={`tel:${SITE.phoneTel}`}>{SITE.phoneDisplay}</a> or write to <a className="font-semibold text-text hover:text-gold" href={`mailto:${SITE.email}`}>{SITE.email}</a></p>
      <ContactButtons size="sm" className="mt-3 justify-center" />
    </div>
  );
}
