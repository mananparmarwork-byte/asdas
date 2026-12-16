import { RefreshCw, WifiOff } from 'lucide-react';
import type { LiveStatus } from '@/lib/realtime';

/**
 * Small notice shown ONLY when live updates are not running. While everything is fine (status "live") nothing is drawn,
 * so the normal design is untouched.
 */
export function LiveStatusPill({ status }: { status: LiveStatus }) {
  if (status === 'live' || status === 'idle' || status === 'connecting') return null;
  const offline = status === 'offline';
  const text = offline ? 'Offline — changes will sync when you are back online' : status === 'reconnecting' ? 'Reconnecting live updates…' : 'Live updates are off — refreshing every 30 seconds';
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed bottom-4 left-4 z-40 flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-full border border-warning/30 bg-warning-bg px-3.5 py-2 text-xs font-medium text-warning shadow-lg lg:left-[264px]">
      {offline ? <WifiOff size={14} className="shrink-0" /> : <RefreshCw size={14} className="shrink-0 animate-spin" />}
      <span className="truncate">{text}</span>
    </div>
  );
}
