import { useState } from 'react';
import { Button } from '@/components/ui';

const show = (v: string) => { const [h, m] = v.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };

/** Pick a time on a clock face: tap the hour, then the minutes. Value is "HH:MM" (24 hour). */
export function ClockPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<'hour' | 'minute'>('hour');
  const [h, m] = value.split(':').map(Number);
  const pm = h >= 12;
  const set = (hour: number, minute: number) => onChange(`${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`);
  const angle = (step === 'hour' ? (h % 12) * 30 : m * 6);
  return <>
    <button type="button" className="rounded-lg border border-border px-4 py-2 text-sm font-semibold text-text" onClick={() => { setStep('hour'); setOpen(true); }}>🕒 {show(value)}</button>
    {open && <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/60 p-4">
      <div role="dialog" aria-label="Choose time" className="w-full max-w-xs space-y-4 rounded-2xl bg-surface p-5 text-center shadow-2xl">
        <p className="text-2xl font-semibold text-text">{show(value)}</p>
        <div className="flex justify-center gap-2">{[false, true].map((p) => <Button key={String(p)} size="sm" variant={pm === p ? 'gold' : 'outline'} onClick={() => set((h % 12) + (p ? 12 : 0), m)}>{p ? 'PM' : 'AM'}</Button>)}</div>
        <div className="relative mx-auto size-60 rounded-full bg-surface-hover">
          <span className="absolute bottom-1/2 left-1/2 h-20 w-0.5 origin-bottom bg-gold transition-transform" style={{ transform: `translateX(-50%) rotate(${angle}deg)` }} />
          {Array.from({ length: 12 }, (_, i) => {
            const n = step === 'hour' ? i || 12 : i * 5;
            const on = step === 'hour' ? h % 12 === i : m === n;
            const a = (i * 30 * Math.PI) / 180;
            return <button key={i} type="button" className={`absolute flex size-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-sm ${on ? 'bg-gold font-bold text-black' : 'text-text'}`}
              style={{ left: `${50 + 40 * Math.sin(a)}%`, top: `${50 - 40 * Math.cos(a)}%` }}
              onClick={() => { if (step === 'hour') { set((i % 12) + (pm ? 12 : 0), m); setStep('minute'); } else set(h, n); }}>{step === 'minute' ? String(n).padStart(2, '0') : n}</button>;
          })}
        </div>
        <Button variant="gold" className="w-full" onClick={() => setOpen(false)}>Set time</Button>
      </div>
    </div>}
  </>;
}
