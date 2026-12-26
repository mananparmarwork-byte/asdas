-- Run once after file 28. Sends app notifications (enquiries and others) to phones.
alter table public.notifications add column if not exists pushed_at timestamptz;
update public.notifications set pushed_at = now() where pushed_at is null;

-- Claims unsent notifications and says who gets each one.
-- Owner: everything. About a bill of a branch: also that branch's employees and managers.
create or replace function public.pending_pushes() returns table (title text, body text, url text, users uuid[])
language sql security definer set search_path = public as $$
  with n as (
    update public.notifications set pushed_at = now() where pushed_at is null returning tenant_id, notifications.title, notifications.body, ref
  ), x as (
    select n.*, q.branch_id from n left join public.quotes q on q.tenant_id = n.tenant_id and q.reference = n.ref
  )
  select x.title, x.body, './#/admin/desk', array(
      select m.user_id from public.members m where m.tenant_id = x.tenant_id and m.active and (m.role = 'admin' or (m.role = 'staff' and x.branch_id is not null
        and coalesce(m.branch_id, (select b.id from public.branches b where b.tenant_id = m.tenant_id and b.is_main limit 1)) = x.branch_id
        and coalesce((select (s.data ->> 'viewAllBills')::boolean from public.app_settings s where s.tenant_id = m.tenant_id and s.id = 'permissions'), true))))
    from x
  union all
  select x.title, x.body, './#/my-tasks', array(
      select p.user_id from public.branch_people p where p.tenant_id = x.tenant_id and p.branch_id = x.branch_id and p.can_manage and p.user_id is not null)
    from x where x.branch_id is not null
$$;
revoke all on function public.pending_pushes() from public, anon, authenticated;
grant execute on function public.pending_pushes() to service_role;

-- A manager's list of new enquiries in their own branch.
create or replace function public.team_enquiries() returns table (reference text, name text, mobile text, event_type text, event_date text)
language sql stable security definer set search_path = public as $$
  select q.reference, q.customer_name, q.mobile, q.event_type, q.event_date::text
    from public.quotes q, public.team_me() me
   where me.can_manage and q.tenant_id = me.tenant_id and q.branch_id = me.branch_id and q.status = 'draft'
   order by q.reference desc limit 50
$$;
revoke all on function public.team_enquiries() from public, anon;
grant execute on function public.team_enquiries() to authenticated;
