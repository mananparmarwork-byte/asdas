-- Run once after file 32. Safe to run again.
alter table public.branch_people add column if not exists email text;
update public.branch_people p set email = u.email from auth.users u where u.id = p.user_id;
create or replace function public.person_email() returns trigger language plpgsql security definer set search_path = public as $$
begin new.email := (select email from auth.users where id = new.user_id); return new; end $$;
drop trigger if exists person_email_trg on public.branch_people;
create trigger person_email_trg before update of user_id on public.branch_people for each row execute function public.person_email();
-- undo a tick made by mistake, the same day only
create or replace function public.unfinish_task(p uuid) returns void language sql security definer set search_path = public as
$$ update public.branch_tasks set done_at = null, done_notified_at = null where id = p and done_at > now() - interval '24 hours' and person_id = (public.team_me()).id $$;
-- an employee records work they did without being assigned
create or replace function public.log_task(t text) returns void language sql security definer set search_path = public as
$$ insert into public.branch_tasks (tenant_id, branch_id, person_id, title, event_note, done_at, sent_at)
   select m.tenant_id, m.branch_id, m.id, btrim(t), 'Added by employee', now(), now() from (select (public.team_me()).*) m where m.id is not null and btrim(t) <> '' $$;
revoke all on function public.unfinish_task(uuid), public.log_task(text) from public, anon;
grant execute on function public.unfinish_task(uuid), public.log_task(text) to authenticated;
