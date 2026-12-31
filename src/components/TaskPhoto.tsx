import { useState } from 'react';
import { useUi } from '@/components/ui';
import { check, db } from '@/lib/team';

/** Shrinks a camera picture to about 100 KB before it is saved. */
async function shrink(file: File) {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 1000 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.7);
}

export function TakePhoto({ taskId, label, onSaved }: { taskId: string; label: string; onSaved: () => void }) {
  const { toast } = useUi();
  const [busy, setBusy] = useState(false);
  return (
    <label className="flex h-12 w-full cursor-pointer items-center justify-center rounded-lg border border-dashed border-gold text-sm font-semibold text-text">
      {busy ? '…' : `📷 ${label}`}
      <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={busy} onChange={async (e) => {
        const file = e.target.files?.[0]; e.target.value = '';
        if (!file) return;
        setBusy(true);
        try { check(await db().from('task_photos').upsert({ task_id: taskId, data: await shrink(file), taken_at: new Date().toISOString() })); onSaved(); toast('✓ 📷'); }
        catch (err) { toast((err as Error).message, 'error'); }
        finally { setBusy(false); }
      }} />
    </label>
  );
}

export function ViewPhoto({ taskId }: { taskId: string }) {
  const { toast } = useUi();
  const [src, setSrc] = useState('');
  return <>
    <button type="button" className="text-xs font-semibold text-gold" onClick={async () => {
      const { data } = await db().from('task_photos').select('data').eq('task_id', taskId).maybeSingle();
      if (data) setSrc(data.data as string); else toast('No photo yet.', 'error');
    }}>View photo</button>
    {src && <button type="button" aria-label="Close photo" className="fixed inset-0 z-[90] flex items-center justify-center bg-black/85 p-4" onClick={() => setSrc('')}><img src={src} alt="Completed work" className="max-h-full max-w-full rounded-lg" /></button>}
  </>;
}
