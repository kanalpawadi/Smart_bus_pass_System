-- 002_rls_policies.sql

create or replace function public.current_user_role()
returns text language plpgsql stable as $$
declare
  r text;
begin
  select role into r from public.profiles where id = auth.uid();
  return coalesce(r, 'student');
end;
$$;

create or replace function public.is_super_admin()
returns boolean language plpgsql stable as $$
begin
  return (select role from public.profiles where id = auth.uid()) = 'super_admin';
end;
$$;

create or replace function public.is_faculty_of(student_id uuid)
returns boolean language plpgsql stable as $$
declare
  f_dept uuid;
  s_dept uuid;
begin
  select department_id into f_dept from public.profiles where id = auth.uid();
  select department_id into s_dept from public.profiles where id = student_id;
  return f_dept is not null and f_dept = s_dept;
end;
$$;

-- profiles
create policy "profiles: own read" on profiles for select using (auth.uid() = id);
create policy "profiles: super_admin read all" on profiles for select using (is_super_admin());
create policy "profiles: faculty same dept read" on profiles for select using (current_user_role() = 'faculty_admin' and is_faculty_of(id));
create policy "profiles: conductor read basic" on profiles for select using (current_user_role() = 'conductor');
create policy "profiles: insert self as student" on profiles for insert with check (auth.uid() = id and role = 'student');
create policy "profiles: update own except role" on profiles for update using (auth.uid() = id) with check (auth.uid() = id and (role is not distinct from (select role from public.profiles where id = auth.uid()) or is_super_admin()));
create policy "profiles: super_admin update all" on profiles for update using (is_super_admin()) with check (is_super_admin());

-- reference tables (read all authenticated, write super_admin)
create policy "reference: read all authenticated" on departments for select using (auth.role() = 'authenticated');
create policy "reference: read all authenticated" on routes for select using (auth.role() = 'authenticated');
create policy "reference: read all authenticated" on stops for select using (auth.role() = 'authenticated');
create policy "reference: read all authenticated" on buses for select using (auth.role() = 'authenticated');
create policy "reference: read all authenticated" on fees for select using (auth.role() = 'authenticated');
create policy "reference: super_admin write" on departments for all using (is_super_admin()) with check (is_super_admin());
create policy "reference: super_admin write" on routes for all using (is_super_admin()) with check (is_super_admin());
create policy "reference: super_admin write" on stops for all using (is_super_admin()) with check (is_super_admin());
create policy "reference: super_admin write" on buses for all using (is_super_admin()) with check (is_super_admin());
create policy "reference: super_admin write" on fees for all using (is_super_admin()) with check (is_super_admin());

-- applications
create policy "applications: student own" on applications for all using (student_id = auth.uid()) with check (student_id = auth.uid());
create policy "applications: faculty same dept read" on applications for select using (current_user_role() = 'faculty_admin' and is_faculty_of(student_id));
create policy "applications: super_admin all" on applications for all using (is_super_admin());
create policy "applications: faculty update same dept" on applications for update using (current_user_role() = 'faculty_admin' and is_faculty_of(student_id)) with check (current_user_role() = 'faculty_admin' and is_faculty_of(student_id));

-- seat_reservations
create policy "seat_reservations: read relevant" on seat_reservations for select using (is_super_admin() or (current_user_role() = 'faculty_admin' and is_faculty_of((select student_id from public.applications where id = application_id))) or (select student_id from public.applications where id = application_id) = auth.uid());
create policy "seat_reservations: insert system" on seat_reservations for insert with check (true);

-- payments
create policy "payments: student own" on payments for all using (application_id in (select id from public.applications where student_id = auth.uid())) with check (application_id in (select id from public.applications where student_id = auth.uid()));
create policy "payments: faculty same dept read" on payments for select using (current_user_role() = 'faculty_admin' and is_faculty_of((select student_id from public.applications where id = application_id)));
create policy "payments: super_admin all" on payments for all using (is_super_admin());

-- passes
create policy "passes: student own" on passes for select using (student_id = auth.uid());
create policy "passes: conductor read" on passes for select using (current_user_role() = 'conductor');
create policy "passes: faculty same dept read" on passes for select using (current_user_role() = 'faculty_admin' and is_faculty_of(student_id));
create policy "passes: super_admin all" on passes for all using (is_super_admin());
create policy "passes: insert system" on passes for insert with check (true);
create policy "passes: update status" on passes for update using (is_super_admin() or current_user_role() = 'faculty_admin') with check (is_super_admin() or (current_user_role() = 'faculty_admin' and is_faculty_of(student_id)));

-- notifications
create policy "notifications: own" on notifications for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "notifications: insert system" on notifications for insert with check (true);

-- audit_logs
create policy "audit_logs: super_admin read" on audit_logs for select using (is_super_admin());
create policy "audit_logs: insert system" on audit_logs for insert with check (true);
