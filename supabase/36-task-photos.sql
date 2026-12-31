-- Run once after file 35. Safe to run again.
alter table public.branch_tasks add column if not exists needs_photo boolean not null default false;
alter table public.daily_tasks add column if not exists needs_photo boolean not null default false;
grant insert (needs_photo), update (needs_photo) on public.branch_tasks to authenticated;
create table if not exists public.task_photos (
  task_id uuid primary key references public.branch_tasks(id) on delete cascade,
  data text not null check (data like 'data:image/jpeg;base64,%' and length(data) < 600000),
  taken_at timestamptz not null default now()
);
alter table public.task_photos enable row level security;
-- whoever may see the task may see its photo; only the assigned person may add it
drop policy if exists photo_read on public.task_photos;
create policy photo_read on public.task_photos for select to authenticated
  using (exists (select 1 from public.branch_tasks t where t.id = task_id));
drop policy if exists photo_add on public.task_photos;
create policy photo_add on public.task_photos for insert to authenticated
  with check (exists (select 1 from public.branch_tasks t where t.id = task_id and t.person_id = (public.team_me()).id));
drop policy if exists photo_change on public.task_photos;
create policy photo_change on public.task_photos for update to authenticated
  using (exists (select 1 from public.branch_tasks t where t.id = task_id and t.person_id = (public.team_me()).id));
grant select, insert, update on public.task_photos to authenticated;
-- no task that needs a photo can be completed without one, whoever ticks it
create or replace function public.require_photo() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.needs_photo and new.done_at is not null and old.done_at is null
     and not exists (select 1 from public.task_photos p where p.task_id = new.id) then
    raise exception 'Take a photo before completing this task.';
  end if;
  return new;
end $$;
drop trigger if exists require_photo_trg on public.branch_tasks;
create trigger require_photo_trg before update of done_at on public.branch_tasks for each row execute function public.require_photo();
create or replace function public.spawn_daily() returns void language sql security definer set search_path = public as $$
  insert into public.branch_tasks (tenant_id, branch_id, person_id, title, event_note, due_at, notify_at, auto_key, needs_photo)
  select d.tenant_id, d.branch_id, d.person_id, d.title, 'Daily',
         (x.today + d.at_time) at time zone 'Asia/Kolkata', (x.today + d.at_time) at time zone 'Asia/Kolkata' - interval '30 minutes',
         'daily:' || d.id || ':' || x.today, d.needs_photo
  from public.daily_tasks d, (select (now() at time zone 'Asia/Kolkata')::date as today) x
  on conflict (auto_key) do nothing
$$;
-- keep photos for 30 days so the database does not fill up
select cron.schedule('eventora-photos', '30 20 * * *', $$ delete from public.task_photos where taken_at < now() - interval '30 days' $$);
