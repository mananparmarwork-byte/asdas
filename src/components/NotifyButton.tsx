import { useEffect, useState } from 'react';
import { Button, useUi } from '@/components/ui';
import { disablePush, enablePush } from '@/lib/team';

/** One button: shows "turn off" once this device is receiving notifications. */
export function NotifyButton({ on = 'Turn on notifications', off = 'Turn off notifications', className = '' }) {
  const { toast } = useUi();
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void navigator.serviceWorker?.getRegistration()
      .then((r) => r?.pushManager.getSubscription())
      .then((s) => setActive(Boolean(s) && Notification.permission === 'granted'))
      .catch(() => {});
  }, []);
  const flip = async () => {
    setBusy(true);
    try {
      await (active ? disablePush() : enablePush());
      setActive(!active);
      toast(active ? 'Notifications are off.' : 'Notifications are on.');
    } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  };
  return (
    <Button className={className} variant={active ? 'outline' : 'gold'} disabled={busy} onClick={() => void flip()}>
      {busy ? <span className="spin" aria-hidden /> : active ? '🔕' : '🔔'} {active ? off : on}
    </Button>
  );
}
