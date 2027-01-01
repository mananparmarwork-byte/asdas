-- Run once in Supabase > SQL Editor. Safe to run again.
-- Suspending ends access at once (0 days left).
create or replace function public.platform_set_subscription(p_tenant uuid, p_status text, p_extend_days integer)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Not allowed.'; end if;
  if p_status is not null and p_status not in ('trialing', 'active', 'past_due', 'cancelled', 'expired') then raise exception 'Invalid status.'; end if;
  insert into public.subscriptions (tenant_id) values (p_tenant) on conflict (tenant_id) do nothing;
  if p_status is not null then update public.subscriptions set status = p_status, updated_at = now() where tenant_id = p_tenant; end if;
  if p_status = 'expired' then
    update public.subscriptions set current_period_end = now(), trial_ends_at = least(trial_ends_at, now()) where tenant_id = p_tenant;
  end if;
  if coalesce(p_extend_days, 0) > 0 then
    if (select status from public.subscriptions where tenant_id = p_tenant) = 'trialing' then
      update public.subscriptions set trial_ends_at = greatest(coalesce(trial_ends_at, now()), now()) + make_interval(days => p_extend_days), updated_at = now() where tenant_id = p_tenant;
    else
      update public.subscriptions set current_period_end = greatest(coalesce(current_period_end, now()), now()) + make_interval(days => p_extend_days),
        status = case when status in ('expired', 'past_due', 'cancelled') then 'active' else status end, updated_at = now() where tenant_id = p_tenant;
    end if;
  end if;
end $$;

-- Set the end date to any future day, earlier or later, without touching payments or "free access".
create or replace function public.platform_set_end_date(p_tenant uuid, p_until timestamptz)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'Not allowed.'; end if;
  if p_until is null or p_until <= now() or p_until > now() + interval '50 years' then raise exception 'Choose a future end date.'; end if;
  update public.subscriptions set
    status = case when status = 'trialing' then 'trialing' else 'active' end,
    trial_ends_at = case when status = 'trialing' then p_until else trial_ends_at end,
    current_period_end = case when status = 'trialing' then current_period_end else p_until end,
    updated_at = now()
  where tenant_id = p_tenant;
  if not found then raise exception 'This business has no plan yet. Use Give access.'; end if;
end $$;
revoke all on function public.platform_set_end_date(uuid, timestamptz) from public, anon;
grant execute on function public.platform_set_end_date(uuid, timestamptz) to authenticated;

-- Businesses suspended earlier: remove their left-over days.
update public.subscriptions set current_period_end = now() where status = 'expired' and current_period_end > now();
