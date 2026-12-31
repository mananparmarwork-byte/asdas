-- Run once in Supabase > SQL Editor, after file 26.
-- Branch teams (your own role names, who reports to whom) and event task checklists.
create unique index if not exists branches_id_tenant_uq on public.branches (id, tenant_id);

create table if not exists public.branch_people (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default public.my_tenant(),
  branch_id uuid not null,
  role text not null check (char_length(btrim(role)) between 1 and 60),
  name text not null default '' check (char_length(name) <= 80),
  phone text not null default '' check (char_length(phone) <= 20),
  manager_id uuid,
  created_at timestamptz not null default now(),
  unique (id, branch_id),
  foreign key (branch_id, tenant_id) references public.branches (id, tenant_id) on delete cascade,
  foreign key (manager_id, branch_id) references public.branch_people (id, branch_id) on delete set null (manager_id)
);

create table if not exists public.branch_tasks (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default public.my_tenant(),
  branch_id uuid not null,
  person_id uuid,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  event_note text not null default '' check (char_length(event_note) <= 160),
  done_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (branch_id, tenant_id) references public.branches (id, tenant_id) on delete cascade,
  foreign key (person_id, branch_id) references public.branch_people (id, branch_id) on delete set null (person_id)
);

alter table public.branch_people enable row level security;
alter table public.branch_tasks enable row level security;
revoke all on public.branch_people, public.branch_tasks from anon, authenticated;
grant select, insert, update, delete on public.branch_people, public.branch_tasks to authenticated;

-- Owner: every branch. Employee: reads their branch team, and adds or ticks tasks there.
drop policy if exists people_owner on public.branch_people;
create policy people_owner on public.branch_people for all to authenticated
  using (tenant_id = public.my_tenant() and public.is_admin())
  with check (tenant_id = public.my_tenant() and public.is_admin() and public.tenant_writable(tenant_id));
drop policy if exists people_staff_read on public.branch_people;
create policy people_staff_read on public.branch_people for select to authenticated
  using (tenant_id = public.my_tenant() and public.is_staff() and branch_id = public.my_branch());

drop policy if exists tasks_owner on public.branch_tasks;
create policy tasks_owner on public.branch_tasks for all to authenticated
  using (tenant_id = public.my_tenant() and public.is_admin())
  with check (tenant_id = public.my_tenant() and public.is_admin() and public.tenant_writable(tenant_id));
drop policy if exists tasks_staff_read on public.branch_tasks;
create policy tasks_staff_read on public.branch_tasks for select to authenticated
  using (tenant_id = public.my_tenant() and public.is_staff() and branch_id = public.my_branch());
drop policy if exists tasks_staff_add on public.branch_tasks;
create policy tasks_staff_add on public.branch_tasks for insert to authenticated
  with check (tenant_id = public.my_tenant() and public.is_staff() and branch_id = public.my_branch() and public.tenant_writable(tenant_id));
drop policy if exists tasks_staff_tick on public.branch_tasks;
create policy tasks_staff_tick on public.branch_tasks for update to authenticated
  using (tenant_id = public.my_tenant() and public.is_staff() and branch_id = public.my_branch())
  with check (tenant_id = public.my_tenant() and public.is_staff() and branch_id = public.my_branch() and public.tenant_writable(tenant_id));
