-- =====================================================================================
-- 24 — Real-time updates (no page reloads) + safe simultaneous edits
-- Run this once in the Supabase SQL editor, AFTER 23-enquiry-link-drafts.sql. Safe to run again.
--
-- How it works
--  * A small trigger on each business table sends a tiny "something changed" signal (table, action,
--    bill number) to a PRIVATE Realtime channel named  tenant:<business id>.
--  * The signal carries NO customer data. The app uses it to re-read only the affected bill / list
--    through the normal, RLS-protected queries.
--  * realtime.messages has a policy so only signed-in members of THAT business (and passing the
--    same two-step check as everything else, via my_tenant()) can listen to their own channel.
--    Nobody can send on the channel from a browser.
--  * quotes.version lets the app notice when two people edit the same bill at the same moment.
-- =====================================================================================

-- ---- 1) version counter on bills (optimistic concurrency) ------------------------------
alter table public.quotes add column if not exists version integer not null default 1;

create or replace function public.quotes_bump_version()
returns trigger language plpgsql as $$
begin
  new.version := coalesce(old.version, 0) + 1;   -- always set by the database; a client cannot choose it
  return new;
end $$;
drop trigger if exists quotes_bump_version_trg on public.quotes;
create trigger quotes_bump_version_trg before update on public.quotes
  for each row execute function public.quotes_bump_version();

-- ---- 2) the signal sender ---------------------------------------------------------------
create or replace function public.rt_signal()
returns trigger language plpgsql security definer set search_path = public, realtime as $$
declare r jsonb; t uuid; v_ref text; v_key text;
begin
  r := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  begin t := nullif(r ->> 'tenant_id', '')::uuid; exception when others then t := null; end;
  if t is null then return null; end if;
  v_ref := case tg_table_name when 'quotes' then r ->> 'reference' else null end;
  v_key := case tg_table_name when 'app_settings' then r ->> 'id' when 'members' then r ->> 'user_id' else null end;
  begin
    perform realtime.send(
      jsonb_strip_nulls(jsonb_build_object('t', tg_table_name, 'op', tg_op, 'ref', v_ref, 'k', v_key)),
      'change', 'tenant:' || t::text, true);
  exception when others then
    null;   -- a Realtime hiccup must never block saving a bill
  end;
  return null;
end $$;

-- many rows deleted at once (activity auto-clean) = ONE signal per business
create or replace function public.rt_signal_stmt()
returns trigger language plpgsql security definer set search_path = public, realtime as $$
declare t uuid;
begin
  for t in select distinct tenant_id from old_rows where tenant_id is not null loop
    begin
      perform realtime.send(jsonb_build_object('t', tg_table_name, 'op', 'DELETE'), 'change', 'tenant:' || t::text, true);
    exception when others then null;
    end;
  end loop;
  return null;
end $$;

revoke all on function public.rt_signal() from public, anon, authenticated;
revoke all on function public.rt_signal_stmt() from public, anon, authenticated;

-- ---- 3) attach it to every business table (only those that exist in this database) -------
do $$
declare tbl text;
begin
  foreach tbl in array array['quotes', 'catalog', 'app_settings', 'bill_counters', 'members', 'branches', 'notifications', 'subscriptions', 'requests'] loop
    if to_regclass('public.' || tbl) is not null then
      execute format('drop trigger if exists rt_signal_trg on public.%I', tbl);
      execute format('create trigger rt_signal_trg after insert or update or delete on public.%I for each row execute function public.rt_signal()', tbl);
    end if;
  end loop;
end $$;

drop trigger if exists rt_signal_trg on public.activity_log;
create trigger rt_signal_trg after insert on public.activity_log for each row execute function public.rt_signal();
drop trigger if exists rt_signal_del_trg on public.activity_log;
create trigger rt_signal_del_trg after delete on public.activity_log
  referencing old table as old_rows for each statement execute function public.rt_signal_stmt();

-- ---- 4) who may listen: members of that business only ------------------------------------
drop policy if exists "eventora tenant realtime" on realtime.messages;
create policy "eventora tenant realtime" on realtime.messages for select to authenticated
  using (realtime.messages.extension = 'broadcast' and (select realtime.topic()) = 'tenant:' || public.my_tenant()::text);
-- (no INSERT policy on purpose: browsers cannot send on these channels)

-- ---- check -------------------------------------------------------------------------------
select 'bill version column' as item, case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'quotes' and column_name = 'version') then 'OK' else 'MISSING' end as status
union all select 'signal trigger on bills', case when exists (select 1 from pg_trigger where tgname = 'rt_signal_trg' and tgrelid = 'public.quotes'::regclass) then 'OK' else 'MISSING' end
union all select 'signal trigger on activity', case when exists (select 1 from pg_trigger where tgname = 'rt_signal_trg' and tgrelid = 'public.activity_log'::regclass) then 'OK' else 'MISSING' end
union all select 'listen policy (own business only)', case when exists (select 1 from pg_policies where schemaname = 'realtime' and tablename = 'messages' and policyname = 'eventora tenant realtime') then 'OK' else 'MISSING' end
union all select 'browsers cannot send on channels', case when exists (select 1 from pg_policies where schemaname = 'realtime' and tablename = 'messages' and cmd = 'INSERT' and 'authenticated' = any (roles)) then 'PROBLEM' else 'OK' end;
