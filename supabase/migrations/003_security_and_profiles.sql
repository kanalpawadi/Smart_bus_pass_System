-- 003_security_and_profiles.sql
-- Replaces the policies from 002. Those recursed through profiles, and let any
-- signed-in student approve their own application, mark it paid, or insert a pass.
-- From here on, clients only read these tables; every state change in the pass
-- workflow goes through the functions in 004.

-- ============================================
-- Drop the old policies and helpers
-- ============================================

do $$
declare p record;
begin
  for p in
    select policyname, tablename from pg_policies
    where schemaname = 'public'
      and tablename in ('profiles','departments','routes','stops','buses','fees','applications',
                        'seat_reservations','payments','passes','notifications','audit_logs')
  loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

drop function if exists public.is_faculty_of(uuid);
drop function if exists public.is_super_admin();
drop function if exists public.current_user_role();

-- ============================================
-- Schema changes
-- ============================================

-- Photos are resized in the browser and stored inline, so they are covered by the
-- same row-level rules as the profile itself.
alter table public.profiles add constraint profiles_photo_inline
  check (photo_url is null or (photo_url ~ '^data:image/(jpeg|png|webp);base64,' and length(photo_url) <= 200000))
  not valid;

alter table public.applications drop constraint applications_status_check;
alter table public.applications add constraint applications_status_check
  check (status in ('applied','reviewed','rejected','changes_requested','approved','paid',
                    'pass_ready','revoked','expired','cancelled'));

-- A student holding a pass must be able to apply for the next one, so 'pass_ready'
-- no longer counts as an open application.
drop index public.applications_one_open_per_student_idx;
create unique index applications_one_open_per_student_idx
  on public.applications(student_id)
  where status in ('applied','reviewed','changes_requested','approved','paid');

-- A renewed pass starts the day after the current one ends, so two active passes
-- can exist side by side but never with the same start date.
drop index public.passes_one_active_per_student_idx;
create unique index passes_one_active_per_start_idx
  on public.passes(student_id, start_date)
  where status = 'active';

create unique index passes_one_per_application_idx on public.passes(application_id);
create unique index seat_reservations_application_idx on public.seat_reservations(application_id);
create unique index notifications_expiry_once_idx
  on public.notifications(user_id, expiry_notice_type)
  where expiry_notice_type is not null;

-- Deleting a staff account must not be blocked by its history.
alter table public.audit_logs drop constraint audit_logs_actor_id_fkey;
alter table public.audit_logs add constraint audit_logs_actor_id_fkey
  foreign key (actor_id) references public.profiles(id) on delete set null;
alter table public.applications drop constraint applications_reviewed_by_fkey;
alter table public.applications add constraint applications_reviewed_by_fkey
  foreign key (reviewed_by) references public.profiles(id) on delete set null;

-- ============================================
-- Role helpers (security definer, so policies on profiles do not recurse)
-- ============================================

create function public.current_user_role()
returns text language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = auth.uid()
$$;

create function public.is_super_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select role = 'super_admin' from public.profiles where id = auth.uid()), false)
$$;

create function public.is_faculty_of(p_student_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.profiles f
    join public.profiles s on s.department_id = f.department_id
    where f.id = auth.uid() and f.role = 'faculty_admin' and s.id = p_student_id
  )
$$;

-- ============================================
-- Profiles are created by a trigger on sign-up
-- ============================================

create function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- The role is never taken from the metadata: the person signing up controls it.
  insert into public.profiles (id, email, first_name, last_name, phone, student_id, department_id)
  values (
    new.id,
    new.email,
    nullif(trim(new.raw_user_meta_data ->> 'first_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'last_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'phone'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'student_id'), ''),
    (select d.id from public.departments d where d.id::text = new.raw_user_meta_data ->> 'department_id')
  )
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

insert into public.profiles (id, email, first_name, last_name, phone)
select u.id, u.email, u.raw_user_meta_data ->> 'first_name', u.raw_user_meta_data ->> 'last_name',
       u.raw_user_meta_data ->> 'phone'
from auth.users u
on conflict (id) do nothing;

create function public.guard_profile_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.updated_at := now();

  -- No signed-in user: the service role or the SQL editor.
  if auth.uid() is null then
    return new;
  end if;

  if public.is_super_admin() then
    if new.id = auth.uid() and new.role is distinct from old.role then
      raise exception 'You cannot change your own role' using errcode = '42501';
    end if;
    return new;
  end if;

  if new.id is distinct from old.id
     or new.role is distinct from old.role
     or new.email is distinct from old.email then
    raise exception 'Only an administrator can change that' using errcode = '42501';
  end if;

  -- The department decides who approves the application, so it is set once.
  if new.department_id is distinct from old.department_id
     and (old.department_id is not null or old.role <> 'student') then
    raise exception 'Ask an administrator to change your department' using errcode = '42501';
  end if;

  if new.student_id is distinct from old.student_id and old.student_id is not null then
    raise exception 'Ask an administrator to change your roll number' using errcode = '42501';
  end if;

  -- Conductors compare the photo with the passenger, so it is fixed while a pass is live.
  if new.photo_url is distinct from old.photo_url and old.photo_url is not null and exists (
    select 1 from public.passes p
    where p.student_id = old.id and p.status = 'active'
  ) then
    raise exception 'Your photo cannot be changed while you hold an active pass' using errcode = '42501';
  end if;

  return new;
end $$;

create trigger guard_profile_update
  before update on public.profiles
  for each row execute function public.guard_profile_update();

-- ============================================
-- Policies
-- ============================================

create policy "profiles: read own" on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy "profiles: super_admin read" on public.profiles for select to authenticated
  using ((select public.is_super_admin()));
create policy "profiles: faculty read department" on public.profiles for select to authenticated
  using (public.is_faculty_of(id));
create policy "profiles: update own" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "profiles: super_admin update" on public.profiles for update to authenticated
  using ((select public.is_super_admin())) with check ((select public.is_super_admin()));

-- The registration form lists departments before anyone is signed in.
create policy "departments: read" on public.departments for select to anon, authenticated using (true);
create policy "routes: read" on public.routes for select to authenticated using (true);
create policy "stops: read" on public.stops for select to authenticated using (true);
create policy "buses: read" on public.buses for select to authenticated using (true);
create policy "fees: read" on public.fees for select to authenticated using (true);

do $$
declare t text;
begin
  foreach t in array array['departments','routes','stops','buses','fees'] loop
    execute format('create policy %I on public.%I for insert to authenticated with check ((select public.is_super_admin()))', t || ': super_admin insert', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select public.is_super_admin())) with check ((select public.is_super_admin()))', t || ': super_admin update', t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select public.is_super_admin()))', t || ': super_admin delete', t);
  end loop;
end $$;

create policy "applications: read" on public.applications for select to authenticated
  using (student_id = (select auth.uid()) or (select public.is_super_admin()) or public.is_faculty_of(student_id));

create policy "seat_reservations: super_admin read" on public.seat_reservations for select to authenticated
  using ((select public.is_super_admin()));

-- Readable exactly when the application is readable.
create policy "payments: read" on public.payments for select to authenticated
  using (exists (select 1 from public.applications a where a.id = application_id));

create policy "passes: read" on public.passes for select to authenticated
  using (student_id = (select auth.uid()) or (select public.is_super_admin()) or public.is_faculty_of(student_id));

create policy "notifications: read own" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy "notifications: update own" on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "audit_logs: super_admin read" on public.audit_logs for select to authenticated
  using ((select public.is_super_admin()));

-- ============================================
-- Grants: spelled out, because newer Supabase projects grant nothing by default
-- ============================================

revoke all on public.profiles, public.departments, public.routes, public.stops, public.buses, public.fees,
  public.applications, public.seat_reservations, public.payments, public.passes,
  public.notifications, public.audit_logs
  from anon, authenticated;

grant usage on schema public to anon, authenticated, service_role;

grant select on public.departments to anon;
grant select on public.profiles, public.departments, public.routes, public.stops, public.buses, public.fees,
  public.applications, public.seat_reservations, public.payments, public.passes,
  public.notifications, public.audit_logs
  to authenticated;
grant update on public.profiles to authenticated;
grant insert, update, delete on public.departments, public.routes, public.stops, public.buses, public.fees
  to authenticated;
grant update (read, read_at) on public.notifications to authenticated;

grant all on public.profiles, public.departments, public.routes, public.stops, public.buses, public.fees,
  public.applications, public.seat_reservations, public.payments, public.passes,
  public.notifications, public.audit_logs
  to service_role;
