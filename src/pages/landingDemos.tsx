import { useEffect, useRef, useState, type ReactNode } from 'react';

/** Steps through a demo while it is on screen. Reduced motion shows the finished state. */
function useSteps(count: number) {
  const still = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ref = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(still ? count - 1 : 0);
  const [seen, setSeen] = useState(false);
  const [paused, setPaused] = useState(still);
  const [pageVisible, setPageVisible] = useState(typeof document === 'undefined' || !document.hidden);
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') { setSeen(true); return; }
    const observer = new IntersectionObserver(([entry]) => setSeen(entry.isIntersecting), { threshold: 0.2, rootMargin: '80px 0px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const update = () => setPageVisible(!document.hidden);
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  useEffect(() => {
    if (!seen || paused || !pageVisible || still) return;
    const timer = window.setInterval(() => setStep((current) => (current + 1) % count), 2600);
    return () => window.clearInterval(timer);
  }, [seen, paused, pageVisible, still, count]);
  return { ref, step, paused, pick: (i: number) => { setStep(i); setPaused(true); }, toggle: () => setPaused((p) => !p) };
}

type Demo = { title: string; text: string; screen: string; steps: string[]; rows: [string, string][]; done: string; extra?: (step: number) => ReactNode };

const calendar = (step: number) => (
  <div className="grid grid-cols-7 gap-1 text-center text-[11px]" aria-label="Sample calendar">
    {Array.from({ length: 14 }, (_, i) => <span key={i} className="rounded py-1.5 transition-colors duration-500" style={{ background: i === 11 && step >= 3 ? '#D2A456' : [3, 6].includes(i) ? '#1D3765' : '#F4F6FA', color: [3, 6].includes(i) ? '#fff' : undefined }}>{i + 1}</span>)}
  </div>
);

export const DEMOS: Demo[] = [
  { title: 'From enquiry to booked date', text: 'Customers fill your enquiry link. You complete the quotation, mark it booked, and the calendar blocks that time.', screen: 'Bookings',
    steps: ['Enquiry arrives', 'Call the customer', 'Complete quotation', 'Mark as booked'],
    rows: [['Priya Shah, wedding, 400 guests', 'Draft'], ['Date and time confirmed by phone', '12th'], ['Catering 400 × ₹600 + decor ₹45,000', '₹2,85,000'], ['Bill status', 'Booked']], done: 'The 12th is now blocked on the calendar', extra: calendar },
  { title: 'Know who has paid and who has not', text: 'Record UPI, cash or bank payments against the right bill, then send the invoice or a reminder.', screen: 'Payments',
    steps: ['Open the bill', 'Record advance', 'Check balance', 'Send reminder'],
    rows: [['Grand total', '₹2,85,000'], ['Advance received by UPI', '₹1,00,000'], ['Balance due', '₹1,85,000'], ['WhatsApp message prepared', 'You press Send']], done: 'Payment saved on the bill' },
  { title: 'See what each event really earns', text: 'Add what you have to pay others. Profit and margin update, with a P&L PDF for your records.', screen: 'Expenses & P&L',
    steps: ['Open Expenses & P&L', 'Add caterer', 'Add decorator', 'Read profit'],
    rows: [['Revenue without GST', '₹2,85,000'], ['Caterer', '− ₹1,40,000'], ['Decorator', '− ₹30,000'], ['Net profit (40.4% margin)', '₹1,15,000']], done: 'P&L PDF ready to preview' },
  { title: 'Reports for any period', text: 'Choose dates, sort newest or oldest first, and export. Upcoming events are included in longer periods.', screen: 'Reports',
    steps: ['Pick a period', 'Sort bills', 'Review analytics', 'Export'],
    rows: [['Period', 'This year'], ['Order', 'Newest first'], ['Profit by event type and cost split', 'Charts'], ['Download', 'PDF or CSV']], done: 'Report created' },
  { title: 'Your team, with limits you set', text: 'Give employees their own access, keep owner figures private, and check the activity log.', screen: 'Team',
    steps: ['Add employee', 'Set access', 'Employee bills', 'Owner reviews'],
    rows: [['New employee login', 'Employee'], ['Profit and reports', 'Owner only'], ['Employee creates a bill', 'Saved'], ['Activity log', 'Who and when']], done: 'Every change is on record' },
];

export function Workflow({ demo, flip }: { demo: Demo; flip: boolean }) {
  const { ref, step, paused, pick, toggle } = useSteps(demo.steps.length);
  return (
    <div ref={ref} className={`workflow-demo two py-12 ${flip ? 'flip' : ''}`}>
      <div>
        <h3 className="text-2xl font-semibold">{demo.title}</h3>
        <p className="muted mt-3 max-w-md leading-relaxed">{demo.text}</p>
        <ol className="mt-6 space-y-1">
          {demo.steps.map((s, i) => (
            <li key={s}><button type="button" onClick={() => pick(i)} aria-current={i === step ? 'step' : undefined} className="workflow-step flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-sm font-medium" style={{ background: i === step ? '#E8F1FF' : undefined }}>
              <span className="grid size-6 place-items-center rounded-full text-xs" style={{ background: i <= step ? '#0B1730' : '#F4F6FA', color: i <= step ? '#D2A456' : '#56657f' }}>{i + 1}</span>{s}
            </button></li>
          ))}
        </ol>
        <button type="button" onClick={toggle} className="muted mt-2 px-2 text-xs underline">{paused ? 'Play demo' : 'Pause demo'}</button>
      </div>
      <div className="win workflow-window" aria-live="polite">
        <div className="bar"><b>{demo.screen}</b><span style={{ color: '#AAB8CC' }}>Sample data</span></div>
        <div className="min-h-[300px] space-y-2 p-4">
          {demo.extra?.(step)}
          {demo.rows.slice(0, step + 1).map(([a, b], i) => <div key={a} className={`row workflow-row ${i === step ? 'hot' : ''}`}><span>{a}</span><b className="shrink-0">{b}</b></div>)}
          {step === demo.steps.length - 1 && <div className="toast">✓ {demo.done}</div>}
        </div>
      </div>
    </div>
  );
}
