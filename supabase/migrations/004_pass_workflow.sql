-- 004_pass_workflow.sql
-- applied -> reviewed -> approved -> (payment) -> pass_ready
-- Every transition is one function that checks who is calling and locks what it changes.

create function public.ist_today()
returns date language sql stable set search_path = '' as $$
  select (now() at time zone 'Asia/Kolkata')::date
$$;

create function public.notify(p_user uuid, p_type text, p_title text, p_message text)
returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, type, title, message) values (p_user, p_type, p_title, p_message)
$$;

-- ============================================
-- Seats
-- ============================================

-- A seat is taken by a live pass or by an unexpired hold. A student counts once,
-- so renewing on the same route does not need a second seat.
create function public.route_seats_left(p_route_id uuid, p_except_student uuid default null)
returns integer language sql stable security definer set search_path = '' as $$
  select greatest(0, r.total_seats - (
    select count(*) from (
      select p.student_id from public.passes p
      where p.route_id = r.id and p.status = 'active' and p.end_date >= public.ist_today()
      union
      select a.student_id from public.seat_reservations s
      join public.applications a on a.id = s.application_id
      where s.route_id = r.id and s.expires_at > now()
    ) taken
    where taken.student_id is distinct from p_except_student
  ))::integer
  from public.routes r where r.id = p_route_id
$$;

create function public.route_availability()
returns table (route_id uuid, seats_left integer)
language sql stable security definer set search_path = '' as $$
  select r.id, public.route_seats_left(r.id, auth.uid()) from public.routes r where r.active
$$;

-- ============================================
-- Student actions
-- ============================================

create function public.submit_application(p_route_id uuid, p_stop_id uuid, p_duration_months integer)
returns public.applications language plpgsql security definer set search_path = '' as $$
declare
  v_student public.profiles;
  v_fee bigint;
  v_app public.applications;
  v_ends date;
begin
  select * into v_student from public.profiles where id = auth.uid() for update;
  if v_student.id is null or v_student.role <> 'student' then
    raise exception 'Only students can apply for a pass' using errcode = '42501';
  end if;
  if v_student.department_id is null then
    raise exception 'Choose your department in your profile before applying';
  end if;

  if not exists (select 1 from public.routes where id = p_route_id and active) then
    raise exception 'That route is not running';
  end if;
  if not exists (select 1 from public.stops where id = p_stop_id and route_id = p_route_id) then
    raise exception 'That stop is not on the selected route';
  end if;

  select amount_paise into v_fee from public.fees
  where route_id = p_route_id and duration_months = p_duration_months and active;
  if v_fee is null then
    raise exception 'No fee is set for that duration on this route';
  end if;

  select * into v_app from public.applications
  where student_id = v_student.id
    and status in ('applied','reviewed','changes_requested','approved','paid')
  for update;
  if v_app.id is not null and v_app.status <> 'changes_requested' then
    raise exception 'You already have an application in progress';
  end if;

  select max(end_date) into v_ends from public.passes
  where student_id = v_student.id and status = 'active' and end_date >= public.ist_today();
  if v_ends > public.ist_today() + 15 then
    raise exception 'Your pass is valid until %. You can renew it in the last 15 days', to_char(v_ends, 'DD Mon YYYY');
  end if;

  if public.route_seats_left(p_route_id, v_student.id) <= 0 then
    raise exception 'No seats are left on this route';
  end if;

  if v_app.id is not null then
    update public.applications
    set route_id = p_route_id, stop_id = p_stop_id, duration_months = p_duration_months, fee_paise = v_fee,
        status = 'applied', admin_notes = null, reviewed_by = null, reviewed_at = null, updated_at = now()
    where id = v_app.id returning * into v_app;
  else
    insert into public.applications (student_id, route_id, stop_id, duration_months, fee_paise)
    values (v_student.id, p_route_id, p_stop_id, p_duration_months, v_fee)
    returning * into v_app;
  end if;
  return v_app;
end $$;

create function public.cancel_application(p_application_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.applications set status = 'cancelled', updated_at = now()
  where id = p_application_id and student_id = auth.uid()
    and status in ('applied','reviewed','changes_requested','approved');
  if not found then
    raise exception 'This application can no longer be withdrawn';
  end if;
  delete from public.seat_reservations where application_id = p_application_id;
end $$;

-- ============================================
-- Staff actions
-- ============================================

create function public.review_application(p_application_id uuid, p_status text, p_notes text default null)
returns public.applications language plpgsql security definer set search_path = '' as $$
declare
  v_app public.applications;
  v_notes text := nullif(trim(p_notes), '');
begin
  select * into v_app from public.applications where id = p_application_id for update;
  if v_app.id is null or not (public.is_super_admin() or public.is_faculty_of(v_app.student_id)) then
    raise exception 'You cannot review this application' using errcode = '42501';
  end if;
  if p_status is null or p_status not in ('reviewed','approved','rejected','changes_requested') then
    raise exception 'Unknown decision';
  end if;
  if v_app.status not in ('applied','reviewed') then
    raise exception 'This application is already %', replace(v_app.status, '_', ' ');
  end if;
  if p_status in ('rejected','changes_requested') and v_notes is null then
    raise exception 'Add a note so the student knows why';
  end if;

  if p_status = 'approved' then
    -- Locking the route makes two approvals for the last seat take turns.
    perform 1 from public.routes where id = v_app.route_id for update;
    if public.route_seats_left(v_app.route_id, v_app.student_id) <= 0 then
      raise exception 'No seats are left on this route';
    end if;
    insert into public.seat_reservations (application_id, route_id, expires_at)
    values (v_app.id, v_app.route_id, now() + interval '3 days')
    on conflict (application_id) do update set route_id = excluded.route_id, expires_at = excluded.expires_at;
  end if;

  update public.applications
  set status = p_status, admin_notes = v_notes, reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
  where id = v_app.id returning * into v_app;

  if p_status = 'approved' then
    perform public.notify(v_app.student_id, 'application', 'Application approved',
      'Pay within 3 days to keep your seat.');
  elsif p_status = 'rejected' then
    perform public.notify(v_app.student_id, 'application', 'Application rejected', v_notes);
  elsif p_status = 'changes_requested' then
    perform public.notify(v_app.student_id, 'application', 'Changes requested', v_notes);
  end if;
  return v_app;
end $$;

create function public.revoke_pass(p_pass_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_pass public.passes;
  v_reason text := nullif(trim(p_reason), '');
begin
  select * into v_pass from public.passes where id = p_pass_id for update;
  if v_pass.id is null or not (public.is_super_admin() or public.is_faculty_of(v_pass.student_id)) then
    raise exception 'You cannot revoke this pass' using errcode = '42501';
  end if;
  if v_pass.status <> 'active' then
    raise exception 'This pass is already %', v_pass.status;
  end if;
  if v_reason is null then
    raise exception 'Give a reason for revoking the pass';
  end if;
  update public.passes set status = 'revoked' where id = v_pass.id;
  update public.applications set status = 'revoked', admin_notes = v_reason, updated_at = now()
  where id = v_pass.application_id;
  perform public.notify(v_pass.student_id, 'pass', 'Pass revoked', v_reason);
end $$;

-- Takes the QR content, or the first 8 or more characters of it typed by hand.
create function public.verify_pass(p_code text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_code text := lower(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g'));
  v_today date := public.ist_today();
  v_count integer;
  v_result jsonb;
begin
  if coalesce(public.current_user_role(), '') not in ('conductor','faculty_admin','super_admin') then
    raise exception 'Only staff can verify passes' using errcode = '42501';
  end if;
  if v_code !~ '^[0-9a-f]{8,32}$' then
    return jsonb_build_object('status', 'not_found', 'message', 'That is not a bus pass code');
  end if;

  select count(*) into v_count from public.passes where token like v_code || '%';
  if v_count = 0 then
    return jsonb_build_object('status', 'not_found', 'message', 'No pass has this code');
  elsif v_count > 1 then
    return jsonb_build_object('status', 'not_found', 'message', 'Several passes match. Scan the QR code instead');
  end if;

  select jsonb_build_object(
    'status', case
      when p.status = 'revoked' then 'revoked'
      when p.status = 'expired' or p.end_date < v_today then 'expired'
      when p.start_date > v_today then 'not_yet_active'
      else 'valid' end,
    'start_date', p.start_date,
    'end_date', p.end_date,
    'route', r.name,
    'stop', s.name,
    'student', jsonb_build_object(
      'name', trim(concat_ws(' ', u.first_name, u.last_name)),
      'student_id', u.student_id,
      'department', d.name,
      'photo_url', u.photo_url))
  into v_result
  from public.passes p
  join public.profiles u on u.id = p.student_id
  join public.routes r on r.id = p.route_id
  join public.stops s on s.id = p.stop_id
  left join public.departments d on d.id = u.department_id
  where p.token like v_code || '%';
  return v_result;
end $$;

-- ============================================
-- Payments (called only by the edge functions, with the service role)
-- ============================================

-- Checks that this student may pay, and keeps the seat while they do.
create function public.prepare_payment(p_application_id uuid, p_student_id uuid)
returns public.applications language plpgsql security definer set search_path = '' as $$
declare v_app public.applications;
begin
  select * into v_app from public.applications
  where id = p_application_id and student_id = p_student_id for update;
  if v_app.id is null then
    raise exception 'Application not found';
  end if;
  if v_app.status <> 'approved' then
    raise exception 'This application is not awaiting payment';
  end if;
  perform 1 from public.routes where id = v_app.route_id for update;
  if public.route_seats_left(v_app.route_id, v_app.student_id) <= 0 then
    raise exception 'Your seat hold ran out and the route is now full';
  end if;
  insert into public.seat_reservations (application_id, route_id, expires_at)
  values (v_app.id, v_app.route_id, now() + interval '1 hour')
  on conflict (application_id) do update
    set expires_at = greatest(public.seat_reservations.expires_at, excluded.expires_at);
  return v_app;
end $$;

-- Records the payment and issues the pass together. Razorpay's browser callback and
-- its webhook both end up here, in either order, so a repeat returns the same pass.
create function public.confirm_payment(p_order_id text, p_payment_id text, p_signature text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_payment public.payments;
  v_app public.applications;
  v_previous public.passes;
  v_pass_id uuid;
  v_start date := public.ist_today();
begin
  select * into v_payment from public.payments where razorpay_order_id = p_order_id for update;
  if v_payment.id is null then
    raise exception 'No payment matches this order';
  end if;
  if v_payment.status in ('captured','refunded') then
    select id into v_pass_id from public.passes where application_id = v_payment.application_id;
    return v_pass_id;
  end if;

  update public.payments
  set status = 'captured', razorpay_payment_id = p_payment_id,
      razorpay_signature = coalesce(p_signature, razorpay_signature), updated_at = now()
  where id = v_payment.id;

  select * into v_app from public.applications where id = v_payment.application_id for update;
  perform 1 from public.profiles where id = v_app.student_id for update;

  select * into v_previous from public.passes
  where student_id = v_app.student_id and status = 'active' and end_date >= v_start
  order by end_date desc limit 1;
  if v_previous.id is not null then
    v_start := v_previous.end_date + 1;
  end if;

  insert into public.passes (student_id, application_id, route_id, stop_id, token, start_date, end_date, renewed_from)
  values (v_app.student_id, v_app.id, v_app.route_id, v_app.stop_id,
          replace(gen_random_uuid()::text, '-', ''),
          v_start, (v_start + make_interval(months => v_app.duration_months))::date - 1,
          v_previous.id)
  returning id into v_pass_id;

  update public.applications set status = 'pass_ready', updated_at = now() where id = v_app.id;
  delete from public.seat_reservations where application_id = v_app.id;
  perform public.notify(v_app.student_id, 'pass', 'Your bus pass is ready',
    'Payment received. Open My Pass to see or download it.');
  return v_pass_id;
end $$;

-- A failed attempt does not close the order: Razorpay lets the student try again.
create function public.fail_payment(p_order_id text)
returns void language sql security definer set search_path = '' as $$
  update public.payments set status = 'failed', updated_at = now()
  where razorpay_order_id = p_order_id and status in ('pending','authorized')
$$;

create function public.refund_payment(p_order_id text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_payment public.payments; v_student uuid;
begin
  update public.payments set status = 'refunded', updated_at = now()
  where razorpay_order_id = p_order_id and status = 'captured' returning * into v_payment;
  if v_payment.id is null then return; end if;
  update public.passes set status = 'revoked' where application_id = v_payment.application_id and status = 'active';
  update public.applications set status = 'revoked', admin_notes = 'Payment refunded', updated_at = now()
  where id = v_payment.application_id returning student_id into v_student;
  perform public.notify(v_student, 'payment', 'Payment refunded', 'Your payment was refunded and the pass is no longer valid.');
end $$;

-- ============================================
-- Audit trail
-- ============================================

create function public.audit_row_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_hidden text[] := array['razorpay_signature','token','photo_url','id_card_url','updated_at'];
  v_old jsonb;
  v_new jsonb;
begin
  if tg_op <> 'INSERT' then v_old := to_jsonb(old) - v_hidden; end if;
  if tg_op <> 'DELETE' then v_new := to_jsonb(new) - v_hidden; end if;
  if v_old is not distinct from v_new then return null; end if;
  insert into public.audit_logs (actor_id, action, table_name, record_id, old_data, new_data)
  values ((select id from public.profiles where id = auth.uid()), lower(tg_op), tg_table_name,
          coalesce(v_new, v_old) ->> 'id', v_old, v_new);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['departments','routes','stops','buses','fees','applications','payments','passes'] loop
    execute format('create trigger audit_%s after insert or update or delete on public.%I for each row execute function public.audit_row_change()', t, t);
  end loop;
end $$;
create trigger audit_profiles after update of role, department_id on public.profiles
  for each row execute function public.audit_row_change();
