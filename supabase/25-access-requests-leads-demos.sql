-- ============================================================================
-- Eventora OS — SQL file 25: Request Software Access, lead management (CRM) and Book a Demo.
--
-- SAFE TO RUN ON A LIVE DATABASE: it only ADDS columns/tables/functions and re-creates the lead functions.
-- Old leads are kept (the old status "done" becomes "approved"). Needs file 16 to have been run before.
-- Run it on a STAGING Supabase project first, then on production.
-- It does NOT create any login: an account is only made by you (Super admin -> Add owner) after you approve a request.
-- ============================================================================

-- ---- 1) access_leads: new business fields, follow-up and assignment ---------------------------------
alter table public.access_leads add column if not exists business_type text not null default '';
alter table public.access_leads add column if not exists location text not null default '';
alter table public.access_leads add column if not exists city text not null default '';
alter table public.access_leads add column if not exists state text not null default '';
alter table public.access_leads add column if not exists follow_up_at timestamptz;
alter table public.access_leads add column if not exists assigned_to text not null default '';
alter table public.access_leads add column if not exists source text not null default 'request_form';
alter table public.access_leads add column if not exists last_contact_at timestamptz;
alter table public.access_leads add column if not exists updated_at timestamptz not null default now();

-- replace the old 3-value status rule with the 7 lead statuses
do $$
declare c text;
begin
  for c in select conname from pg_constraint
            where conrelid = 'public.access_leads'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%status%'
  loop
    execute format('alter table public.access_leads drop constraint %I', c);
  end loop;
end $$;
update public.access_leads set status = 'approved' where status = 'done';
alter table public.access_leads add constraint access_leads_status_chk
  check (status in ('new', 'contacted', 'demo_scheduled', 'demo_completed', 'approved', 'rejected', 'activated'));
create index if not exists access_leads_status_idx on public.access_leads (status, created_at desc);
create index if not exists access_leads_followup_idx on public.access_leads (follow_up_at) where follow_up_at is not null;

-- ---- 2) lead history (every important change) ---------------------------------------------------------
create table if not exists public.lead_history (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.access_leads(id) on delete cascade,
  created_at timestamptz not null default now(),
  actor text not null default '',
  kind text not null check (kind in ('created', 'status', 'note', 'call', 'follow_up', 'assigned', 'demo', 'converted')),
  detail text not null default ''
);
create index if not exists lead_history_lead_idx on public.lead_history (lead_id, created_at desc);
alter table public.lead_history enable row level security;
revoke all on public.lead_history from anon, authenticated;

-- ---- 3) demo requests -----------------------------------------------------------------------------------
create table if not exists public.demo_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  business text not null,
  name text not null,
  phone text not null,
  email text not null default '',
  business_type text not null default '',
  mode text not null default 'online' check (mode in ('online', 'in_person')),
  preferred_date date not null,
  preferred_time text not null check (preferred_time ~ '^[0-2][0-9]:[0-5][0-9]$'),
  message text not null default '',
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rescheduled', 'rejected', 'completed')),
  scheduled_date date,
  scheduled_time text check (scheduled_time is null or scheduled_time ~ '^[0-2][0-9]:[0-5][0-9]$'),
  admin_notes text not null default '',
  lead_id uuid references public.access_leads(id) on delete set null,
  reminder_sent_at timestamptz
);
-- two confirmed demos can never share the same date and time (no double booking)
create unique index if not exists demo_requests_no_double_booking
  on public.demo_requests (scheduled_date, scheduled_time) where status in ('accepted', 'rescheduled');
create index if not exists demo_requests_status_idx on public.demo_requests (status, preferred_date);
alter table public.demo_requests enable row level security;
revoke all on public.demo_requests from anon, authenticated;

-- ---- 4) e-mail queue (sent by the Edge Function send-lead-emails) -------------------------------------
create table if not exists public.email_outbox (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('admin_new_request', 'customer_ack', 'admin_new_demo', 'demo_ack', 'demo_confirmed', 'demo_reminder', 'admin_followup_digest')),
  to_email text not null default '',      -- empty = the admin address configured in the function
  payload jsonb not null default '{}'::jsonb,
  sent_at timestamptz,
  attempts integer not null default 0,
  last_error text
);
create index if not exists email_outbox_pending_idx on public.email_outbox (created_at) where sent_at is null;
alter table public.email_outbox enable row level security;
revoke all on public.email_outbox from anon, authenticated;

-- ---- 5) helpers ---------------------------------------------------------------------------------------------
create or replace function public._actor_name()
returns text language sql stable security definer set search_path = public as $$
  select coalesce((select email from auth.users where id = auth.uid()), 'system');
$$;
revoke all on function public._actor_name() from public, anon, authenticated;

create or replace function public._lead_log(p_lead uuid, p_kind text, p_detail text)
returns void language sql security definer set search_path = public as $$
  insert into public.lead_history (lead_id, actor, kind, detail) values (p_lead, public._actor_name(), p_kind, left(coalesce(p_detail, ''), 2000));
$$;
revoke all on function public._lead_log(uuid, text, text) from public, anon, authenticated;

create or replace function public._lead_json(l public.access_leads)
returns jsonb language sql stable as $$
  select jsonb_build_object('id', l.id, 'createdAt', l.created_at, 'updatedAt', l.updated_at, 'name', l.name, 'business', l.business,
    'phone', l.phone, 'email', l.email, 'message', l.message, 'status', l.status, 'businessType', l.business_type, 'location', l.location,
    'city', l.city, 'state', l.state, 'followUpAt', l.follow_up_at, 'assignedTo', l.assigned_to, 'source', l.source, 'lastContactAt', l.last_contact_at);
$$;
revoke all on function public._lead_json(public.access_leads) from public, anon, authenticated;

-- ---- 6) PUBLIC: Request Software Access ------------------------------------------------------------------
-- Validates everything again on the server (the browser checks are only for convenience), stops simple spam and duplicates,
-- saves the request, queues the e-mails and NEVER creates an account.
create or replace function public.submit_access_request(
  p_business text, p_name text, p_phone text, p_business_type text, p_location text, p_city text, p_state text,
  p_email text, p_message text, p_website text default '')
returns void language plpgsql security definer set search_path = public as $$
declare
  biz text := left(btrim(coalesce(p_business, '')), 100);
  nm text := left(btrim(coalesce(p_name, '')), 80);
  ph text := regexp_replace(coalesce(p_phone, ''), '[\s\-\(\)]', '', 'g');
  bt text := btrim(coalesce(p_business_type, ''));
  loc text := left(btrim(coalesce(p_location, '')), 160);
  ct text := left(btrim(coalesce(p_city, '')), 60);
  st text := left(btrim(coalesce(p_state, '')), 60);
  em text := lower(left(btrim(coalesce(p_email, '')), 120));
  msg text := left(btrim(coalesce(p_message, '')), 1000);
  lid uuid;
begin
  -- hidden "website" field: real people never fill it, simple bots do. Pretend it worked.
  if btrim(coalesce(p_website, '')) <> '' then return; end if;

  if char_length(biz) < 2 then raise exception 'Please enter your business name.'; end if;
  if char_length(nm) < 2 then raise exception 'Please enter the contact person''s name.'; end if;
  if char_length(ph) > 10 then ph := regexp_replace(ph, '^(\+91|91|0)', ''); end if;   -- strip a country code / leading 0 only from longer numbers
  if ph !~ '^[6-9][0-9]{9}$' then raise exception 'Please enter a valid 10-digit Indian mobile number.'; end if;
  if bt not in ('Banquet Hall', 'Party Plot', 'Restaurant', 'Other') then raise exception 'Please choose your business type.'; end if;
  if char_length(loc) < 3 then raise exception 'Please enter the business location and area.'; end if;
  if char_length(ct) < 2 then raise exception 'Please enter the city.'; end if;
  if char_length(st) < 2 then raise exception 'Please enter the state.'; end if;
  if em !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' then raise exception 'Please enter a valid email address.'; end if;
  if char_length(msg) < 10 then raise exception 'Please briefly describe your business and requirements.'; end if;

  -- spam control: overall limit, and no repeat of the same mobile/email inside 24 hours (looks successful, stores nothing twice)
  if (select count(*) from public.access_leads where created_at > now() - interval '1 hour') >= 60 then
    raise exception 'We are receiving many requests right now. Please try again later or call +91 9016245260.';
  end if;
  if exists (select 1 from public.access_leads where created_at > now() - interval '24 hours' and (phone = ph or email = em)) then return; end if;

  insert into public.access_leads (name, business, phone, email, message, business_type, location, city, state, source)
  values (nm, biz, ph, em, msg, bt, loc, ct, st, 'request_form') returning id into lid;
  insert into public.lead_history (lead_id, actor, kind, detail) values (lid, 'website visitor', 'created', 'Access request submitted from the website.');

  insert into public.email_outbox (kind, to_email, payload) values
    ('admin_new_request', '', jsonb_build_object('id', lid, 'business', biz, 'name', nm, 'phone', ph, 'email', em, 'businessType', bt, 'location', loc, 'city', ct, 'state', st, 'message', msg)),
    ('customer_ack', em, jsonb_build_object('name', nm, 'business', biz));
end $$;
revoke all on function public.submit_access_request(text, text, text, text, text, text, text, text, text, text) from public;
grant execute on function public.submit_access_request(text, text, text, text, text, text, text, text, text, text) to anon, authenticated;

-- ---- 7) PUBLIC: Book a Demo -------------------------------------------------------------------------------------
create or replace function public.demo_taken_slots(p_date date)
returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(scheduled_time), '{}') from public.demo_requests
   where scheduled_date = p_date and status in ('accepted', 'rescheduled');
$$;
revoke all on function public.demo_taken_slots(date) from public;
grant execute on function public.demo_taken_slots(date) to anon, authenticated;

create or replace function public.submit_demo_request(
  p_business text, p_name text, p_phone text, p_email text, p_business_type text, p_mode text,
  p_date date, p_time text, p_message text, p_website text default '')
returns void language plpgsql security definer set search_path = public as $$
declare
  biz text := left(btrim(coalesce(p_business, '')), 100);
  nm text := left(btrim(coalesce(p_name, '')), 80);
  ph text := regexp_replace(coalesce(p_phone, ''), '[\s\-\(\)]', '', 'g');
  em text := lower(left(btrim(coalesce(p_email, '')), 120));
  bt text := btrim(coalesce(p_business_type, ''));
  msg text := left(btrim(coalesce(p_message, '')), 1000);
  today date := (now() at time zone 'Asia/Kolkata')::date;
  slots text[] := array['10:00','11:00','12:00','13:00','14:00','15:00','16:00','17:00','18:00'];
  did uuid;
begin
  if btrim(coalesce(p_website, '')) <> '' then return; end if;
  if char_length(biz) < 2 then raise exception 'Please enter your business name.'; end if;
  if char_length(nm) < 2 then raise exception 'Please enter your name.'; end if;
  if char_length(ph) > 10 then ph := regexp_replace(ph, '^(\+91|91|0)', ''); end if;   -- strip a country code / leading 0 only from longer numbers
  if ph !~ '^[6-9][0-9]{9}$' then raise exception 'Please enter a valid 10-digit Indian mobile number.'; end if;
  if em <> '' and em !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' then raise exception 'Please enter a valid email address or leave it empty.'; end if;
  if bt not in ('Banquet Hall', 'Party Plot', 'Restaurant', 'Other') then raise exception 'Please choose your business type.'; end if;
  if p_mode not in ('online', 'in_person') then raise exception 'Please choose online or in-person.'; end if;
  if p_date is null or p_date <= today or p_date > today + 60 then raise exception 'Please choose a date from tomorrow up to 60 days ahead.'; end if;
  if not (p_time = any (slots)) then raise exception 'Please choose one of the listed times.'; end if;

  if (select count(*) from public.demo_requests where created_at > now() - interval '1 hour') >= 40 then
    raise exception 'We are receiving many requests right now. Please try again later or call +91 9016245260.';
  end if;
  if exists (select 1 from public.demo_requests where created_at > now() - interval '24 hours' and phone = ph and status in ('pending', 'accepted', 'rescheduled')) then return; end if;
  if exists (select 1 from public.demo_requests where status in ('accepted', 'rescheduled') and scheduled_date = p_date and scheduled_time = p_time) then
    raise exception 'That time has just been taken. Please pick another time.';
  end if;

  insert into public.demo_requests (business, name, phone, email, business_type, mode, preferred_date, preferred_time, message)
  values (biz, nm, ph, em, bt, p_mode, p_date, p_time, msg) returning id into did;

  insert into public.email_outbox (kind, to_email, payload) values
    ('admin_new_demo', '', jsonb_build_object('id', did, 'business', biz, 'name', nm, 'phone', ph, 'email', em, 'businessType', bt, 'mode', p_mode, 'date', p_date, 'time', p_time, 'message', msg));
  if em <> '' then
    insert into public.email_outbox (kind, to_email, payload) values
      ('demo_ack', em, jsonb_build_object('name', nm, 'business', biz, 'mode', p_mode, 'date', p_date, 'time', p_time));
  end if;
end $$;
revoke all on function public.submit_demo_request(text, text, text, text, text, text, date, text, text, text) from public;
grant execute on function public.submit_demo_request(text, text, text, text, text, text, date, text, text, text) to anon, authenticated;

-- ---- 8) ADMIN (software owner only): leads ------------------------------------------------------------------------
create or replace function public.platform_list_leads()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Not allowed.'; end if;
  return coalesce((select jsonb_agg(public._lead_json(l) order by l.created_at desc)
                     from public.access_leads l
                    where l.id in (select id from public.access_leads order by created_at desc limit 1000)), '[]'::jsonb);
end $$;

-- old signature kept so older screens keep working; "done" now means "approved"
create or replace function public.platform_set_lead(p_id uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
declare old text;
begin
  if not public.is_platform_admin() then raise exception 'Not allowed.'; end if;
  if p_status = 'delete' then delete from public.access_leads where id = p_id; return; end if;
  if p_status = 'done' then p_status := 'approved'; end if;
  if p_status not in ('new', 'contacted', 'demo_scheduled', 'demo_completed', 'approved', 'rejected', 'activated') then raise exception 'Unknown status.'; end if;
  select status into old from public.access_leads where id = p_id;
  if old is null then raise exception 'Lead not found.'; end if;
  if old = p_status then return; end if;
  update public.access_leads set status = p_status, updated_at = now() where id = p_id;
  perform public._lead_log(p_id, 'status', old || ' → ' || p_status);
end $$;

-- change follow-up date and/or assignee: p_patch = {"followUpAt": "2026-12-20T10:00:00Z" | null, "assignedTo": "Name"}
create or replace function public.platform_update_lead(p_id uuid, p_patch jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare l public.access_leads; fu timestamptz; asg text;
begin
  if not public.is_platform_admin() then raise exception 'Not allowed.'; end if;
  select * into l from public.access_leads where id = p_id;
  if l.id is null then raise exception 'Lead not found.'; end if;
  if p_patch ? 'followUpAt' then
    fu := nullif(p_patch ->> 'followUpAt', '')::timestamptz;
    if fu is distinct from l.follow_up_at then
      update public.access_leads set follow_up_at = fu, updated_at = now() where id = p_id;
      perform public._lead_log(p_id, 'follow_up', case when fu is null then 'Follow-up cleared' else 'Follow-up set for ' || to_char(fu at time zone 'Asia/Kolkata', 'DD Mon YYYY HH24:MI') end);
    end if;
  end if;
  if p_patch ? 'assignedTo' then
    asg := left(btrim(coalesce(p_patch ->> 'assignedTo', '')), 80);
    if asg is distinct from l.assigned_to then
      update public.access_leads set assigned_to = asg, updated_at = now() where id = p_id;
      perform public._lead_log(p_id, 'assigned', case when asg = '' then 'Unassigned' else 'Assigned to ' || asg end);
    end if;
  end if;
end $$;

-- internal note or a recorded call ("kind": note | call)
create or replace function public.platform_add_lead_event(p_id uuid, p_kind text, p_text text)
returns void language plpgsql security definer set search_path = public as $$
declare t text := left(btrim(coalesce(p_text, '')), 2000); st text;
begin
  if not public.is_platform_admin() then raise exception 'Not allowed.'; end if;
  if p_kind not in ('note', 'call') then raise exception 'Unknown entry type.'; end if;
  if char_length(t) < 1 then raise exception 'Please write something first.'; end if;
  select status into st from public.access_leads where id = p_id;
  if st is null then raise exception 'Lead not found.'; end if;
  perform public._lead_log(p_id, p_kind, t);
  if p_kind = 'call' then
    update public.access_leads set last_contact_at = now(), updated_at = now(), status = case when status = 'new' then 'contacted' else status end where id = p_id;
    if st = 'new' then perform public._lead_log(p_id, 'status', 'new → contacted'); end if;
  else
    update public.access_leads set updated_at = now() where id = p_id;
  end if;
end $$;

create or replace function public.platform_lead_history(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Not allowed.'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'createdAt', h.created_at, 'actor', h.actor, 'kind', h.kind, 'detail', h.detail) order by h.created_at desc)
                     from public.lead_history h where h.lead_id = p_id), '[]'::jsonb);
end $$;

-- ---- 9) ADMIN: demo requests ------------------------------------------------------------------------------------------
create or replace function public._demo_json(d public.demo_requests)
returns jsonb language sql stable as $$
  select jsonb_build_object('id', d.id, 'createdAt', d.created_at, 'business', d.business, 'name', d.name, 'phone', d.phone, 'email', d.email,
    'businessType', d.business_type, 'mode', d.mode, 'preferredDate', d.preferred_date, 'preferredTime', d.preferred_time, 'message', d.message,
    'status', d.status, 'scheduledDate', d.scheduled_date, 'scheduledTime', d.scheduled_time, 'adminNotes', d.admin_notes, 'leadId', d.lead_id);
$$;
revoke all on function public._demo_json(public.demo_requests) from public, anon, authenticated;

create or replace function public.platform_list_demos()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Not allowed.'; end if;
  return coalesce((select jsonb_agg(public._demo_json(d) order by (d.status = 'pending') desc, coalesce(d.scheduled_date, d.preferred_date), d.created_at desc)
                     from public.demo_requests d
                    where d.id in (select id from public.demo_requests order by created_at desc limit 500)), '[]'::jsonb);
end $$;

-- p_patch = {"status": accepted|rescheduled|rejected|completed|pending, "scheduledDate": "YYYY-MM-DD", "scheduledTime": "HH:MM", "adminNotes": "..."}
create or replace function public.platform_update_demo(p_id uuid, p_patch jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare d public.demo_requests; ns text; sd date; stime text; notes text;
begin
  if not public.is_platform_admin() then raise exception 'Not allowed.'; end if;
  select * into d from public.demo_requests where id = p_id;
  if d.id is null then raise exception 'Demo request not found.'; end if;
  ns := coalesce(p_patch ->> 'status', d.status);
  if ns not in ('pending', 'accepted', 'rescheduled', 'rejected', 'completed') then raise exception 'Unknown status.'; end if;
  notes := case when p_patch ? 'adminNotes' then left(coalesce(p_patch ->> 'adminNotes', ''), 2000) else d.admin_notes end;
  sd := coalesce(nullif(p_patch ->> 'scheduledDate', '')::date, d.scheduled_date, d.preferred_date);
  stime := coalesce(nullif(p_patch ->> 'scheduledTime', ''), d.scheduled_time, d.preferred_time);
  if ns in ('accepted', 'rescheduled') then
    if exists (select 1 from public.demo_requests x where x.id <> p_id and x.status in ('accepted', 'rescheduled') and x.scheduled_date = sd and x.scheduled_time = stime) then
      raise exception 'Another demo is already booked on % at %.', to_char(sd, 'DD Mon YYYY'), stime;
    end if;
  end if;
  update public.demo_requests set status = ns, admin_notes = notes, updated_at = now(),
         scheduled_date = case when ns in ('accepted', 'rescheduled', 'completed') then sd else scheduled_date end,
         scheduled_time = case when ns in ('accepted', 'rescheduled', 'completed') then stime else scheduled_time end,
         reminder_sent_at = case when ns = 'rescheduled' then null else reminder_sent_at end
   where id = p_id;
  if ns in ('accepted', 'rescheduled') and d.email <> '' and (d.status <> ns or sd is distinct from d.scheduled_date or stime is distinct from d.scheduled_time) then
    insert into public.email_outbox (kind, to_email, payload) values
      ('demo_confirmed', d.email, jsonb_build_object('name', d.name, 'business', d.business, 'mode', d.mode, 'date', sd, 'time', stime, 'rescheduled', ns = 'rescheduled'));
  end if;
  if d.lead_id is not null and ns <> d.status then
    perform public._lead_log(d.lead_id, 'demo', 'Demo ' || ns || case when ns in ('accepted', 'rescheduled', 'completed') then ' (' || to_char(sd, 'DD Mon YYYY') || ' ' || stime || ')' else '' end);
    if ns = 'accepted' or ns = 'rescheduled' then update public.access_leads set status = 'demo_scheduled', updated_at = now() where id = d.lead_id and status in ('new', 'contacted', 'demo_scheduled'); end if;
    if ns = 'completed' then update public.access_leads set status = 'demo_completed', updated_at = now() where id = d.lead_id and status in ('new', 'contacted', 'demo_scheduled'); end if;
  end if;
end $$;

-- turn a demo into an APPROVED access request (still no login is created; you add the owner afterwards)
create or replace function public.platform_demo_to_lead(p_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare d public.demo_requests; lid uuid;
begin
  if not public.is_platform_admin() then raise exception 'Not allowed.'; end if;
  select * into d from public.demo_requests where id = p_id;
  if d.id is null then raise exception 'Demo request not found.'; end if;
  if d.lead_id is not null then return d.lead_id; end if;
  insert into public.access_leads (name, business, phone, email, message, business_type, status, source)
  values (d.name, d.business, d.phone, d.email, left(d.message, 1000), d.business_type, 'approved', 'demo') returning id into lid;
  update public.demo_requests set lead_id = lid, updated_at = now() where id = p_id;
  perform public._lead_log(lid, 'converted', 'Created from a demo request and approved.');
  return lid;
end $$;

-- ---- 10) ADMIN: counts for the badge (new requests + waiting demos + follow-ups that are due) ----------------------------------
create or replace function public.platform_inbox_counts()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Not allowed.'; end if;
  return jsonb_build_object(
    'requests', (select count(*) from public.requests where status = 'pending'),
    'leads', (select count(*) from public.access_leads where status = 'new'
                 or (follow_up_at is not null and follow_up_at <= now() and status not in ('approved', 'rejected', 'activated')))
             + (select count(*) from public.demo_requests where status = 'pending'));
end $$;

-- ---- 11) conversion funnel numbers ---------------------------------------------------------------------------------------------------
create or replace function public.platform_lead_funnel()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Not allowed.'; end if;
  return jsonb_build_object(
    'total', (select count(*) from public.access_leads),
    'contacted', (select count(*) from public.access_leads where status <> 'new'),
    'demo', (select count(*) from public.access_leads where status in ('demo_scheduled', 'demo_completed', 'approved', 'activated')),
    'approved', (select count(*) from public.access_leads where status in ('approved', 'activated')),
    'activated', (select count(*) from public.access_leads where status = 'activated'));
end $$;

-- ---- 12) who may call what -------------------------------------------------------------------------------------------------------------------
revoke all on function public.platform_list_leads() from public, anon;
revoke all on function public.platform_set_lead(uuid, text) from public, anon;
revoke all on function public.platform_update_lead(uuid, jsonb) from public, anon;
revoke all on function public.platform_add_lead_event(uuid, text, text) from public, anon;
revoke all on function public.platform_lead_history(uuid) from public, anon;
revoke all on function public.platform_list_demos() from public, anon;
revoke all on function public.platform_update_demo(uuid, jsonb) from public, anon;
revoke all on function public.platform_demo_to_lead(uuid) from public, anon;
revoke all on function public.platform_inbox_counts() from public, anon;
revoke all on function public.platform_lead_funnel() from public, anon;
grant execute on function public.platform_list_leads() to authenticated;
grant execute on function public.platform_set_lead(uuid, text) to authenticated;
grant execute on function public.platform_update_lead(uuid, jsonb) to authenticated;
grant execute on function public.platform_add_lead_event(uuid, text, text) to authenticated;
grant execute on function public.platform_lead_history(uuid) to authenticated;
grant execute on function public.platform_list_demos() to authenticated;
grant execute on function public.platform_update_demo(uuid, jsonb) to authenticated;
grant execute on function public.platform_demo_to_lead(uuid) to authenticated;
grant execute on function public.platform_inbox_counts() to authenticated;
grant execute on function public.platform_lead_funnel() to authenticated;
-- (each of them still checks is_platform_admin() inside, so a normal owner or employee gets "Not allowed.")

-- ---- check ---------------------------------------------------------------------------------------------------------------------------------------------
select 'access_leads new columns' as item, case when (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'access_leads' and column_name in ('business_type', 'city', 'state', 'follow_up_at', 'assigned_to')) = 5 then 'OK' else 'MISSING' end as status
union all select 'lead_history table', case when to_regclass('public.lead_history') is not null then 'OK' else 'MISSING' end
union all select 'demo_requests table', case when to_regclass('public.demo_requests') is not null then 'OK' else 'MISSING' end
union all select 'no double-booked demos (unique index)', case when to_regclass('public.demo_requests_no_double_booking') is not null then 'OK' else 'MISSING' end
union all select 'e-mail queue', case when to_regclass('public.email_outbox') is not null then 'OK' else 'MISSING' end
union all select 'public form function', case when to_regprocedure('public.submit_access_request(text,text,text,text,text,text,text,text,text,text)') is not null then 'OK' else 'MISSING' end
union all select 'tables closed to the public (no direct access)', case when has_table_privilege('anon', 'public.access_leads', 'select') or has_table_privilege('anon', 'public.demo_requests', 'select') or has_table_privilege('anon', 'public.email_outbox', 'select') or has_table_privilege('anon', 'public.lead_history', 'select') then 'PROBLEM' else 'OK' end;
