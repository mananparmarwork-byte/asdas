-- Run once, after files 27-31. The branch login is that branch's MANAGER.
drop policy if exists people_branch_manager on public.branch_people;
create policy people_branch_manager on public.branch_people for all to authenticated
  using (tenant_id = public.my_tenant() and public.is_staff() and branch_id = public.my_branch())
  with check (tenant_id = public.my_tenant() and public.is_staff() and branch_id = public.my_branch() and public.tenant_writable(tenant_id));
drop policy if exists tasks_branch_manager_delete on public.branch_tasks;
create policy tasks_branch_manager_delete on public.branch_tasks for delete to authenticated
  using (tenant_id = public.my_tenant() and public.is_staff() and branch_id = public.my_branch());
drop policy if exists rules_branch_manager on public.task_rules;
create policy rules_branch_manager on public.task_rules for all to authenticated
  using (tenant_id = public.my_tenant() and public.is_staff() and branch_id = public.my_branch())
  with check (tenant_id = public.my_tenant() and public.is_staff() and branch_id = public.my_branch() and public.tenant_writable(tenant_id));
-- staff members are no longer managers; only the branch login is
update public.branch_people set can_manage = false where can_manage;
grant select on public.members, public.branches to service_role;

-- managers always hear about their own branch (payments only if the owner allows it)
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
        and coalesce(m.branch_id, (select b.id from public.branches b where b.tenant_id = m.tenant_id and b.is_main limit 1)) = x.branch_id))
    from x
  union all
  select x.title, x.body, './#/my-tasks', array(
      select p.user_id from public.branch_people p where p.tenant_id = x.tenant_id and p.branch_id = x.branch_id and p.can_manage and p.user_id is not null)
    from x where x.branch_id is not null and x.kind <> 'payment'
$$;
