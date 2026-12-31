import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { Button } from './ui';
import { cn } from '@/lib/format';

export type MenuItem = { label: string; icon?: ReactNode; onClick?: () => void; href?: string; danger?: boolean; disabled?: boolean; hidden?: boolean; divider?: boolean };

/** A button that opens a small list of less-used actions, so a page header stays clean. */
export function Menu({ label, icon, items, variant = 'outline', align = 'right', iconOnly = false, ariaLabel }: { label?: string; icon?: ReactNode; items: MenuItem[]; variant?: 'gold' | 'outline' | 'ghost' | 'soft'; align?: 'left' | 'right'; iconOnly?: boolean; ariaLabel?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  const shown = items.filter((i) => !i.hidden);
  if (shown.length === 0) return null;
  const row = 'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors disabled:pointer-events-none disabled:opacity-50';
  return (
    <div ref={ref} className="relative">
      <Button variant={variant} onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label={ariaLabel ?? label} className={iconOnly ? 'w-10 px-0' : undefined}>
        {icon}{!iconOnly && label}{!iconOnly && <ChevronDown size={14} className={cn('transition-transform', open && 'rotate-180')} />}
      </Button>
      {open && (
        <div role="menu" className={cn('absolute z-30 mt-2 min-w-56 rounded-xl border border-border bg-surface p-1.5 shadow-[0_12px_32px_rgba(16,29,53,.16)]', align === 'right' ? 'right-0' : 'left-0')}>
          {shown.map((i) => (
            <div key={i.label}>
              {i.divider && <div className="my-1 h-px bg-border/70" />}
              {i.href
                ? <a role="menuitem" href={i.href} target="_blank" rel="noreferrer" onClick={() => setOpen(false)} className={cn(row, i.danger ? 'text-error hover:bg-error-bg' : 'text-text hover:bg-surface-hover')}>{i.icon}{i.label}</a>
                : <button type="button" role="menuitem" disabled={i.disabled} onClick={() => { setOpen(false); i.onClick?.(); }} className={cn(row, i.danger ? 'text-error hover:bg-error-bg' : 'text-text hover:bg-surface-hover')}>{i.icon}{i.label}</button>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
