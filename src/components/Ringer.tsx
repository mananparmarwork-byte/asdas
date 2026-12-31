import { useEffect, useRef, useState } from 'react';

/** Rings while the app is open, until the person taps the button. */
export function Ringer() {
  const [from, setFrom] = useState('');
  const call = useRef('');
  const stopped = useRef('');
  useEffect(() => {
    const hear = (e: MessageEvent) => { if (e.data?.ring && e.data.call !== stopped.current) { call.current = e.data.call; setFrom(e.data.ring); } };
    navigator.serviceWorker?.addEventListener('message', hear);
    return () => navigator.serviceWorker?.removeEventListener('message', hear);
  }, []);
  useEffect(() => {
    if (!from) return;
    const audio = new AudioContext();
    const beep = () => {
      const o = audio.createOscillator(); o.frequency.value = 880; o.connect(audio.destination);
      o.start(); o.stop(audio.currentTime + 0.7); navigator.vibrate?.(700);
    };
    beep();
    const loop = setInterval(beep, 1200), end = setTimeout(() => setFrom(''), 45_000);
    return () => { clearInterval(loop); clearTimeout(end); void audio.close(); };
  }, [from]);
  if (!from) return null;
  return (
    <div role="alertdialog" className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-6 bg-black/85 text-white">
      <p className="text-xl font-semibold">{from}</p>
      <button type="button" className="rounded-full bg-green-600 px-8 py-4 font-semibold" onClick={() => { stopped.current = call.current; navigator.vibrate?.(0); navigator.serviceWorker?.controller?.postMessage({ stop: call.current }); setFrom(''); }}>I’m coming — stop ringing</button>
    </div>
  );
}
