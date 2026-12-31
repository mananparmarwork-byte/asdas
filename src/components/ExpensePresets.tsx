import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Button, Input, Select } from './ui';
import { COST_CATEGORIES } from '@/lib/profit';
import { newId } from '@/lib/settings';
import type { CostCategory } from '@/lib/types';

type ExpensePreset = { id: string; name: string; category: CostCategory; amount: number };
const DEFAULTS: ExpensePreset[] = ([['Caterer', 'food'], ['Decorator', 'decor'], ['Staff wages', 'staff'], ['DJ / Photographer', 'vendor'], ['Electricity / Generator', 'venue'], ['Transport', 'transport']] as [string, CostCategory][])
  .map(([name, category]) => ({ id: name, name, category, amount: 0 }));

/** Quick-fill expense buttons the owner can add, rename and remove. Saved in this browser. */
export function ExpensePresets({ storeKey, onPick }: { storeKey: string; onPick: (p: ExpensePreset) => void }) {
  const key = `eventora-expense-presets:${storeKey}`;
  const [list, setList] = useState<ExpensePreset[]>(() => {
    try { const v = JSON.parse(localStorage.getItem(key) ?? 'null'); return Array.isArray(v) ? v : DEFAULTS; } catch { return DEFAULTS; }
  });
  const [editing, setEditing] = useState(false);
  const save = (next: ExpensePreset[]) => { setList(next); try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* storage blocked */ } };
  const patch = (id: string, change: Partial<ExpensePreset>) => save(list.map((p) => (p.id === id ? { ...p, ...change } : p)));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {!editing && list.filter((p) => p.name.trim()).map((p) => <Button key={p.id} size="sm" variant="outline" onClick={() => onPick(p)}>{p.name}</Button>)}
        <Button size="sm" variant="ghost" onClick={() => setEditing(!editing)}><Pencil size={13} /> {editing ? 'Done' : 'Edit presets'}</Button>
      </div>
      {editing && list.map((p) => (
        <div key={p.id} className="flex flex-wrap gap-1.5">
          <Input className="h-9 min-w-0 flex-1" value={p.name} placeholder="Name" aria-label="Preset name" onChange={(e) => patch(p.id, { name: e.target.value })} />
          <Select className="h-9 w-32" value={p.category} aria-label="Preset type" onChange={(e) => patch(p.id, { category: e.target.value as CostCategory })}>{COST_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select>
          <Input className="h-9 w-24" inputMode="decimal" value={p.amount || ''} placeholder="₹" aria-label="Preset amount" onChange={(e) => patch(p.id, { amount: Number(e.target.value.replace(/[^\d.]/g, '')) || 0 })} />
          <Button size="sm" variant="ghost" aria-label={`Delete ${p.name}`} onClick={() => save(list.filter((x) => x.id !== p.id))}><Trash2 size={14} /></Button>
        </div>
      ))}
      {editing && <Button size="sm" variant="soft" onClick={() => save([...list, { id: newId(), name: '', category: 'other', amount: 0 }])}><Plus size={13} /> New preset</Button>}
    </div>
  );
}
