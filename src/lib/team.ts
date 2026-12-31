import { getSupabaseClient } from './backend';

export type Person = { email?: string | null; id: string; tenant_id: string; branch_id: string; role: string; name: string; phone: string; manager_id: string | null; can_manage?: boolean; user_id?: string | null };
export type Task = { auto_key?: string | null; rule_id?: string | null; needs_photo?: boolean; id: string; branch_id: string; person_id: string | null; title: string; event_note: string; done_at: string | null; due_at?: string | null };
export type Rule = { id: string; branch_id: string; person_id: string; title: string; anchor: string; minutes: number; daily_time: string; notice: number };

export const db = () => { const c = getSupabaseClient(); if (!c) throw new Error('Team tasks need the Supabase version.'); return c; };
export const check = <T,>(r: { data: T; error: { message: string } | null }) => { if (r.error) throw new Error(/branch_(people|tasks)|task_rules/.test(r.error.message) && /find|exist/.test(r.error.message) ? 'Run supabase files 27 and 28 to switch this on.' : r.error.message); return r.data; };
export const hasPhone = (p: string) => p.replace(/\D/g, '').length >= 10;
export const tel = (p: string) => `tel:+91${p.replace(/\D/g, '').slice(-10)}`;
export const wa = (phone: string, text: string) => `https://wa.me/91${phone.replace(/\D/g, '').slice(-10)}?text=${encodeURIComponent(text)}`;
export const label = (p: Person) => (p.name ? `${p.name} (${p.role})` : p.role);

export async function callTeam(body: Record<string, unknown>) {
  const { data, error } = await db().functions.invoke('team', { body });
  if (error) {
    const detail = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error(detail?.error ?? 'The "team" server function is not deployed or not reachable.');
  }
  return data as { key?: string; sent?: number };
}

export async function enablePush() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) throw new Error('This browser cannot show notifications. On iPhone, add the app to the Home Screen first.');
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Notifications are blocked. Allow them in the browser settings.');
  await navigator.serviceWorker.register('./sw.js');
  const reg = await navigator.serviceWorker.ready;
  const { key } = await callTeam({ action: 'key' });
  const bytes = Uint8Array.from(atob(key!.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  let old = await reg.pushManager.getSubscription();
  // a device registered under an earlier VAPID key never receives anything: register it again
  const oldKey = old?.options.applicationServerKey;
  if (old && oldKey && new Uint8Array(oldKey).join() !== bytes.join()) { await old.unsubscribe(); old = null; }
  const sub = old ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes }));
  const j = sub.toJSON();
  check(await db().from('push_subs').upsert({ endpoint: j.endpoint, p256dh: j.keys!.p256dh, auth: j.keys!.auth }, { onConflict: 'user_id,endpoint' }));
}

export async function disablePush() {
  const sub = await (await navigator.serviceWorker?.getRegistration())?.pushManager.getSubscription();
  if (!sub) return;
  await db().from('push_subs').delete().eq('endpoint', sub.endpoint);
  await sub.unsubscribe();
}
