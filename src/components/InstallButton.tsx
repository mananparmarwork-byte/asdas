import { useState, useSyncExternalStore } from 'react';
import { Download } from 'lucide-react';

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<unknown> };
let pending: InstallEvent | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
// The browser offers installation only once, early, so it is caught as soon as the app loads.
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); pending = e as InstallEvent; emit(); });
window.addEventListener('appinstalled', () => { pending = null; emit(); });

export function InstallButton({ className = '' }: { className?: string }) {
  const offer = useSyncExternalStore((cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; }, () => pending);
  const [help, setHelp] = useState(false);
  if (window.matchMedia('(display-mode: standalone)').matches) return null;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1);
  const install = async () => {
    if (!offer) { setHelp((h) => !h); return; }
    await offer.prompt(); await offer.userChoice; pending = null; emit();
  };
  return (
    <div className={className}>
      <button type="button" onClick={() => void install()} className="inline-flex items-center gap-2 rounded-lg border border-[#D2A456] px-4 py-2 text-sm font-semibold"><Download size={15} /> Download app</button>
      {help && <p role="status" className="mt-2 text-xs opacity-80">{ios ? 'In Safari, tap Share, then “Add to Home Screen”.' : 'Open your browser menu and choose “Install app” or “Add to Home screen”. If it is already installed, open it from your apps.'}</p>}
    </div>
  );
}
