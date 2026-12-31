import { useEffect, useRef, useState } from 'react';
import { serverNow } from '@/lib/stamp';
import { Button, useUi } from '@/components/ui';

/** Live camera only, so an old picture cannot be picked from the gallery. */
export function CameraShot({ title, onShot, onClose }: { title: string; onShot: (data: string) => void; onClose: () => void }) {
  const { toast } = useUi();
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let stream: MediaStream | undefined, closed = false;
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 960 } } })
      .then((s) => { stream = s; if (closed) s.getTracks().forEach((t) => t.stop()); else if (video.current) video.current.srcObject = s; })
      .catch(() => { toast('Allow the camera to continue.', 'error'); onClose(); });
    return () => { closed = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, []);
  const shoot = async () => {
    const v = video.current!, c = document.createElement('canvas');
    const scale = Math.min(1, 960 / Math.max(v.videoWidth, v.videoHeight));
    c.width = v.videoWidth * scale; c.height = v.videoHeight * scale;
    const g = c.getContext('2d')!, size = Math.max(16, Math.round(c.width / 28));
    g.drawImage(v, 0, 0, c.width, c.height);
    g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, c.height - size * 1.8, c.width, size * 1.8);
    g.fillStyle = '#fff'; g.font = `${size}px sans-serif`;
    g.fillText(`${title} · ${(await serverNow()).toLocaleString('en-IN')}`, size / 2, c.height - size * 0.6);
    const data = c.toDataURL('image/jpeg', 0.7);
    // the worker's own copy
    const a = document.createElement('a');
    a.href = data; a.download = `attendance-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.jpg`;
    document.body.appendChild(a); a.click(); a.remove();
    onShot(data);
  };
  return (
    <div role="dialog" aria-label={title} className="fixed inset-0 z-[90] flex flex-col items-center justify-center gap-4 bg-black p-4">
      <video ref={video} autoPlay playsInline muted onLoadedData={() => setReady(true)} className="max-h-[70vh] w-full max-w-md rounded-xl" />
      <Button variant="gold" className="h-14 w-full max-w-md text-base" disabled={!ready} onClick={() => void shoot()}>📷 {title}</Button>
      <button type="button" className="text-sm text-white underline" onClick={onClose}>✕</button>
    </div>
  );
}
