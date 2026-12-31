import { serverNow } from '@/lib/stamp';
import { useState } from 'react';
import { useUi } from '@/components/ui';
import { check, db } from '@/lib/team';

/** Shrinks a camera picture to about 100 KB before it is saved. */
async function shrink(file: File, who: string) {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 1000 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  // date and time written on the picture, so the worker's copy shows when it was added
  const g = c.getContext('2d')!, size = Math.max(16, Math.round(c.width / 30));
  g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, c.height - size * 1.8, c.width, size * 1.8);
  g.fillStyle = '#fff'; g.font = `${size}px sans-serif`;
  g.fillText(`${who} · ${(await serverNow()).toLocaleString('en-IN')}`, size / 2, c.height - size * 0.6);
  return c.toDataURL('image/jpeg', 0.7);
}

export function TakePhoto({ taskId, name, label, onSaved }: { taskId: string; name: string; label: string; onSaved: () => void }) {
  const { toast } = useUi();
  const [busy, setBusy] = useState(false);
  return (
    <label className="flex h-12 w-full cursor-pointer items-center justify-center rounded-lg border border-dashed border-gold text-sm font-semibold text-text">
      {busy ? '…' : `📷 ${label}`}
      <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={busy} onChange={async (e) => {
        const file = e.target.files?.[0]; e.target.value = '';
        if (!file) return;
        setBusy(true);
        try { const data = await shrink(file, name);
          check(await db().from('task_photos').upsert({ task_id: taskId, data, taken_at: new Date().toISOString() }));
          // keep a copy on the worker's phone as their own proof
          const a = document.createElement('a');
          a.href = data; a.download = `work-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.jpg`;
          document.body.appendChild(a); a.click(); a.remove();
          onSaved(); toast('✓ 📷'); }
        catch (err) { toast((err as Error).message, 'error'); }
        finally { setBusy(false); }
      }} />
    </label>
  );
}

export function PhotoViewer({ src, caption, onClose }: { src: string; caption: string; onClose: () => void }) {
  return (
    <div role="dialog" aria-label="Photo" className="fixed inset-0 z-[90] flex flex-col bg-black/90 p-4" onClick={onClose}>
      <div className="flex items-center gap-3 pb-3 text-white">
        <button type="button" autoFocus className="rounded-lg bg-white/15 px-4 py-2 text-sm font-semibold" onClick={onClose}>← Back</button>
        <span className="text-sm">{caption}</span>
      </div>
      <img src={src} alt={caption} className="m-auto min-h-0 max-h-full max-w-full rounded-lg object-contain" />
    </div>
  );
}

export function ViewPhoto({ taskId, name }: { taskId: string; name: string }) {
  const [shot, setShot] = useState<{ data: string; taken_at: string } | null>(null);
  return <>
    <button type="button" className="rounded-full bg-gold px-3 py-1.5 text-xs font-semibold text-black" onClick={async () => {
      const { data } = await db().from('task_photos').select('data, taken_at').eq('task_id', taskId).maybeSingle();
      if (data) setShot(data as { data: string; taken_at: string });
    }}>📷 View photo</button>
    {shot && <PhotoViewer src={shot.data} caption={`${name} · ${new Date(shot.taken_at).toLocaleString('en-IN')}`} onClose={() => setShot(null)} />}
  </>;
}
