-- Run after file 37. Safe to run again.
alter table public.attendance add column if not exists in_photo text, add column if not exists out_photo text;
drop function if exists public.tap_attendance();
-- first photo of the day checks in, the next checks out; the server sets date and time
create or replace function public.tap_attendance(photo text) returns void language plpgsql security definer set search_path = public as $$
declare me uuid := (public.team_me()).id;
begin
  if me is null then return; end if;
  if photo is null or photo not like 'data:image/jpeg;base64,%' or length(photo) > 600000 then
    raise exception 'A camera photo is needed.';
  end if;
  insert into public.attendance (person_id, in_photo) values (me, photo)
  on conflict (person_id, day) do update set out_at = now(), out_photo = photo where attendance.out_at is null;
end $$;
revoke all on function public.tap_attendance(text) from public, anon;
grant execute on function public.tap_attendance(text) to authenticated;
-- pictures go after 12 hours, the dates and times stay
select cron.schedule('eventora-photos', '0 * * * *', $$
  delete from public.task_photos p using public.branch_tasks t where t.id = p.task_id and t.done_at < now() - interval '12 hours';
  update public.attendance set in_photo = null where in_photo is not null and in_at < now() - interval '12 hours';
  update public.attendance set out_photo = null where out_photo is not null and out_at < now() - interval '12 hours';
$$);
