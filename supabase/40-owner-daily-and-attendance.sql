-- Run once in Supabase > SQL Editor, after files 34-39. Safe to run again.
-- Lets the owner and the branch login manage daily tasks and see attendance.
drop policy if exists daily_owner on public.daily_tasks;
create policy daily_owner on public.daily_tasks for all to authenticated
  using (tenant_id = public.my_tenant() and public.is_admin())
  with check (tenant_id = public.my_tenant() and public.is_admin() and public.tenant_writable(tenant_id)
    and exists (select 1 from public.branch_people p where p.id = daily_tasks.person_id
      and p.branch_id = daily_tasks.branch_id and p.tenant_id = daily_tasks.tenant_id));

drop policy if exists daily_branch_login on public.daily_tasks;
create policy daily_branch_login on public.daily_tasks for all to authenticated
  using (tenant_id = public.my_tenant() and public.is_staff() and branch_id = public.my_branch())
  with check (tenant_id = public.my_tenant() and public.is_staff() and branch_id = public.my_branch() and public.tenant_writable(tenant_id)
    and exists (select 1 from public.branch_people p where p.id = daily_tasks.person_id
      and p.branch_id = daily_tasks.branch_id and p.tenant_id = daily_tasks.tenant_id));

drop policy if exists attendance_office_read on public.attendance;
create policy attendance_office_read on public.attendance for select to authenticated
  using (exists (select 1 from public.branch_people p where p.id = attendance.person_id and p.tenant_id = public.my_tenant()
    and (public.is_admin() or (public.is_staff() and p.branch_id = public.my_branch()))));
