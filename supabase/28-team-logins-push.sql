-- Run once after file 27. Team member logins, push subscriptions, instant/day tasks and automatic event tasks.
alter table public.branch_people add column if not exists user_id uuid unique, add column if not exists can_manage boolean not null default false;

create table if not exists public.task_rules (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default public.my_tenant(),
  branch_id uuid not null,
  person_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  anchor text not null check (anchor in ('before_start','before_end','after_end','daily')),
  minutes integer not null default 0 check (minutes between 0 and 20160),
  daily_time time not null default '10:00',
  notice integer not null default 60 check (notice between 0 and 20160),
  foreign key (branch_id, tenant_id) references public.branches (id, tenant_id) on delete cascade,
  foreign key (person_id, branch_id) references public.branch_people (id, branch_id) on delete cascade
);

alter table public.branch_tasks
  add column if not exists timing text not null default 'now' check (timing in ('now','day','auto')),
  add column if not exists due_at timestamptz,
  add column if not exists notify_at timestamptz not null default now(),
  add column if not exists sent_at timestamptz,
  add column if not exists done_notified_at timestamptz,
  add column if not exists auto_key text unique,
  add column if not exists rule_id uuid references public.task_rules(id) on delete cascade,
  add column if not exists quote_ref text;
update public.branch_tasks set sent_at = now() where sent_at is null;

create table if not exists public.push_subs (
  user_id uuid not null default auth.uid(),
  endpoint text not null check (endpoint ~ '^https://([a-z0-9.-]+\.)?(googleapis\.com|push\.apple\.com|mozilla\.com|windows\.com)/'),
  p256dh text not null,
  auth text not null,
  primary key (user_id, endpoint)
);

-- who is the signed-in team member?
create or replace function public.team_me() returns public.branch_people language sql stable security definer set search_path = public as
$$ select * from public.branch_people where user_id = auth.uid() limit 1 $$;
create or replace function public.team_can_assign(p uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.branch_people x, public.branch_people me
     where me.user_id = auth.uid() and me.can_manage and x.id = p and x.branch_id = me.branch_id and (x.id = me.id or x.manager_id = me.id)) $$;
create or replace function public.finish_task(p uuid) returns void language sql security definer set search_path = public as
$$ update public.branch_tasks set done_at = now() where id = p and done_at is null and person_id = (public.team_me()).id $$;
revoke all on function public.team_me(), public.team_can_assign(uuid), public.finish_task(uuid) from public, anon;
grant execute on function public.team_me(), public.team_can_assign(uuid), public.finish_task(uuid) to authenticated;

-- the login link (user_id) can only be written by the server
revoke insert, update on public.branch_people from authenticated;
grant insert (id, branch_id, role, name, phone, manager_id, can_manage), update (role, name, phone, manager_id, can_manage) on public.branch_people to authenticated;

alter table public.task_rules enable row level security;
alter table public.push_subs enable row level security;
revoke all on public.task_rules, public.push_subs from anon, authenticated;
grant select, insert, update, delete on public.task_rules, public.push_subs to authenticated;

drop policy if exists push_own on public.push_subs;
create policy push_own on public.push_subs for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists people_member on public.branch_people;
create policy people_member on public.branch_people for select to authenticated
  using (user_id = auth.uid() or public.team_can_assign(id) or id = (public.team_me()).manager_id);
drop policy if exists tasks_member_read on public.branch_tasks;
create policy tasks_member_read on public.branch_tasks for select to authenticated
  using (person_id = (public.team_me()).id or public.team_can_assign(person_id));
drop policy if exists tasks_manager_add on public.branch_tasks;
create policy tasks_manager_add on public.branch_tasks for insert to authenticated
  with check (public.team_can_assign(person_id) and branch_id = (public.team_me()).branch_id and tenant_id = (public.team_me()).tenant_id);
drop policy if exists rules_owner on public.task_rules;
create policy rules_owner on public.task_rules for all to authenticated
  using (tenant_id = public.my_tenant() and public.is_admin())
  with check (tenant_id = public.my_tenant() and public.is_admin() and public.tenant_writable(tenant_id));
drop policy if exists rules_manager on public.task_rules;
create policy rules_manager on public.task_rules for all to authenticated
  using (public.team_can_assign(person_id))
  with check (public.team_can_assign(person_id) and branch_id = (public.team_me()).branch_id and tenant_id = (public.team_me()).tenant_id);
-- managers without an app account need the tenant filled in
alter table public.branch_tasks alter column tenant_id set default coalesce(public.my_tenant(), (public.team_me()).tenant_id);
alter table public.task_rules alter column tenant_id set default coalesce(public.my_tenant(), (public.team_me()).tenant_id);

-- creates the automatic tasks. Events without a time count as 09:00 to 23:00 (India time).
create or replace function public.generate_team_tasks() returns void language plpgsql security definer set search_path = public as $$
declare today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  delete from public.branch_tasks t where t.quote_ref is not null and t.sent_at is null and t.done_at is null
    and not exists (select 1 from public.quotes q where q.tenant_id = t.tenant_id and q.reference = t.quote_ref and q.status = 'confirmed'
      and coalesce(q.pricing -> 'eventDates', jsonb_build_array(q.event_date::text)) ? split_part(t.auto_key, '|', 3));

  insert into public.branch_tasks (tenant_id, branch_id, person_id, title, event_note, timing, due_at, notify_at, auto_key, rule_id, quote_ref)
  select r.tenant_id, r.branch_id, r.person_id, r.title, q.customer_name || ', ' || to_char(d::date, 'DD Mon'), 'auto', x.due,
         x.due - make_interval(mins => r.notice), r.id || '|' || q.reference || '|' || d, r.id, q.reference
    from public.task_rules r
    join public.quotes q on q.tenant_id = r.tenant_id and q.branch_id = r.branch_id and q.status = 'confirmed'
    cross join lateral jsonb_array_elements_text(coalesce(q.pricing -> 'eventDates', jsonb_build_array(q.event_date::text))) d
    cross join lateral (select coalesce((q.pricing -> 'eventSlots' -> d ->> 'start')::time, '09:00') as s,
                               coalesce((q.pricing -> 'eventSlots' -> d ->> 'end')::time, '23:00') as e) h
    cross join lateral (select (case r.anchor
        when 'before_start' then d::date + h.s - make_interval(mins => r.minutes)
        when 'before_end' then d::date + h.e + (case when h.e <= h.s then interval '1 day' else interval '0' end) - make_interval(mins => r.minutes)
        else d::date + h.e + (case when h.e <= h.s then interval '1 day' else interval '0' end) + make_interval(mins => r.minutes)
      end) at time zone 'Asia/Kolkata' as due) x
   where r.anchor <> 'daily' and d::date between today - 1 and today + 30 and x.due > now() - interval '1 hour'
  on conflict (auto_key) do update set due_at = excluded.due_at, notify_at = excluded.notify_at where branch_tasks.sent_at is null;

  insert into public.branch_tasks (tenant_id, branch_id, person_id, title, timing, due_at, notify_at, auto_key, rule_id)
  select r.tenant_id, r.branch_id, r.person_id, r.title, 'auto', (today + r.daily_time) at time zone 'Asia/Kolkata',
         ((today + r.daily_time) at time zone 'Asia/Kolkata') - make_interval(mins => r.notice), r.id || '|' || today, r.id
    from public.task_rules r where r.anchor = 'daily'
  on conflict (auto_key) do nothing;
end $$;
revoke all on function public.generate_team_tasks() from public, anon, authenticated;
grant execute on function public.generate_team_tasks() to service_role;
grant select, update on public.branch_tasks to service_role;
grant select, update on public.branch_people to service_role;
grant select, delete on public.push_subs to service_role;
