/**
 * Eventora OS — live updates (Supabase Realtime).
 *
 * How it fits the existing app (nothing is rebuilt):
 *  - Every screen already reads through TanStack Query (src/lib/api.ts). This module only keeps THAT cache fresh.
 *  - The database sends a tiny signal ("bills changed: EV-231126-1004") on a PRIVATE channel `tenant:<business id>`
 *    (supabase/24-realtime.sql). Only signed-in members of that business may listen; the signal has no customer data.
 *  - A bill signal re-reads ONLY that bill (through the normal RLS-protected query) and patches it into the cached
 *    list and the open bill page. Other signals refresh only the matching query (catalog, one settings block, branches...).
 *    So only the card / row / calendar day / dashboard number that depends on the data re-renders. No page reload.
 *  - Bursts are coalesced (120 ms), repeated signals are harmless (re-reading is idempotent), and a slow older response
 *    can never overwrite a newer one.
 *  - After a lost connection (or when the tab wakes up / the network returns) everything is re-read once, so no change is missed.
 *  - If the channel cannot be opened (for example the SQL file was not run yet) the app keeps working and falls back to a
 *    gentle 30-second refresh.
 */
import { useEffect, useState } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { getBackend, getSupabaseClient } from './backend';
import { keys } from './api';
import type { Quote } from './types';

export type LiveStatus = 'idle' | 'connecting' | 'live' | 'reconnecting' | 'offline' | 'unavailable';

/** What the database sends. `t` = table, `op` = action, `ref` = bill number (bills only), `k` = settings key / member id. */
export type Signal = { t: string; op?: string; ref?: string; k?: string };

const FLUSH_MS = 120;          // collect a burst of signals into one round of updates
const MAX_PATCH = 10;          // more bills than this changed at once -> just re-read the list
const RESYNC_MIN_GAP_MS = 3000;
const FALLBACK_POLL_MS = 30_000;
const WAKE_AFTER_MS = 20_000;  // a tab hidden longer than this re-reads everything when it comes back
const GIVE_UP_AFTER_ERRORS = 4; // channel refused this many times in a row before ever working -> "unavailable"

/** Keeps the cached bill list in order (newest first) while adding / replacing / removing one bill. Returns the SAME array when nothing changed. */
export function upsertQuote(list: Quote[], reference: string, q: Quote | null): Quote[] {
  const i = list.findIndex((x) => x.reference === reference);
  if (!q) return i === -1 ? list : list.filter((_, j) => j !== i);
  if (i !== -1) {
    if (JSON.stringify(list[i]) === JSON.stringify(q)) return list;
    const copy = list.slice(); copy[i] = q; return copy;
  }
  const copy = list.slice();
  const at = copy.findIndex((x) => x.createdAt < q.createdAt);
  if (at === -1) copy.push(q); else copy.splice(at, 0, q);
  return copy;
}

export type SyncDeps = {
  client: Pick<SupabaseClient, 'channel' | 'removeChannel'> & { realtime: { setAuth: () => unknown }; auth: { getSession: () => Promise<{ data: { session: { user: { id: string } } | null } }> } };
  qc: QueryClient;
  tenantId: string;
  fetchQuote: (reference: string) => Promise<Quote | null>;
  onStatus: (s: LiveStatus) => void;
  /** test hooks */
  now?: () => number;
};

/** Starts listening. Returns `stop()`. */
export function startRealtimeSync(deps: SyncDeps) {
  const { client, qc, tenantId, fetchQuote, onStatus } = deps;
  const now = deps.now ?? Date.now;
  let stopped = false;
  let channel: RealtimeChannel | null = null;
  let status: LiveStatus = 'idle';
  let everLive = false;
  let errorsInARow = 0;
  let myId = '';
  let timer: number | null = null;
  let lastResync = 0;
  let hiddenAt = 0;
  const pendingRefs = new Set<string>();
  const dirty = new Set<string>();
  const settingKeys = new Set<string>();
  const seq = new Map<string, number>();

  const setStatus = (s: LiveStatus) => { if (s !== status && !stopped) { status = s; onStatus(s); } };
  const invalidate = (key: readonly unknown[]) => { void qc.invalidateQueries({ queryKey: key }); };

  /** Re-read ONE bill and patch it into the list and the open bill page. */
  async function patchQuote(reference: string) {
    const n = (seq.get(reference) ?? 0) + 1;
    seq.set(reference, n);
    let q: Quote | null;
    try { q = await fetchQuote(reference); } catch { invalidate(keys.quotes); return; }
    if (stopped || seq.get(reference) !== n) return;   // a newer read of this bill is already on its way: never apply an older answer
    qc.setQueryData<Quote[]>(keys.quotes, (list) => (list ? upsertQuote(list, reference, q) : list));
    if (qc.getQueryCache().find({ queryKey: keys.quote(reference) })) qc.setQueryData(keys.quote(reference), q);
    // a full list read that started BEFORE this change may still be in flight and could bring older data: read again afterwards
    if (qc.isFetching({ queryKey: keys.quotes }) > 0) invalidate(keys.quotes);
  }

  function flush() {
    timer = null;
    if (stopped) return;
    const refs = [...pendingRefs]; pendingRefs.clear();
    const what = new Set(dirty); dirty.clear();
    const sKeys = [...settingKeys]; settingKeys.clear();
    if (refs.length > MAX_PATCH) what.add('quotes');
    else refs.forEach((r) => { void patchQuote(r); });
    if (what.has('quotes')) invalidate(keys.quotes);
    if (what.has('booked')) invalidate(keys.booked);
    if (what.has('nextBill')) invalidate(keys.nextBill);
    if (what.has('activity')) invalidate(keys.activity);
    if (what.has('catalog')) invalidate(keys.catalog);
    if (what.has('staff')) invalidate(keys.staff);
    if (what.has('branches')) invalidate(['branches']);
    if (what.has('notifications')) invalidate(['notifications']);
    if (what.has('subscription')) invalidate(keys.subscription);
    if (what.has('requests')) invalidate(['my-requests']);
    if (what.has('session')) invalidate(keys.session);
    sKeys.forEach((k) => invalidate(k === 'presets' ? ['presets'] : keys.settings(k)));
  }
  const schedule = () => { if (timer === null) timer = window.setTimeout(flush, FLUSH_MS); };

  /** One signal from the database. */
  function handle(p: Signal | undefined | null) {
    if (!p || typeof p.t !== 'string') return;
    switch (p.t) {
      case 'quotes':
        if (p.ref) pendingRefs.add(p.ref); else dirty.add('quotes');
        dirty.add('booked');
        if (p.op === 'INSERT' || p.op === 'DELETE') dirty.add('nextBill');
        break;
      case 'activity_log': dirty.add('activity'); break;
      case 'catalog': dirty.add('catalog'); break;
      case 'app_settings': if (p.k) settingKeys.add(p.k); else { ['business', 'payment', 'permissions', 'numbering', 'activity', 'presets'].forEach((k) => settingKeys.add(k)); } break;
      case 'bill_counters': dirty.add('nextBill'); break;
      case 'members': dirty.add('staff'); dirty.add('branches'); if (!p.k || p.k === myId) dirty.add('session'); break;
      case 'branches': dirty.add('branches'); dirty.add('staff'); break;
      case 'notifications': dirty.add('notifications'); break;
      case 'subscriptions': dirty.add('subscription'); break;
      case 'requests': dirty.add('requests'); break;
      default: return;
    }
    schedule();
  }

  /** Re-read everything the screens may be showing (after a lost connection, a sleeping tab, or no live channel). */
  function resync(force = false) {
    if (stopped) return;
    const t = now();
    if (!force && t - lastResync < RESYNC_MIN_GAP_MS) return;
    lastResync = t;
    [keys.quotes, keys.booked, keys.nextBill, keys.activity, keys.catalog, keys.staff, ['branches'], ['notifications'], keys.subscription, ['my-requests'], ['presets'], ['settings'], ['quote']]
      .forEach((k) => invalidate(k));
  }

  function open() {
    if (stopped) return;
    if (channel) { void client.removeChannel(channel); channel = null; }
    setStatus(everLive ? 'reconnecting' : 'connecting');
    void (async () => {
      try { await client.realtime.setAuth(); } catch { /* the library uses the current session anyway */ }
      if (stopped) return;
      const ch = client.channel(`tenant:${tenantId}`, { config: { private: true } });
      ch.on('broadcast', { event: 'change' }, (m) => handle(m.payload as Signal | undefined));
      ch.subscribe((s: string) => {
        if (stopped || channel !== ch) return;
        if (s === 'SUBSCRIBED') {
          const wasDown = everLive || errorsInARow > 0;
          errorsInARow = 0;
          everLive = true;
          setStatus('live');
          if (wasDown) resync(true);   // changes may have happened while we were not listening
        } else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT' || s === 'CLOSED') {
          errorsInARow += 1;
          if (!everLive && errorsInARow >= GIVE_UP_AFTER_ERRORS) {
            setStatus('unavailable');
            console.warn('Eventora live updates are not available. Run supabase/24-realtime.sql in the Supabase SQL editor. The app keeps working and refreshes every 30 seconds.');
          } else setStatus(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'reconnecting');
        }
      });
      channel = ch;
    })();
  }

  /** Makes sure a channel is open (the library retries by itself; this covers a channel that was closed for good). */
  function ensureChannel() {
    if (stopped) return;
    const st = (channel as unknown as { state?: string } | null)?.state;
    if (!channel || (st !== 'joined' && st !== 'joining')) open();
  }

  const onOnline = () => { ensureChannel(); resync(true); };
  const onOffline = () => setStatus('offline');
  const onVisibility = () => {
    if (document.visibilityState === 'hidden') { hiddenAt = now(); return; }
    ensureChannel();
    if (hiddenAt && now() - hiddenAt > WAKE_AFTER_MS) resync(true);
    hiddenAt = 0;
  };
  window.addEventListener('online', onOnline);
  window.addEventListener('offline', onOffline);
  document.addEventListener('visibilitychange', onVisibility);
  // when live updates are not working, keep screens roughly fresh anyway
  const poll = window.setInterval(() => {
    if (status !== 'live' && document.visibilityState === 'visible' && (typeof navigator === 'undefined' || navigator.onLine !== false)) resync();
  }, FALLBACK_POLL_MS);

  void client.auth.getSession().then((r) => { myId = r.data.session?.user.id ?? ''; }).catch(() => undefined);
  open();

  return {
    stop() {
      stopped = true;
      if (timer !== null) window.clearTimeout(timer);
      window.clearInterval(poll);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisibility);
      if (channel) void client.removeChannel(channel);
      channel = null;
    },
    /** exposed for tests */
    _handle: handle,
    _flush: flush,
  };
}

/** Mount once inside the signed-in area. Returns the connection state (for the small "reconnecting" pill). */
export function useRealtimeSync(tenantId: string | undefined, enabled: boolean): LiveStatus {
  const qc = useQueryClient();
  const [status, setStatus] = useState<LiveStatus>('idle');
  useEffect(() => {
    const client = enabled && tenantId ? getSupabaseClient() : null;   // null on the Hostinger version
    if (!client || !tenantId) { setStatus('idle'); return undefined; }
    const sync = startRealtimeSync({
      client: client as unknown as SyncDeps['client'],
      qc, tenantId,
      fetchQuote: (ref) => getBackend().getQuote(ref),
      onStatus: setStatus,
    });
    return () => { sync.stop(); setStatus('idle'); };
  }, [qc, tenantId, enabled]);
  return status;
}
