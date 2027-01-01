import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui';
import { ringAudio } from '@/lib/ringAudio';

/** Rings until the person taps the button. With ring mode on, this also works with the screen off. */
export function Ringer() {
  const [from, setFrom] = useState('');
  const call = useRef('');
  const stopped = useRef('');
  const [ready, setReady] = useState(ringAudio.on);
  useEffect(() => { const unwatch = ringAudio.watch(setReady); return () => { unwatch(); ringAudio.stop(); }; }, []);
  const answer = () => { stopped.current = call.current; navigator.vibrate?.(0); navigator.serviceWorker?.controller?.postMessage({ stop: call.current }); setFrom(''); };
  useEffect(() => {
    const hear = (e: MessageEvent) => { if (e.data?.ring && e.data.call !== stopped.current) { call.current = e.data.call; setFrom(e.data.ring); } };
    navigator.serviceWorker?.addEventListener('message', hear);
    return () => navigator.serviceWorker?.removeEventListener('message', hear);
  }, []);
  useEffect(() => {
    if (!from) return;
    if (ringAudio.on) {
      ringAudio.ring(); navigator.vibrate?.([700, 300, 700]);
      navigator.mediaSession?.setActionHandler('pause', answer); // "pause" on the lock screen stops the ring
      const done = setTimeout(() => setFrom(''), 45_000);
      return () => { clearTimeout(done); navigator.mediaSession?.setActionHandler('pause', null); ringAudio.standby(); };
    }
    const audio = new AudioContext();
    const beep = () => {
      const o = audio.createOscillator(); o.frequency.value = 880; o.connect(audio.destination);
      o.start(); o.stop(audio.currentTime + 0.7); navigator.vibrate?.(700);
    };
    beep();
    const loop = setInterval(beep, 1200), end = setTimeout(() => setFrom(''), 45_000);
    return () => { clearInterval(loop); clearTimeout(end); void audio.close(); };
  }, [from]);
  if (!from) {
    return (
      <div className="rounded-xl border border-border bg-surface p-3">
        <Button className="w-full" variant={ready ? 'outline' : 'gold'} onClick={() => (ready ? ringAudio.stop() : ringAudio.start())}>{ready ? '🔔 Ring mode is ON (tap to turn off)' : '🔕 Turn on ring mode'}</Button>
        <p className="mt-1 text-center text-xs text-text-secondary">{ready ? 'You can lock the screen. Do not close the app. Keep media volume high.' : 'Turn this on when you start work, so the phone can ring.'}</p>
      </div>
    );
  }
  return (
    <div role="alertdialog" className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-6 bg-black/85 text-white">
      <p className="text-xl font-semibold">{from}</p>
      <button type="button" className="rounded-full bg-green-600 px-8 py-4 font-semibold" onClick={answer}>I’m coming — stop ringing</button>
    </div>
  );
}
