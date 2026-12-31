-- Run once after file 30. Bookings, payments, tomorrow's events and plan expiry, each sent by role.
-- Money alerts: owner, plus employees only if "Payment collection report" is on. Managers never get amounts.

create or replace function public._quote_notify() returns trigger language plpgsql security definer set search_path = public as $$
begin
  begin
    if new.status = 'confirmed' and old.status is distinct from 'confirmed' then
      insert into public.notifications (tenant_id, kind, title, body, action_url, source, ref)
      values (new.tenant_id, 'success', 'Booking confirmed: ' || new.customer_name, coalesce(new.event_type, '') || ' on ' || new.event_date, '/admin/quotes/' || new.reference, 'auto', new.reference);
    end if;
    if jsonb_array_length(coalesce(new.pricing -> 'payments', '[]')) > jsonb_array_length(coalesce(old.pricing -> 'payments', '[]')) then
      insert into public.notifications (tenant_id, kind, title, body, action_url, source, ref)
      values (new.tenant_id, 'payment', 'Payment received: ' || new.customer_name, 'Balance due: Rs ' || coalesce(new.pricing ->> 'balanceDue', '0'), '/admin/quotes/' || new.reference, 'auto', new.reference);
    end if;
  exception when others then raise warning 'notification skipped: %', sqlerrm; -- never block saving a bill
  end;
  return new;
end $$;
revoke all on function public._quote_notify() from public, anon, authenticated;
drop trigger if exists quote_notify_trg on public.quotes;
create trigger quote_notify_trg after update on public.quotes for each row execute function public._quote_notify();

-- time based alerts, so nobody has to open the app first
create or replace function public.run_auto_notifications() returns void language plpgsql security definer set search_path = public as $$
declare t uuid; local timestamp := now() at time zone 'Asia/Kolkata'; d text := ((now() at time zone 'Asia/Kolkata')::date + 1)::text;
begin
  for t in select id from public.tenants loop
    begin perform public._auto_for_tenant(t); exception when others then raise warning 'plan alerts skipped: %', sqlerrm; end;
  end loop;
  if local::time < '09:00' then return; end if;
  insert into public.notifications (tenant_id, kind, title, body, action_url, source, ref, rule_key)
  select q.tenant_id, k.kind, k.title || q.customer_name, k.body, '/admin/quotes/' || q.reference, 'auto', q.reference, k.kind || '-tomorrow:' || d
    from public.quotes q
    cross join lateral (values
      ('reminder', 'Event tomorrow: ', coalesce(q.event_type, '')),
      ('payment', 'Collect payment: ', 'Event tomorrow. Balance Rs ' || coalesce(q.pricing ->> 'balanceDue', '0'))) k(kind, title, body)
   where q.status = 'confirmed' and coalesce(q.pricing -> 'eventDates', jsonb_build_array(q.event_date::text)) ? d
     and (k.kind = 'reminder' or coalesce((q.pricing ->> 'balanceDue')::numeric, 0) > 0)
  on conflict do nothing;
end $$;
revoke all on function public.run_auto_notifications() from public, anon, authenticated;
grant execute on function public.run_auto_notifications() to service_role;

create or replace function public.pending_pushes() returns table (title text, body text, url text, users uuid[])
language sql security definer set search_path = public as $$
  with n as (
    update public.notifications set pushed_at = now() where pushed_at is null returning tenant_id, notifications.title, notifications.body, ref, kind
  ), x as (
    select n.*, q.branch_id from n left join public.quotes q on q.tenant_id = n.tenant_id and q.reference = n.ref
  )
  select x.title, x.body, './#/admin/desk', array(
      select m.user_id from public.members m where m.tenant_id = x.tenant_id and m.active and (m.role = 'admin' or (m.role = 'staff' and x.branch_id is not null
        and (x.kind <> 'payment' or coalesce((select (d.data ->> 'staffDues')::boolean from public.app_settings d where d.tenant_id = m.tenant_id and d.id = 'permissions'), false))
        and coalesce(m.branch_id, (select b.id from public.branches b where b.tenant_id = m.tenant_id and b.is_main limit 1)) = x.branch_id
        and coalesce((select (s.data ->> 'viewAllBills')::boolean from public.app_settings s where s.tenant_id = m.tenant_id and s.id = 'permissions'), true))))
    from x
  union all
  select x.title, x.body, './#/my-tasks', array(
      select p.user_id from public.branch_people p where p.tenant_id = x.tenant_id and p.branch_id = x.branch_id and p.can_manage and p.user_id is not null)
    from x where x.branch_id is not null and x.kind <> 'payment'
$$;
