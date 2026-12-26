-- Run once in Supabase > SQL Editor, after files 1-25.
-- Branch enquiry links, branch name on enquiry notifications, optional employee expense entry.

create or replace function public.enforce_staff_rules()
returns trigger language plpgsql security definer set search_path = public as $$
declare keep text[] := array['payments', 'advancePaid', 'advanceAmount', 'balanceDue', 'costs'];
begin
  if new.tenant_id is distinct from old.tenant_id then raise exception 'A bill cannot move to another business.'; end if;
  if current_setting('eventora.platform_op', true) = '1' and public.is_platform_admin() then return new; end if;
  if public.is_admin() then return new; end if;
  if not public.is_staff() then raise exception 'You do not have access.'; end if;
  if new.branch_id is distinct from old.branch_id then raise exception 'Only the owner can move a bill to another branch.'; end if;
  if new.pricing -> 'costs' is distinct from old.pricing -> 'costs'
     and not coalesce((select (data ->> 'staffCosts')::boolean from public.app_settings where tenant_id = public.my_tenant() and id = 'permissions'), false) then
    raise exception 'Employees are not allowed to change expenses.';
  end if;
  if new.reference is distinct from old.reference then raise exception 'The bill number cannot be changed.'; end if;
  if new.created_by is distinct from old.created_by or new.created_by_email is distinct from old.created_by_email then
    raise exception 'Who created the bill cannot be changed.';
  end if;
  -- turning a customer's draft into a quotation is part of the normal work, so it is not "marking as booked"
  if new.status is distinct from old.status and not (old.status = 'draft' and new.status = 'new') and not public.staff_can('markBooked') then
    raise exception 'Employees are not allowed to mark bills as booked or release them.';
  end if;
  if exists (select 1 from jsonb_array_elements(coalesce(old.pricing -> 'payments', '[]'::jsonb)) o
             where not exists (select 1 from jsonb_array_elements(coalesce(new.pricing -> 'payments', '[]'::jsonb)) n where n ->> 'id' = o ->> 'id'))
     and not public.staff_can('removePayments') then
    raise exception 'Employees are not allowed to remove payments.';
  end if;
  if (new.customer_name, new.mobile, new.event_type, new.event_date, new.guests, new.customer_gst_number, new.hall, new.services, new.pricing - keep)
     is distinct from
     (old.customer_name, old.mobile, old.event_type, old.event_date, old.guests, old.customer_gst_number, old.hall, old.services, old.pricing - keep)
     and not (old.status = 'draft' and new.status = 'new')
     and not public.staff_can('editBills') then
    raise exception 'Employees are not allowed to edit bills.';
  end if;
  return new;
end $$;
create or replace function public.enquiry_info(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare t uuid; tn public.tenants; biz jsonb;
begin
  select * into tn from public.tenants where slug = lower(btrim(coalesce(p_slug, '')));
  if tn.id is null then return jsonb_build_object('found', false); end if;
  t := tn.id;
  select data into biz from public.app_settings where tenant_id = t and id = 'business';
  return jsonb_build_object(
    'found', true,
    'name', coalesce(nullif(btrim(biz ->> 'name'), ''), tn.name),
    'phone', coalesce(biz ->> 'phone', ''),
    'logo', coalesce(biz ->> 'logo', ''),
    'open', public.tenant_writable(t),
    'oneLink', coalesce((select (data ->> 'oneLink')::boolean from public.app_settings where tenant_id = t and id = 'permissions'), true),
    'branches', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name) order by b.is_main desc, b.created_at)
                            from public.branches b where b.tenant_id = t and b.active), '[]'::jsonb));
end $$;

create or replace function public._notification_branch()
returns trigger language plpgsql security definer set search_path = public as $$
declare bn text;
begin
  select b.name into bn from public.quotes q join public.branches b on b.id = q.branch_id
   where q.tenant_id = new.tenant_id and q.reference = new.ref and q.status = 'draft';
  if bn is not null and new.title like 'New enquiry%' then new.title := '[' || bn || '] ' || new.title; end if;
  return new;
end $$;
revoke all on function public._notification_branch() from public, anon, authenticated;
drop trigger if exists notification_branch_trg on public.notifications;
create trigger notification_branch_trg before insert on public.notifications for each row execute function public._notification_branch();
