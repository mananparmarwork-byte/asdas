-- Run once after file 34. Safe to run again.
create table if not exists public.attendance (
  person_id uuid not null references public.branch_people(id) on delete cascade,
  day date not null default (now() at time zone 'Asia/Kolkata')::date,
  in_at timestamptz not null default now(),
  out_at timestamptz,
  primary key (person_id, day)
);
alter table public.attendance enable row level security;
drop policy if exists attendance_read on public.attendance;
create policy attendance_read on public.attendance for select to authenticated
  using (person_id = (public.team_me()).id or public.team_can_assign(person_id));
grant select on public.attendance to authenticated;
-- first tap of the day checks in, the next one checks out
create or replace function public.tap_attendance() returns void language sql security definer set search_path = public as $$
  insert into public.attendance (person_id) select (public.team_me()).id where (public.team_me()).id is not null
  on conflict (person_id, day) do update set out_at = coalesce(attendance.out_at, now()) $$;
create or replace function public.report_task(p uuid, reason text) returns void language sql security definer set search_path = public as $$
  update public.branch_tasks set event_note = left('⚠ Cannot do: ' || reason, 160)
  where id = p and done_at is null and person_id = (public.team_me()).id $$;
revoke all on function public.tap_attendance(), public.report_task(uuid, text) from public, anon;
grant execute on function public.tap_attendance(), public.report_task(uuid, text) to authenticated;
