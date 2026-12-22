import { Link } from 'wouter';
import { ArrowLeft } from 'lucide-react';
import { Brand } from '@/components/Logo';
import { LEGAL } from '@/lib/legalInfo';
import { LEGAL_LINKS, LegalLinks } from '@/components/LegalLinks';
import { PublicFooter } from '@/components/PublicChrome';

export { LEGAL_LINKS, LegalLinks };

type Section = { h: string; p: (string | string[])[] };
type Doc = { title: string; intro: string; sections: Section[] };

const L = {
  ...LEGAL,
  company: LEGAL.company || 'Eventora OS',
  grievanceName: LEGAL.grievanceName || 'our Grievance Contact',
};
const COURTS = LEGAL.jurisdiction ? `Courts at ${LEGAL.jurisdiction}` : 'Courts in Gujarat, India';

const DOCS: Record<string, Doc> = {
  terms: {
    title: 'Terms & Conditions',
    intro: `These terms govern your use of Eventora OS, provided by ${L.company} ("Eventora", "we"). By creating or using an account you agree to them.`,
    sections: [
      { h: '1. The service', p: ['Eventora OS is business software for event venues: quotations, bookings, payments tracking, reports, team access and related tools. Features depend on your plan.'] },
      { h: '2. Accounts and access', p: ['Accounts are created by Eventora or invited by your business owner. You must keep your login and two-step verification details secret and are responsible for activity under your account.', 'Business owners decide which employees get access and what they may do. Owners are responsible for removing access of people who leave.'] },
      { h: '3. Your data', p: ['You own the business and customer data you enter. You give us permission to store and process it only to run the service for you, as described in the Privacy Policy and Data Processing Policy.', 'You are responsible for having a lawful basis (for example consent or a legitimate use permitted by law) to enter your customers\u2019 personal data into Eventora.'] },
      { h: '4. Subscription and payment', p: ['Paid plans are billed for the period you choose. When a plan ends, access may be limited to renewing or exporting data. Prices, taxes (including GST) and renewal terms are shown before you pay.', 'Refunds, if any, follow the refund terms agreed with you at purchase.'] },
      { h: '5. Acceptable use', p: ['Do not misuse the service: no unlawful content, no attempts to access other businesses\u2019 data, no probing, scraping or overloading the system, and no sharing of logins outside your business.'] },
      { h: '6. Financial figures', p: ['Quotations, profit and expense figures are calculated from what you enter. You remain responsible for checking them, for your tax filings and for your accounting. Eventora is not an accounting or tax advisory service.'] },
      { h: '7. Availability and changes', p: ['We work to keep the service available but cannot promise uninterrupted operation. We may improve or change features and will give reasonable notice of material changes.'] },
      { h: '8. Liability', p: ['To the extent permitted by law, Eventora is not liable for indirect or consequential loss, or loss of business or profit. Our total liability for any claim is limited to the fees you paid in the 12 months before the claim.'] },
      { h: '9. Ending the agreement', p: ['You may stop using Eventora at any time. We may suspend accounts that breach these terms or are unpaid. On request we will help you export your data before deletion, subject to legal retention duties.'] },
      { h: '10. Governing law', p: [`These terms are governed by the laws of India. ${COURTS} have jurisdiction, subject to any mandatory consumer rights.`, `Questions: ${L.email}.${L.address ? ` Address: ${L.address}.` : ''}`] },
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    intro: `${L.company} respects your privacy. This policy explains what personal data Eventora OS handles and your choices. It is written with India\u2019s Digital Personal Data Protection Act, 2023 and the Information Technology Act, 2000 in mind.`,
    sections: [
      { h: '1. Who is responsible', p: ['For the business and customer data a business enters into Eventora (for example its enquiries and bills), that business decides why and how the data is used; Eventora processes it on the business\u2019s behalf (see the Data Processing Policy).', 'For account, billing and security data about the people who use Eventora, Eventora decides how it is used.'] },
      { h: '2. Data we handle', p: ['Account data: name, e-mail address, role, business and branch, login and security events.', 'Business data you enter: customer names, mobile numbers, e-mail addresses, event details, quotations, payments, expenses, staff and settings. Never put information in Eventora that you have no right to store.', 'Access request and demo data: if you use the Request Access or Book a Demo forms on our website, we collect your business name, contact person, mobile number, email address, business type, location, city, state and your description or preferred demo time. We use it only to contact you about Eventora OS, to schedule demos, and to decide whether to set up a workspace. Submitting a form does not create an account.',
      'Subscription data: plan, payment records and invoices.', 'Technical data: device and browser information, sign-in time and activity logs kept for security and auditing.'] },
      { h: '3. Why we use it', p: ['To provide and secure the service, bill for it, send service messages (such as reminders you set up and plan notices), prevent misuse, and meet legal duties. We do not sell personal data and do not use it for advertising.'] },
      { h: '4. Who else sees it', p: ['Infrastructure and service providers that run Eventora (database and hosting, e-mail delivery, payment processing). They may process data only to provide their service to us.', 'Authorities, where the law requires it.', ...(L.hostingRegion ? [`Primary data hosting region: ${L.hostingRegion}.`] : [])] },
      { h: '5. Keeping data safe', p: ['Each business\u2019s data is separated from other businesses by database access rules; sign-in supports two-step verification; sessions end after inactivity; important actions are recorded in an activity log. No system is perfectly secure. We will report cyber security incidents and tell affected people and authorities of a personal data breach as the law requires, including the CERT-In directions that apply to us.'] },
      { h: '6. How long we keep it', p: ['While your account is active and for as long afterwards as needed for legal, tax and dispute purposes, then it is deleted or anonymised. Activity logs follow the retention period the business owner chooses in Settings.', 'Access requests and demo requests that do not lead to an account are kept only as long as needed to follow up with you and are deleted or anonymised on request.'] },
      { h: '7. Your rights', p: ['You may ask to access, correct, update or erase your personal data, to withdraw consent where processing is based on it, to nominate someone to exercise your rights, and to complain about how your data is handled.', 'If your data was entered by a business (for example you are a customer of a venue), please contact that business first; we will help it respond.', `Contact: ${L.grievanceName}, ${L.grievanceEmail}. We aim to reply within 30 days, and you may also approach the Data Protection Board of India where the law provides.`] },
      { h: '8. Children', p: ['Eventora is for businesses and is not directed at children. Do not enter a child\u2019s personal data unless you have the verifiable consent of a parent or guardian where the law requires it.'] },
      { h: '9. Changes', p: [`We will post updates here and change the date below. Last updated: ${L.updated}.`] },
    ],
  },
  cookies: {
    title: 'Cookie & Local Storage Policy',
    intro: 'This explains what Eventora OS stores in your browser.',
    sections: [
      { h: '1. What we store', p: ['Essential: your sign-in session, two-step verification state and security tokens. Without these the app cannot work.', 'Preferences: choices such as the collapsed sidebar, selected report period and branch. These stay on your device.', 'This is mostly done with your browser\u2019s local and session storage rather than traditional cookies.'] },
      { h: '2. What we do not do', p: ['Eventora does not use advertising cookies, social media pixels or third-party analytics trackers.'] },
      { h: '3. Third-party content', p: ['The app loads the Inter font from Google Fonts, which means your browser contacts Google\u2019s servers to fetch it.'] },
      { h: '4. Your choices', p: ['You can clear stored data in your browser settings. Doing so signs you out and resets your preferences. Blocking essential storage stops the app from working.'] },
    ],
  },
  dpa: {
    title: 'Data Processing Policy',
    intro: `This policy applies where a business customer ("Business") uses Eventora OS to store personal data of its own customers, enquiries and employees. The Business decides the purpose; ${L.company} acts as its processor.`,
    sections: [
      { h: '1. Instructions', p: ['We process the data only to provide Eventora to the Business and according to its documented instructions (its use of the product and settings).'] },
      { h: '2. Confidentiality', p: ['People at Eventora who can access Business data are bound by confidentiality, and access is limited to what is needed for support and operation. Support access to a Business\u2019s workspace is read-only and recorded.'] },
      { h: '3. Security', p: ['Per-business data separation, role- and branch-based access, two-step verification, expiring sessions, activity logs and backups. Details may change as security improves.'] },
      { h: '4. Sub-processors', p: ['We use infrastructure and service providers (such as database hosting, e-mail delivery and payment processing) to run Eventora. A current list is available on request from ' + L.email + '.'] },
      { h: '5. Assistance and rights requests', p: ['We will reasonably help the Business respond to requests from people exercising their data rights, and to meet breach-notification duties. Data is exportable by the Business owner on request.'] },
      { h: '6. Breaches', p: ['We will notify the Business without undue delay after becoming aware of a personal data breach affecting its data.'] },
      { h: '7. Return and deletion', p: ['When the agreement ends, we will return or delete the Business\u2019s data on request, unless the law requires us to keep it.'] },
      { h: '8. Business responsibilities', p: ['The Business is responsible for lawful collection, notices and consents for the personal data it enters, and for keeping staff access up to date.'] },
    ],
  },
  payment: {
    title: 'Subscription & Payment Terms',
    intro: `These terms explain how access to Eventora OS is offered and paid for. Eventora OS is provided by ${L.company}. Prices are not published on the website: they are agreed with you directly before you start.`,
    sections: [
      { h: '1. How access starts', p: ['Eventora OS is activated by our team. After you send a Request Access form or attend a demo, we contact you, agree the plan, the number of branches and the price with you, and only then create your owner login. Submitting a form does not create an account or oblige you to buy.'] },
      { h: '2. Plans and price', p: ['The price, billing period (for example monthly, quarterly or yearly) and what is included are confirmed to you in writing (message or invoice) before you pay. Extra branches may be priced separately.'] },
      { h: '3. Taxes and invoices', p: ['Prices are stated with or without GST as shown on your quotation. Where GST applies, a tax invoice is issued for each payment with the GST details required by law. Please give us your correct business name and GSTIN, if any.'] },
      { h: '4. How to pay', p: ['Payment is made directly to us by UPI, bank transfer or another method we agree with you. Access is switched on or extended after we receive and verify your payment. Please quote your payment reference so that we can match it.'] },
      { h: '5. Renewal and expiry', p: ['A plan runs for the period you paid for. We will remind you before it ends. If a plan is not renewed, access may become read-only or be paused; your data is not deleted immediately and you can ask us to export it (see the Data Processing Policy).'] },
      { h: '6. Changes to prices', p: ['We may change prices for future periods and will tell you in advance. A change does not affect a period you have already paid for.'] },
      { h: '7. Questions about a payment', p: [`Contact ${L.email} or ${L.phone} with your payment reference.`] },
    ],
  },
  refund: {
    title: 'Refund & Cancellation Policy',
    intro: 'This policy explains cancelling a plan and when a refund may be given. It does not limit any rights you have under applicable consumer law.',
    sections: [
      { h: '1. Cancelling', p: ['You may ask to cancel at any time by writing to us. Cancellation stops renewal; you keep access until the end of the period you have paid for, unless we agree otherwise in writing.'] },
      { h: '2. Refunds', p: ['Because access is activated manually for your business, any refund is decided case by case and agreed with you in writing. Examples where we will normally refund: you were charged twice, you paid but access was never activated, or we are unable to provide the service you paid for.', 'Refunds for periods already used are not normally given unless the law or our written agreement with you says otherwise.'] },
      { h: '3. How refunds are paid', p: ['Approved refunds are paid to the account or UPI ID you paid from, normally within 7 to 10 working days of approval. We cannot control the time your bank takes.'] },
      { h: '4. Your data after cancellation', p: ['You can ask for an export of your data before or after cancelling. After a retention period needed for legal, tax and dispute purposes, data is deleted or anonymised on request.'] },
      { h: '5. Complaints', p: [`If you are not satisfied, write to ${L.grievanceEmail} or call ${L.phone}. We aim to acknowledge complaints within 2 working days and resolve them within 30 days.`] },
    ],
  },
  support: {
    title: 'Contact & Support',
    intro: 'We are happy to help with questions about Eventora OS, access requests, demos and your account.',
    sections: [
      { h: 'Talk to us', p: [`Mobile and WhatsApp: ${L.phone}`, `Email: ${L.email}`, 'If you submitted an access request or demo request and have not received a call, please call or WhatsApp us directly on the number above.'] },
      { h: 'Existing customers', p: ['Business owners can send a support message from inside Eventora OS (Billing or Messages). Employees should contact their business owner first. For sign-in problems, ask your owner to reset your password or contact us.'] },
      { h: 'Privacy and data requests', p: [`To access, correct or delete personal data, or to raise a privacy concern, write to ${L.grievanceName} at ${L.grievanceEmail}.`] },
      { h: 'Security issues', p: [`If you believe your account or data has been affected by a security problem, tell us immediately at ${L.email} or ${L.phone}.`] },
      ...(L.address ? [{ h: 'Address', p: [L.address] }] : []),
    ],
  },
};

export function Legal({ doc }: { doc: string }) {
  const id = DOCS[doc] ? doc : 'terms';
  const d = DOCS[id];
  return (
    <div className="min-h-dvh bg-white text-[#0B1730]">
      <header className="sidebar-dark border-b-2 border-[#D2A456] bg-[#091326]">
        <div className="mx-auto flex h-[68px] max-w-5xl items-center justify-between px-5"><Link href="/" aria-label="Eventora OS home"><Brand onDark subtitle="Venue & event operations" /></Link><Link href="/" className="inline-flex items-center gap-1.5 text-[13px] text-[#AAB8CC] hover:text-white"><ArrowLeft size={14} /> Home</Link></div>
      </header>
      <div className="mx-auto grid max-w-5xl gap-8 px-5 py-10 md:grid-cols-[200px_minmax(0,1fr)] md:gap-14">
        <nav className="flex flex-wrap content-start gap-x-4 gap-y-1 self-start md:sticky md:top-6 md:flex-col" aria-label="Legal documents">
          {LEGAL_LINKS.map((l) => <Link key={l.id} href={`/legal/${l.id}`} aria-current={l.id === id ? 'page' : undefined} className={`border-l-2 py-1 pl-3 text-[13px] ${l.id === id ? 'border-[#D2A456] font-semibold text-[#0B1730]' : 'border-transparent text-[#56657f] hover:text-[#0B1730]'}`}>{l.label}</Link>)}
        </nav>
        <main className="max-w-[68ch] text-[13.5px] leading-[1.75] text-[#43516b]">
          <h1 className="text-2xl font-semibold tracking-tight text-[#0B1730]">{d.title}</h1>
          <p className="mt-1 border-b border-[#E5EAF1] pb-4 text-xs">Last updated: {L.updated}</p>
          <p className="mt-5">{d.intro}</p>
          {d.sections.map((s) => (
            <section key={s.h} className="mt-5">
              <h2 className="text-[14px] font-semibold text-[#0B1730]">{s.h}</h2>
              {s.p.map((x, i) => <p key={i} className="mt-1.5">{x}</p>)}
            </section>
          ))}
        </main>
      </div>
      <PublicFooter />
    </div>
  );
}
