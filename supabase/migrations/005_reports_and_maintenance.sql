-- 005_reports_and_maintenance.sql

-- Totals are computed here because the API caps how many rows a client can fetch.
create function public.admin_stats()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then
    raise exception 'Administrators only' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'students', (select count(*) from public.profiles where role = 'student'),
    'awaiting_review', (select count(*) from public.applications where status in ('applied','reviewed')),
    'awaiting_payment', (select count(*) from public.applications where status = 'approved'),
    'active_passes', (select count(*) from public.passes
                      where status = 'active' and public.ist_today() between start_date and end_date),
    'collected_paise', (select coalesce(sum(amount_paise), 0) from public.payments where status = 'captured'),
    'routes', (select coalesce(jsonb_agg(jsonb_build_object(
                 'id', r.id, 'name', r.name, 'code', r.code, 'total_seats', r.total_seats,
                 'seats_left', public.route_seats_left(r.id)) order by r.name), '[]')
               from public.routes r where r.active)
  );
end $$;

create function public.admin_revenue_by_month(p_months integer default 12)
returns table (month date, amount_paise bigint, payments bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then
    raise exception 'Administrators only' using errcode = '42501';
  end if;
  return query
    select m::date, coalesce(sum(p.amount_paise), 0)::bigint, count(p.id)
    from generate_series(
      date_trunc('month', public.ist_today()::timestamp) - make_interval(months => least(greatest(p_months, 1), 36) - 1),
      date_trunc('month', public.ist_today()::timestamp),
      interval '1 month') m
    left join public.payments p
      on p.status = 'captured' and date_trunc('month', p.created_at at time zone 'Asia/Kolkata') = m
    group by m order by m;
end $$;

-- Once a day: expire old passes, send reminders at 15, 7, 1 and 0 days, drop stale holds.
create function public.run_pass_maintenance()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_today date := public.ist_today();
  v_expired integer;
  v_reminded integer;
begin
  with done as (
    update public.passes set status = 'expired' where status = 'active' and end_date < v_today returning application_id
  )
  update public.applications a set status = 'expired', updated_at = now() from done where a.id = done.application_id;
  get diagnostics v_expired = row_count;

  insert into public.notifications (user_id, type, title, message, expiry_notice_type)
  select p.student_id, 'expiry_reminder',
         case p.end_date - v_today
           when 0 then 'Pass expires today'
           when 1 then 'Pass expires tomorrow'
           else 'Pass expires in ' || (p.end_date - v_today) || ' days' end,
         'Your bus pass is valid until ' || to_char(p.end_date, 'DD Mon YYYY') || '. Renew it to keep travelling.',
         'expiry_' || (p.end_date - v_today) || 'd:' || p.id
  from public.passes p
  where p.status = 'active' and p.end_date - v_today in (15, 7, 1, 0)
    and not exists (select 1 from public.passes n where n.renewed_from = p.id and n.status = 'active')
  on conflict do nothing;
  get diagnostics v_reminded = row_count;

  delete from public.seat_reservations where expires_at < now();
  return jsonb_build_object('expired', v_expired, 'reminded', v_reminded);
end $$;

-- ============================================
-- Who may call what
-- ============================================

do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in (
      'current_user_role','is_super_admin','is_faculty_of','handle_new_user','guard_profile_update','ist_today',
      'notify','route_seats_left','route_availability','submit_application','cancel_application',
      'review_application','revoke_pass','verify_pass','prepare_payment','confirm_payment','fail_payment',
      'refund_payment','audit_row_change','admin_stats','admin_revenue_by_month','run_pass_maintenance')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
    if f.proname in ('current_user_role','is_super_admin','is_faculty_of','ist_today','route_availability',
                     'submit_application','cancel_application','review_application','revoke_pass','verify_pass',
                     'admin_stats','admin_revenue_by_month') then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;

-- ============================================
-- Daily schedule (18:35 UTC is 00:05 in India)
-- ============================================

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('bus-pass-maintenance', '35 18 * * *', 'select public.run_pass_maintenance()');
  else
    raise notice 'pg_cron is not available: schedule the notifications-send-expiry function instead';
  end if;
end $$;
