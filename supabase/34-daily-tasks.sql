-- Run once after file 33. Safe to run again.
create extension if not exists pg_cron;
create table if not exists public.daily_tasks (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default public.my_tenant(),
  branch_id uuid not null,
  person_id uuid not null references public.branch_people(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  at_time time not null default '09:00'
);
alter table public.daily_tasks enable row level security;
drop policy if exists daily_all on public.daily_tasks;
create policy daily_all on public.daily_tasks for all to authenticated
  using (public.team_can_assign(person_id))
  with check (public.team_can_assign(person_id) and tenant_id = public.my_tenant()
    and branch_id = (select p.branch_id from public.branch_people p where p.id = person_id));
grant select, insert, delete on public.daily_tasks to authenticated;
-- creates today's copy of every daily task (India time); runs every minute
create or replace function public.spawn_daily() returns void language sql security definer set search_path = public as $$
  insert into public.branch_tasks (tenant_id, branch_id, person_id, title, event_note, due_at, notify_at, auto_key)
  select d.tenant_id, d.branch_id, d.person_id, d.title, 'Daily',
         (x.today + d.at_time) at time zone 'Asia/Kolkata', (x.today + d.at_time) at time zone 'Asia/Kolkata' - interval '30 minutes',
         'daily:' || d.id || ':' || x.today
  from public.daily_tasks d, (select (now() at time zone 'Asia/Kolkata')::date as today) x
  on conflict (auto_key) do nothing
$$;
revoke all on function public.spawn_daily() from public, anon, authenticated;
select cron.schedule('eventora-daily', '* * * * *', 'select public.spawn_daily()');
